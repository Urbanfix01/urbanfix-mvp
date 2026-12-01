import React, { useState, useRef, useEffect } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Field, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { clientOperations, CLIENT_STATES, clientMoney, clientExpired, clientVisitStart, type ClientRow } from '../../services/clientOperations';
import { confirmAction } from '../../navigation/confirmAction';
import { operationDay } from '../../services/professionalOperationFields';
import type { MessageTarget } from '../../services/requestMessages';
import { AgendaDateTimeFields } from '../operations/AgendaDateTimeFields';
import { MessageInbox, MessageSheet } from '../operations/MessageWorkspace';
import { commercial } from '../operations/CommercialUI';
import { BrandScreenScrollProvider, BrandScrollView } from '../../navigation/BrandScreenScroll';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

const requestDateTime = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function useClientResource(key:string, loader:()=>Promise<ClientRow>) {
  const current=useRef(loader);current.current=loader;
  const [attempt,setAttempt]=useState(0),[state,setState]=useState<{key:string;data:ClientRow|null;error:string;loading:boolean}>({key:'',data:null,error:'',loading:true});
  useEffect(()=>{let active=true;setState({key,data:null,error:'',loading:true});
    void current.current().then(data=>{if(active)setState({key,data,error:'',loading:false})}).catch(()=>{if(active)setState({key,data:null,error:'No pudimos cargar estos datos de tu cuenta. Revisá la conexión y volvé a intentar.',loading:false})});
    return()=>{active=false};
  },[key,attempt]);
  return {...(state.key===key?state:{data:null,error:'',loading:true}),refresh:()=>setAttempt(value=>value+1)};
}
function useClientAction(scope:string) {
  const current=useRef(scope);current.current=scope;const alive=useRef(true),pending=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const run=async(work:()=>Promise<void>,mutation=true)=>{
    if(pending.current||!alive.current||current.current!==scope)return;pending.current=true;setBusy(true);setError('');
    try{await work()}catch(failure){if(alive.current&&current.current===scope){setError(failure instanceof Error?failure.message:'No pudimos confirmar el cambio.');if(mutation)setBlocked(true)}}
    finally{pending.current=false;if(alive.current&&current.current===scope)setBusy(false)}
  };
  return{busy,error,blocked,setError,reset:()=>{setBlocked(false);setError('')},run,isCurrent:()=>alive.current&&current.current===scope};
}
export function ClientSheet({title,close,children,locked=false}:{title:string;close:()=>void;children:React.ReactNode;locked?:boolean}) {
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={()=>{if(!locked)close()}}>
    <BrandScreenScrollProvider>
      <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.root}>
        <ProjectHeader back={locked ? undefined : close}/>
        <BrandScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
          <ScreenTitle title={title} />
          {children}
          <Action title="Cerrar" onPress={close} disabled={locked}/>
        </BrandScrollView>
      </SafeAreaView>
    </BrandScreenScrollProvider>
  </Modal>;
}
export function ClientPager({page,total,size=20,change,disabled=false}:{page:number;total:number;size?:number;change:(value:number)=>void;disabled?:boolean}) {
  return <View style={ui.band}><Text style={ui.muted}>Página {page} · {total} registros</Text><View style={ui.row}><Action title="Anterior" disabled={disabled||page<=1} onPress={()=>change(page-1)}/><Action title="Siguiente" disabled={disabled||page*size>=total} onPress={()=>change(page+1)}/></View></View>;
}
export function ClientMessages({ owner, initial, close }: { owner: string; initial?: MessageTarget; close?: () => void }) {
  return initial ? <MessageSheet owner={owner} audience="client" target={initial} close={close ?? (() => {})} api={clientOperations} />
    : <MessageInbox owner={owner} audience="client" api={clientOperations} />;
}
export function ClientRequestDetail({owner,id,close}:{owner:string;id:string;close:()=>void}) {
  const today = operationDay();
  const [page,setPage]=useState(1),[chat,setChat]=useState<MessageTarget|null>(null),[quote,setQuote]=useState('');
  const [day,setDay]=useState(today),[time,setTime]=useState('');
  const [rating,setRating]=useState(''),[comment,setComment]=useState(''),[publicReview,setPublicReview]=useState(false);
  const detail=useClientResource(`${owner}:request:${id}`,()=>clientOperations.detail(owner,id));
  const files=useClientResource(`${owner}:request-files:${id}`,async()=>({files:await clientOperations.requestFiles(owner,id)}));
  const offers=useClientResource(`${owner}:proposals:${id}:${page}`,()=>clientOperations.proposals(owner,id,page));
  const action=useClientAction(`${owner}:${id}`), row=detail.data?.request;
  const refresh=()=>{action.reset();detail.refresh();offers.refresh();files.refresh()};
  const mutate=(name:string,data:ClientRow={})=>action.run(async()=>{if(!row)throw Error('Actualizá la solicitud.');await clientOperations.mutate(owner,row,name,data);if(action.isCurrent()){detail.refresh();offers.refresh()}});
  const choose=(offer:ClientRow)=>{
    if(!row||action.busy||action.blocked)return;
    confirmAction('Elegir profesional',`${offer.technician_name||'Profesional'}\n${clientMoney(offer.price_ars)}\nElegir no registra ningún pago.`,
      ()=>mutate('select_match',{match_id:offer.id,...(offer.quote_id?{quote_id:offer.quote_id}:{})}), { label: 'Confirmar elección' });
  };
  const openChat = (technician: string) => setChat({ request_id: id, technician_user_id: technician, subject: row?.title });
  const nextVisit = detail.data?.appointments?.find((entry: ClientRow) => ['scheduled','confirmed','in_progress'].includes(entry.status));
  if (chat) return <ClientMessages owner={owner} initial={chat} close={() => setChat(null)} />;
  return <ClientSheet title="Detalle del pedido" close={close} locked={action.busy}>
    <Action title="Actualizar detalle" onPress={refresh} disabled={action.busy}/><Notice text={detail.error||offers.error||action.error}/>
    {detail.loading?<ActivityIndicator/>:row&&<>
      <View style={commercial.surface}>
        <Text style={ui.label}>{CLIENT_STATES[row.status]}</Text>
        <Text accessibilityRole="header" style={commercial.title}>{row.title}</Text>
        <Text style={ui.muted}>{[row.category,row.city,row.province].filter(Boolean).join(' · ')}</Text>
        {row.address ? <Text style={ui.muted}>{row.address}</Text> : null}
        <Text style={ui.text}>{row.description}</Text>
        {nextVisit?.starts_at && Number.isFinite(Date.parse(nextVisit.starts_at)) ?
          <Text style={commercial.amount}>{requestDateTime.format(new Date(nextVisit.starts_at))}</Text> : null}
        {row.assigned_technician_id ? <Action title="Mensajes del pedido" icon="chatbubble-outline"
          disabled={action.busy} onPress={()=>openChat(row.assigned_technician_id)} /> : null}
      </View>
      {row.status==='selected'&&<View style={[commercial.surface, { marginTop: 10 }]}>
        <Text accessibilityRole="header" style={commercial.title}>Coordinar visita</Text>
        <AgendaDateTimeFields day={day} time={time} minimumDay={today} disabled={action.busy||action.blocked} onDay={setDay} onTime={setTime}/>
        <Action title="Confirmar visita" icon="calendar-outline" primary disabled={!day||!time||action.busy||action.blocked}
          onPress={()=>{try{void mutate('schedule',{starts_at:clientVisitStart(day+' '+time)})}catch(error){action.setError(error instanceof Error?error.message:'Revisá la fecha de visita.')}}}/>
      </View>}
      {['scheduled','in_progress'].includes(row.status)&&<Action title="Confirmar trabajo finalizado" disabled={action.busy||action.blocked}
        onPress={()=>confirmAction('Finalizar trabajo','¿Confirmás que el trabajo ya terminó?',()=>mutate('complete_work'))}/>}
      <Notice text={files.error}/>{files.data?.files.map((file:ClientRow)=><Action key={file.id} title={file.name} disabled={action.busy||!file.url} onPress={()=>action.run(async()=>{const latest=await clientOperations.requestFiles(owner,id);const found=latest.find(item=>item.id===file.id);if(!found?.url)throw Error('La foto no está disponible. Actualizá los archivos.');if(action.isCurrent())await Linking.openURL(found.url)},false)}/>)}
      <View style={ui.band}><Text accessibilityRole="header" style={ui.heading}>Propuestas</Text>{offers.loading?<ActivityIndicator/>:
        offers.data?.matches.length===0?<Text style={ui.muted}>Todavía no hay propuestas.</Text>:offers.data?.matches.map((offer:ClientRow)=><View style={ui.band} key={offer.id}>
        <Text style={ui.heading}>{offer.technician_name||'Profesional'}</Text><Text style={ui.text}>{offer.technician_specialty||''} · {clientMoney(offer.price_ars)}</Text><Text style={ui.text}>{offer.response_message||'Sin mensaje adicional'}</Text><Text style={ui.muted}>{offer.visit_eta_hours==null?'Visita a coordinar':`Visita estimada en ${offer.visit_eta_hours} horas`}</Text>
        {!row.assigned_technician_id&&offer.quote_status==='submitted'&&!['cancelled','completed'].includes(row.status)&&<Action title="Elegir esta propuesta" disabled={action.busy||action.blocked} onPress={()=>choose(offer)}/>}
        {!row.assigned_technician_id && ['submitted','accepted'].includes(offer.quote_status) ?
          <Action title="Conversar sobre el pedido" disabled={action.busy} onPress={()=>openChat(offer.technician_id)}/> : null}
        {offer.quote_id&&<Action title="Abrir presupuesto recibido" onPress={()=>setQuote(offer.quote_id)}/>}
      </View>)}{offers.data && (page>1||offers.data.total>20) ? <ClientPager page={page} total={offers.data.total} change={setPage} disabled={offers.loading||action.busy}/> : null}</View>
      {detail.data?.events.length ? <View style={ui.band}>
        <Text accessibilityRole="header" style={ui.heading}>Historial</Text>
        {detail.data.events.map((event: ClientRow) => (
          <View key={event.id}>
            <Text style={ui.text}>{event.label}</Text>
            {event.created_at && Number.isFinite(Date.parse(event.created_at)) ? (
              <Text style={ui.muted}>{requestDateTime.format(new Date(event.created_at))}</Text>
            ) : null}
          </View>
        ))}
        {detail.data.events_total>detail.data.events.length&&<Notice text={`Se muestran ${detail.data.events.length} de ${detail.data.events_total} eventos recientes.`}/>}
      </View> : null}
      {row.status==='completed'&&<View style={ui.band}><Text style={ui.heading}>Opinión del trabajo</Text>{detail.data?.reviews.map((review:ClientRow)=><Text key={review.id} style={ui.text}>{review.rating} · {review.comment||''} · {review.moderation_status||'Pendiente'}</Text>)}
        <Field label="Calificación de 1 a 5" value={rating} onChangeText={setRating} keyboardType="number-pad" maxLength={1} editable={!action.busy}/><Field label="Opinión del trabajo" value={comment} onChangeText={setComment} multiline maxLength={1500} editable={!action.busy}/>
        <Action title={publicReview?'Visibilidad pública solicitada':'Opinión privada'} disabled={action.busy} onPress={()=>setPublicReview(value=>!value)}/><Notice text="Las opiniones públicas pasan por moderación; guardarlas no las publica automáticamente."/>
        <Action title="Guardar opinión" disabled={action.busy||action.blocked} onPress={()=>{if(!/^[1-5]$/.test(rating)){action.setError('Elegí una calificación entre 1 y 5.');return}void mutate('submit_review',{rating:Number(rating),comment,visibility:publicReview?'public':'private'})}}/>
      </View>}
      {row.status==='direct_sent'&&<Action title="Abrir a otros profesionales" disabled={action.busy||action.blocked} onPress={()=>mutate('open_marketplace')}/>}
      {!['cancelled','completed'].includes(row.status)&&<Action title="Cancelar solicitud" disabled={action.busy||action.blocked}
        onPress={()=>confirmAction('Cancelar solicitud','Confirmá la cancelación del pedido.',()=>mutate('cancel'),{label:'Cancelar solicitud',destructive:true})}/>}
    </>}
    {quote&&<ClientQuote owner={owner} id={quote} close={()=>setQuote('')}/>}
  </ClientSheet>;
}
export function ClientDocuments({owner}:{owner:string}) {
  const [page,setPage]=useState(1),[quote,setQuote]=useState(''),[folder,setFolder]=useState('');
  const resource=useClientResource(`${owner}:quotes:${page}`,()=>clientOperations.quotes(owner,page));
  const folders=useClientResource(`${owner}:folders`,async()=>({folders:await clientOperations.folders(owner)}));
  return <View><Text style={ui.heading}>Presupuestos y carpetas recibidos</Text><Action title="Actualizar documentos" onPress={()=>{resource.refresh();folders.refresh()}}/><Notice text={resource.error||folders.error}/>{resource.loading?<ActivityIndicator/>:<>
    {!resource.data?.quotes.length&&<Text style={ui.muted}>No hay presupuestos recibidos en esta página.</Text>}
    {resource.data?.quotes.map((row:ClientRow)=><View style={ui.band} key={row.id}><Text style={ui.text}>{row.title}</Text><Text style={ui.muted}>{row.status} · {clientMoney(row.total_amount)}</Text><Action title="Ver documento recibido" onPress={()=>setQuote(row.id)}/></View>)}<ClientPager page={page} total={resource.data?.total||0} change={setPage}/></>}
    <Text style={ui.heading}>Carpetas compartidas</Text>{folders.data?.folders.map((row:ClientRow)=><View style={ui.band} key={row.id}><Text style={ui.text}>{row.title}</Text><Action title={clientExpired(row.expires_at)?'Carpeta vencida':'Abrir carpeta'} disabled={clientExpired(row.expires_at)} onPress={()=>setFolder(row.id)}/></View>)}
    {quote&&<ClientQuote owner={owner} id={quote} close={()=>setQuote('')}/>}{folder&&<ClientFolder owner={owner} id={folder} close={()=>setFolder('')} openQuote={setQuote}/>}
  </View>;
}
function ClientFolder({owner,id,close,openQuote}:{owner:string;id:string;close:()=>void;openQuote:(id:string)=>void}) {
  const resource=useClientResource(`${owner}:folder:${id}`,()=>clientOperations.folder(owner,id));
  const [,tick]=useState(0);useEffect(()=>{const timer=setInterval(()=>tick(value=>value+1),1000);return()=>clearInterval(timer)},[]);
  const expired=clientExpired(resource.data?.collection.expires_at);
  return <ClientSheet title="Carpeta recibida" close={close}><Action title="Actualizar carpeta" onPress={resource.refresh}/><Notice text={resource.error|| (expired?'La carpeta venció. Solicitá un enlace actualizado.':'')}/>{resource.loading?<ActivityIndicator/>:!expired&&resource.data&&<><Text style={ui.heading}>{resource.data.collection.title}</Text><Text style={ui.text}>{resource.data.collection.message||''}</Text>{resource.data.quotes.map((quote:ClientRow)=><Action key={quote.id} title={quote.title||'Presupuesto'} onPress={()=>{if(!clientExpired(resource.data!.collection.expires_at)){close();openQuote(quote.id)}}}/>)}</>}</ClientSheet>;
}
function ClientQuote({owner,id,close}:{owner:string;id:string;close:()=>void}) {
  const [page,setPage]=useState(1), resource=useClientResource(`${owner}:quote:${id}:${page}`,()=>clientOperations.quote(owner,id,page)), action=useClientAction(`${owner}:${id}`);
  const row=resource.data?.quote;
  const open=(file:ClientRow)=>action.run(async()=>{const latest=await clientOperations.quote(owner,id,page);const allowed=latest.attachments.find((item:ClientRow)=>item.id===file.id);if(!allowed?.signed_url)throw Error('El archivo no está disponible. Actualizá los adjuntos.');if(action.isCurrent())await Linking.openURL(allowed.signed_url)},false);
  const respond=(decision:'approve'|'reject')=>{if(!row)return;Alert.alert(decision==='approve'?'Aceptar presupuesto':'Rechazar presupuesto','La respuesta no registra un pago.',[{text:'Volver',style:'cancel'},{text:'Confirmar',onPress:()=>action.run(async()=>{await clientOperations.decide(owner,row,decision);if(action.isCurrent())resource.refresh()})}])};
  return <ClientSheet title="Documento recibido" close={close} locked={action.busy}><Action title="Actualizar documento y adjuntos" disabled={action.busy} onPress={()=>{action.reset();resource.refresh()}}/><Notice text={resource.error||action.error}/>{resource.loading?<ActivityIndicator/>:row&&<>
    <Text style={ui.title}>{row.title}</Text><Text style={ui.muted}>{row.technician_name} · {row.status}</Text><Text style={ui.heading}>{clientMoney(row.total_amount)}</Text><Text style={ui.muted}>Vencimiento: {row.valid_until||'No informado'}</Text>
    {resource.data?.items.map((item:ClientRow)=><View style={ui.band} key={item.id}><Text style={ui.text}>{item.description}</Text><Text style={ui.muted}>{item.quantity??'—'} {item.unit||''} · {clientMoney(item.total_price)}</Text></View>)}
    <ClientPager page={page} size={50} total={resource.data?.total||0} change={setPage}/><Text style={ui.text}>{row.notes||''}</Text><Text style={ui.text}>{row.terms||''}</Text>
    {resource.data?.attachments.map((file:ClientRow)=><Action key={file.id} title={file.file_name||'Adjunto autorizado'} disabled={action.busy||!file.signed_url} onPress={()=>open(file)}/>)}
    {['presented','sent'].includes(row.status)&&!clientExpired(row.valid_until)&&<><Action title="Aceptar presupuesto" disabled={action.busy||action.blocked} onPress={()=>respond('approve')}/><Action title="Rechazar presupuesto" disabled={action.busy||action.blocked} onPress={()=>respond('reject')}/></>}
  </>}</ClientSheet>;
}
