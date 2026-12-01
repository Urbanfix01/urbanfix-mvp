import { randomUUID } from 'expo-crypto';
import { workflowRequest } from '../api/workflows';
import { supabase, publicSupabaseUrl } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { readDeviceImage } from './StorageService';
import { withStartupDeadline } from '../navigation/accountBoot';
import { createRequestMessages } from './requestMessages';

export type ClientRow = Record<string, any>;
export const CLIENT_CATEGORIES = ['Plomería', 'Electricidad', 'Gas', 'Aire acondicionado', 'Cerrajería', 'Albañilería', 'Pintura', 'Carpintería', 'Reformas integrales', 'Mantenimiento'];
export const CLIENT_STATES: Record<string, string> = { published:'Publicada', matched:'Buscando profesionales', quoted:'Con propuestas', direct_sent:'Directa enviada', selected:'Profesional elegido', scheduled:'Agendada', in_progress:'En curso', completed:'Finalizada', cancelled:'Cancelada' };
const quoteStates=new Set(['presented','sent','accepted','approved','scheduled','in_progress','completed','paid','rejected','cancelled','expired','revision_requested']);
export const clientId = (value: unknown): value is string => typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value);
const invalid = (): never => { throw new Error('No pudimos validar los datos de tu cuenta. Actualizá antes de continuar.'); };
const textFields=(row:ClientRow,fields:string[])=>fields.every(key=>row[key]==null||typeof row[key]==='string');
const amountFields=(row:ClientRow,fields:string[])=>fields.every(key=>row[key]===null||typeof row[key]==='number'&&Number.isFinite(row[key])&&row[key]>=0);
const rows = (value: unknown): ClientRow[] => Array.isArray(value) && value.every(row=>row && clientId(row.id)) && new Set(value.map(row=>row.id)).size===value.length ? value : invalid();
const envelope = (value: ClientRow, owner: string) => { if (value?.ok !== true || value.supabase_user_id !== owner) invalid(); };
const pageCheck = (value: ClientRow, page: number, size: number) => { if (value.page!==page || value.page_size!==size || !Number.isSafeInteger(value.total) || value.total<0) invalid(); };
export function clientRequestRow(row: ClientRow, owner: string) {
  if (!row || !clientId(row.id) || row.client_id!==owner || typeof row.title!=='string' || !Object.hasOwn(CLIENT_STATES,row.status) || !Number.isSafeInteger(row.version) || row.version<1 || !textFields(row,['description','category','address','city','province','created_at','created_date'])) invalid();
  return row;
}
export function authorizedClientFile(value: unknown, fileOwner: string, origin = publicSupabaseUrl): string {
  try {
    const url=new URL(String(value)), source=new URL(origin), path=decodeURIComponent(url.pathname);
    if(url.origin!==source.origin || url.protocol!=='https:' || url.username || url.password || !path.startsWith(`/storage/v1/object/sign/urbanfix-private/${fileOwner}/`) || path.split('/').some(part=>part==='.'||part==='..') || !url.searchParams.get('token'))return '';
    return url.href;
  }catch{return '';}
}
export const clientMoney = (value: unknown) => typeof value==='number' && Number.isFinite(value) && value>=0 ? value.toLocaleString('es-AR',{style:'currency',currency:'ARS'}) : 'Importe no informado';
export const clientExpired = (value: unknown) => typeof value==='string' && value!=='' && (!Number.isFinite(Date.parse(value)) || Date.parse(value.length===10?`${value}T23:59:59-03:00`:value)<=Date.now());
export function clientVisitStart(raw:string,now=Date.now()) {
  const match=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(raw.trim());
  if(!match)throw Error('Ingresá una fecha y hora válidas (AAAA-MM-DD HH:mm).');
  const [year,month,day,hour,minute]=match.slice(1).map(Number),date=new Date(year,month-1,day,hour,minute);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day||date.getHours()!==hour||date.getMinutes()!==minute||date.getTime()<=now)throw Error('La visita debe tener una fecha real y futura.');
  return date.toISOString();
}
export function clientTechnicianKey(raw:string) {
  let value=raw.trim();
  if(/^https:\/\//i.test(value)){
    try{const url=new URL(value),match=/^\/tecnico\/([a-z\d_-]+)\/?$/i.exec(url.pathname);if(!['urbanfix.com.ar','www.urbanfix.com.ar','urbanfixar.com','www.urbanfixar.com'].includes(url.hostname)||url.username||url.password||url.port||url.hash||!match)throw Error('Perfil no válido');value=match[1]}catch{throw Error('Pegá un enlace de perfil de UrbanFix o su identificador.');}
  }
  if(!/^[a-z\d_-]{1,160}$/i.test(value))throw Error('Indicá el identificador o nombre corto del perfil profesional.');return value;
}

export function createClientOperations(invoke: typeof workflowRequest = workflowRequest) {
  const call = async(owner:string,name:Parameters<typeof workflowRequest>[1],body:unknown) => {
    if(!clientId(owner))invalid();
    const value=await withStartupDeadline(signal=>invoke({owner},name,body,signal),{timeout:22000});
    if(value?.ok!==true)invalid();return value as ClientRow;
  };
  const read = async(owner:string,op:string,body:ClientRow={}) => { const value=await call(owner,'supabase-client-data',{op,...body});envelope(value,owner);return value; };
  return {
    async activity(owner: string) {
      const { summary } = await read(owner, 'dashboard');
      if (summary?.complete !== true || !Number.isSafeInteger(summary.total) || summary.total < 0
          || !Number.isSafeInteger(summary.completed) || summary.completed < 0 || summary.completed > summary.total) invalid();
      return { total: summary.total as number, completed: summary.completed as number };
    },
    async requests(owner:string,filter='activas',page=1) {
      if(!['todas','activas',...Object.keys(CLIENT_STATES)].includes(filter)||!Number.isSafeInteger(page)||page<1)invalid();
      const value=await read(owner,'requests',{filter,page});pageCheck(value,page,20);
      if(value.filter!==filter)invalid();const result=rows(value.requests);if(result.length>20||result.length>value.total)invalid();
      result.forEach(row=>clientRequestRow(row,owner));return {...value,requests:result};
    },
    async detail(owner:string,id:string) {
      if(!clientId(id))invalid();const value=await read(owner,'request_details',{request_id:id});
      if(value.request_id!==id || clientRequestRow(value.request,owner).id!==id)invalid();
      for(const key of ['matches','events','appointments','quotes','reviews'])if(rows(value[key]).some(row=>row.request_id!==id))invalid();
      if(value.events.some((row:ClientRow)=>!textFields(row,['label','created_at','created_date']))||!Number.isSafeInteger(value.events_total)||value.events_total<value.events.length)invalid();
      return value;
    },
    async proposals(owner:string,id:string,page=1) {
      if(!clientId(id))invalid();const value=await read(owner,'proposals',{request_id:id,page});pageCheck(value,page,20);
      if(value.request_id!==id)invalid();const matches=rows(value.matches);
      if(matches.length>20||matches.length>value.total||matches.some(row=>row.client_id!==owner||row.request_id!==id||!clientId(row.technician_id)||!['submitted','accepted','rejected'].includes(row.quote_status)||!textFields(row,['technician_name','technician_specialty','response_message','submitted_at'])||!amountFields(row,['price_ars','visit_eta_hours','eta_hours'])))invalid();
      return {...value,matches};
    },
    async requestFiles(owner:string,id:string) {
      if(!clientId(id))invalid();const value=await call(owner,'request-workflow',{action:'get_request_files',data:{request_id:id}});
      return rows(value.attachments).map(file=>{if(file.client_id!==owner||file.request_id!==id)invalid();return{id:file.id,name:file.file_name||'Foto del pedido',url:authorizedClientFile(file.signed_url,owner)};});
    },
    async resolve(owner:string,selector:string) {
      selector=clientTechnicianKey(selector);
      const value=await call(owner,'request-workflow',{action:'resolve_direct_technician',data:{technician:selector}});
      if(!clientId(value.technician?.id))invalid();return {...value.technician,selector} as ClientRow;
    },
    async create(owner:string,data:ClientRow) {
      if(!clientId(data.creation_id)||!CLIENT_CATEGORIES.includes(data.category)||data.photo_consent!==true||!Array.isArray(data.photos)||data.photos.length<3||data.photos.length>8)invalid();
      for(const [key,max] of [['title',120],['description',4000],['address',240],['city',120],['province',120]] as const)if(typeof data[key]!=='string'||!data[key].trim()||data[key].length>max)throw Error('Revisá título, descripción, dirección, localidad y provincia.');
      const paths=new Set();for(const photo of data.photos){if(typeof photo.file_uri!=='string'||!photo.file_uri.startsWith(`urbanfix-private/${owner}/`)||photo.file_uri.split('/').some((part:string)=>!part||part==='.'||part==='..'||!/^[a-z\d_.-]+$/i.test(part))||paths.has(photo.file_uri))invalid();paths.add(photo.file_uri);}
      const value=await call(owner,'request-workflow',{action:'create_request',data});
      if(clientRequestRow(value.request,owner).id!==data.creation_id)invalid();return value;
    },
    async mutate(owner:string,request:ClientRow,action:string,data:ClientRow={}) {
      clientRequestRow(request,owner);
      if(!['select_match','schedule','complete_work','cancel','open_marketplace','submit_review'].includes(action))throw Error('Esta edición no está habilitada para la solicitud.');
      if(action==='select_match'&&!clientId(data.match_id))invalid();
      const value=await call(owner,'request-workflow',{action,data:{...data,request_id:request.id,expected_version:request.version}});
      if(!value.request || clientRequestRow(value.request,owner).id!==request.id)invalid();return value;
    },
    ...createRequestMessages('client', invoke),
    async quotes(owner:string,page=1) {
      const value=await read(owner,'quotes',{page});pageCheck(value,page,20);const quotes=rows(value.quotes);
      if(quotes.length>20||quotes.length>value.total||quotes.some(row=>row.client_id!==owner||!clientId(row.technician_user_id)||typeof row.title!=='string'||!quoteStates.has(row.status)||!textFields(row,['valid_until'])||!amountFields(row,['total_amount'])))invalid();return {...value,quotes};
    },
    async quote(owner:string,id:string,page=1) {
      if(!clientId(id))invalid();const value=await read(owner,'quote_detail',{quote_id:id,page});pageCheck(value,page,50);
      if(value.quote?.id!==id||value.quote.client_id!==owner||!clientId(value.quote.technician_user_id)||!quoteStates.has(value.quote.status)||!textFields(value.quote,['title','technician_name','valid_until','notes','terms']))invalid();
      const items=rows(value.items),attachments=rows(value.attachments);if(items.length>50||items.some(row=>row.quote_id!==id||!textFields(row,['description','unit'])||!amountFields(row,['quantity','unit_price','total_price']))||attachments.some(row=>row.quote_id!==id||row.client_visible!==true||!textFields(row,['file_name'])))invalid();
      return {...value,items,attachments:attachments.map(file=>({id:file.id,file_name:file.file_name,signed_url:authorizedClientFile(file.signed_url,value.quote.technician_user_id)}))};
    },
    async decide(owner:string,quote:ClientRow,decision:'approve'|'reject') {
      if(quote.client_id!==owner||!clientId(quote.id)||!['presented','sent'].includes(quote.status)||clientExpired(quote.valid_until))throw Error('El presupuesto ya no admite esta respuesta. Actualizá el documento.');
      const value=await call(owner,'quote-workflow',{action:'client_decision',data:{quote_id:quote.id,decision}});
      if(value.quote?.id!==quote.id||value.quote.client_id!==owner||!(decision==='approve'?['approved','accepted']:['rejected']).includes(value.quote.status))invalid();return value;
    },
    async folders(owner:string) {
      const value=await call(owner,'quote-collection-workflow',{action:'list_client_collections',data:{}});return rows(value.collections).map(row=>{if(!textFields(row,['title','status','expires_at']))invalid();return{id:row.id,title:row.title,status:row.status,expires_at:row.expires_at};});
    },
    async folder(owner:string,id:string) {
      if(!clientId(id))invalid();const value=await call(owner,'quote-collection-workflow',{action:'get_collection',data:{collection_id:id}});
      if(value.collection?.id!==id||value.collection.status==='draft'||!textFields(value.collection,['title','message','expires_at'])||clientExpired(value.collection.expires_at))throw Error('La carpeta no está disponible o venció. Solicitá un enlace actualizado.');
      return {collection:{id,title:value.collection.title,message:value.collection.message,expires_at:value.collection.expires_at},quotes:rows(value.quotes).map(quote=>({id:quote.id,title:quote.title,status:quote.status,total_amount:quote.total_amount,valid_until:quote.valid_until}))};
    },
  };
}
export const clientOperations=createClientOperations();

export async function uploadClientRequestPhoto(owner:string,uri:string,name:string) {
  const check=async()=>{const value=await runAuthTransition(()=>supabase.auth.getUser());if(value.error||value.data.user?.id!==owner)throw Error('La sesión cambió. Volvé a ingresar.');};
  await check();const {buffer,type}=await readDeviceImage(uri);await check();
  const path=`${owner}/client-requests/${randomUUID()}.${type.ext}`;
  const result=await supabase.storage.from('urbanfix-private').upload(path,buffer,{contentType:type.mime,upsert:false});
  if(result.error)throw Error('No pudimos subir la foto privada. Tus datos siguen en el formulario.');await check();
  return {file_uri:`urbanfix-private/${path}`,file_name:name.slice(0,220)||`Foto.${type.ext}`,mime_type:type.mime,size_bytes:buffer.byteLength};
}
