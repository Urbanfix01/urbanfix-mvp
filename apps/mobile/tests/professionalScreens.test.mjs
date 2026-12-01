import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { fixture,mocks,render,close,action,field,words,confirm,deferred,requestId,quoteId } from './helpers/operationScreenHarness.mjs';
const {default:Opportunity}=await loadMobile('src/screens/operations/ProfessionalOpportunity.tsx',mocks);
const workMocks={...mocks,'react-native':mocks['react-native']+";export const Keyboard={dismiss(){}};",
 '@tanstack/react-query':`export const useQuery=options=>{const f=globalThis.__operationsQA;return {data:options.enabled?f.locations:undefined,isFetching:false}};`};
const {ProfessionalWork,ProfessionalJob}=await loadMobile('src/screens/operations/ProfessionalWorkScreen.tsx',workMocks);
const {ProfessionalAgenda,ProfessionalSchedule}=await loadMobile('src/screens/operations/ProfessionalAgendaScreen.tsx',workMocks);
after(()=>delete globalThis.__operationsQA);
test('saving a scoped offer draft does not submit it, and closing unsaved changes requires an explicit choice',async()=>{
 const f=fixture();let left=0;const tree=await render(Opportunity,{owner:f.owner,id:requestId,close:()=>left++});
 try{await act(async()=>field(tree,'Presentación y alcance').props.onChangeText('Alcance conservado QA'));await act(async()=>action(tree,'Cerrar').props.onPress());assert.equal(left,0);assert.match(f.alerts.at(-1)[0],/Borrador/);assert.equal(f.calls.length,0);
 await act(async()=>action(tree,'Guardar borrador en este teléfono').props.onPress());assert.equal(f.storage.get(f.owner+':'+requestId).message,'Alcance conservado QA');assert.equal(f.calls.length,0);await act(async()=>action(tree,'Cerrar').props.onPress());assert.equal(left,1);
 }finally{await close(tree)}
});
test('a price-free application reviews exact content, survives an uncertain response and cannot double-submit',async()=>{
 const f=fixture();f.offerFailure=true;const tree=await render(Opportunity,{owner:f.owner,id:requestId,close:()=>{}});
 try{await act(async()=>field(tree,'Presentación y alcance').props.onChangeText('Presentación QA'));await act(async()=>action(tree,'Revisar y enviar respuesta').props.onPress());assert.equal(f.calls.length,0);assert.match(f.alerts.at(-1)[0],/sin precio/);await act(async()=>{confirm(f).onPress();confirm(f).onPress()});assert.equal(f.calls.length,1);assert.equal(f.calls[0][3].price_ars,null);assert.equal(field(tree,'Presentación y alcance').props.editable,false);
 f.offerFailure=false;await act(async()=>action(tree,'Actualizar pedido').props.onPress());await act(async()=>action(tree,'Reintentar la misma respuesta').props.onPress());await act(async()=>confirm(f).onPress());assert.equal(f.calls.length,2);assert.deepEqual(f.calls[0][3],f.calls[1][3]);
 }finally{await close(tree)}
});
test('a commercial proposal preserves a pending draft and the chosen request identity',async()=>{
 const f=fixture();f.storage.set(f.owner+':'+requestId,{message:'Borrador QA',price_ars:'1200,50',visit_eta_hours:'12',eta_hours:'8',priced:true});const tree=await render(Opportunity,{owner:f.owner,id:requestId,close:()=>{}});
 try{assert.equal(field(tree,'Presentación y alcance').props.value,'Borrador QA');await act(async()=>action(tree,'Revisar y enviar respuesta').props.onPress());assert.match(f.alerts.at(-1)[0],/comercial/);await act(async()=>confirm(f).onPress());assert.equal(f.calls[0][2],requestId);assert.equal(f.calls[0][3].price_ars,1200.50);assert.equal(f.calls[0][3].eta_hours,8);}finally{await close(tree)}
});
test('a failed list is not rendered as an empty account, and a late response cannot replace another account',async()=>{
 const f=fixture(),pending=deferred(),owner=f.owner;f.api.jobs=()=>pending.promise;const tree=await render(ProfessionalWork,{owner,initial:'jobs'});
 try{f.owner='77777777-7777-4777-8777-777777777777';f.api.jobs=async newOwner=>({owner:newOwner,jobs:[{...f.job,title:'Trabajo B'}],total:1});await act(async()=>tree.update(React.createElement(ProfessionalWork,{owner:f.owner,initial:'jobs'})));await act(async()=>pending.resolve({owner,jobs:[{...f.job,title:'PRIVATE A'}],total:1}));assert.match(words(tree),/Trabajo B/);assert.doesNotMatch(words(tree),/PRIVATE A/);f.resourceFailure=true;await act(async()=>tree.root.findByType('Header').props.action.props.onPress());assert.doesNotMatch(words(tree),/No hay resultados|Sin trabajos activos/);assert.match(words(tree),/No pudimos consultar/);}finally{await close(tree)}
});
test('work transitions require confirmation, cannot double-submit, and never claim success after a conflict',async()=>{
 const f=fixture();f.transitionFailure=true;const tree=await render(ProfessionalJob,{owner:f.owner,id:requestId,close:()=>{}});
 try{await act(async()=>action(tree,'Iniciar trabajo').props.onPress());assert.equal(f.calls.length,0);assert.match(f.alerts.at(-1)[1],/no registra pagos/);await act(async()=>{confirm(f).onPress();confirm(f).onPress()});assert.equal(f.calls.length,1);assert.equal(f.calls[0][2].version,3);assert.equal(action(tree,'Iniciar trabajo').props.disabled,true);assert.match(words(tree),/estado cambió/);}finally{await close(tree)}
});
test('Mis trabajos maps only visible assigned work locations and opens the same detail from its marker', async () => {
 const f=fixture();
 f.api.jobs=async owner=>({owner,jobs:[f.job,{...f.job,id:quoteId,title:'Trabajo sin ubicación',work_location:null}],total:2});
 f.locations=new Map([[requestId,{version:f.job.version,point:{lat:-34.6,lng:-58.38}}],[quoteId,{version:f.job.version,point:{lat:4,lng:5}}]]);
 const tree=await render(ProfessionalWork,{owner:f.owner,initial:'jobs'});
 try{
  const map=tree.root.findByType('Map');
  assert.deepEqual(map.props.points.map(point=>point.id),[requestId]);
  assert.equal(map.props.markerPopup,false);
  assert.match(words(tree),/sin ubicación guardada/);
  await act(async()=>map.props.onSelect(map.props.points[0]));
  assert.match(words(tree),/Detalle del trabajo/);
  await act(async()=>action(tree,'Cerrar').props.onPress());
  await act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'Oportunidades'}).props.onPress());
  assert.equal(tree.root.findAllByType('Map').length,0);
 }finally{await close(tree)}
});
test('a selected work opens its own visit scheduler and returns to refreshed detail',async()=>{
 const f=fixture();f.job.status='selected';
 f.api.schedule=async(owner,target,dates)=>{
  f.calls.push(['schedule',owner,target,dates]);
  f.job={...f.job,status:'scheduled'};
  return {};
 };
 const tree=await render(ProfessionalJob,{owner:f.owner,id:requestId,close:()=>{}});
 const select=label=>act(async()=>tree.root.findByProps({accessibilityLabel:label}).props.onPress());
 try {
  await act(async()=>action(tree,'Coordinar visita').props.onPress());
  await select('Fecha del turno');
  await act(async()=>tree.root.findByType('DatePicker').props.onChange({type:'set'},new Date(2099,0,12,9)));
  await act(async()=>action(tree,'Listo').props.onPress());
  await select('Hora del turno');
  await act(async()=>action(tree,'Listo').props.onPress());
  await act(async()=>action(tree,'Agendar turno').props.onPress());
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][2].kind,'request');
  assert.equal(f.calls[0][2].id,requestId);
  assert.match(words(tree),/Agendado/);
  assert.ok(action(tree,'Iniciar trabajo'));
  assert.equal(action(tree,'Agendar turno'),undefined);
 } finally {await close(tree)}
});
test('the compact agenda opens the right request and preserves the local day across week and month navigation',async()=>{
 const f=fixture();f.api.agenda=async(owner,state)=>({owner,...state,total:1,days:[],events:[{id:'appointment-qa',kind:'request',request_id:requestId,title:'Visita QA',starts_at:'2026-11-24T12:00:00Z'}],pending:[],pending_total:0,tasks:[],task_total:0,undated_tasks:0});const tree=await render(ProfessionalAgenda,{owner:f.owner});
 const press=label=>act(async()=>tree.root.findByProps({accessibilityLabel:label}).props.onPress());
 try{
  const initialKey=f.resources.at(-1).resource;
  assert.equal(tree.root.findAllByType('Calendar').length,0);
  await press('Semana siguiente');
  assert.notEqual(f.resources.at(-1).resource,initialKey);
  await press('Hoy');
  assert.equal(f.resources.at(-1).resource,initialKey);
  await press('Mostrar calendario mensual');
  const month=tree.root.findByType('Calendar').props.current;
  await act(async()=>tree.root.findByType('Calendar').props.onMonthChange({dateString:month}));
  assert.equal(f.resources.at(-1).resource,initialKey);
  await act(async()=>tree.root.findByType('Calendar').props.onMonthChange({dateString:'2027-01-01'}));
  await act(async()=>tree.root.findByType('Calendar').props.onDayPress({dateString:'2027-01-15'}));
  assert.match(f.resources.at(-1).resource,/2027-01-15/);
  assert.equal(tree.root.findAllByType('Calendar').length,0);
  assert.match(words(tree),/Zona horaria/);
  await press('Abrir detalle de agenda de Visita QA');
  assert.match(words(tree),/Trabajo QA/);
  assert.match(f.resources.at(-2).resource+f.resources.at(-1).resource,new RegExp(requestId));
 }finally{await close(tree)}
});
test('Agenda retains the iOS date picker and reports a rejected save without claiming success',async()=>{
 const f=fixture();f.scheduleFailure=true;let saved=0;const tree=await render(ProfessionalSchedule,{owner:f.owner,kind:'quote',id:quoteId,close:()=>{},onSaved:()=>saved++});
 const select=label=>act(async()=>tree.root.findByProps({accessibilityLabel:label}).props.onPress());
 try{
  await act(async()=>action(tree,'Agendar turno').props.onPress());
  assert.equal(f.calls.length,0);
  await select('Fecha del turno');
  await act(async()=>tree.root.findByType('DatePicker').props.onChange({type:'set'},new Date(2099,0,12,9)));
  assert.equal(tree.root.findAllByType('DatePicker').length,1);
  await act(async()=>action(tree,'Listo').props.onPress());
  await select('Hora del turno');
  await act(async()=>tree.root.findByType('DatePicker').props.onChange({type:'set'},new Date(2099,0,12,14,30)));
  await act(async()=>action(tree,'Listo').props.onPress());
  await act(async()=>{const schedule=action(tree,'Agendar turno').props.onPress;schedule();schedule()});
  assert.equal(f.calls.length,1);
  assert.equal(saved,0);
  assert.match(words(tree),/No se guardó/);
  assert.equal(action(tree,'Agendar turno'),undefined);
  f.scheduleFailure=false;
  await act(async()=>action(tree,'Actualizar estado').props.onPress());
  await act(async()=>action(tree,'Agendar turno').props.onPress());
  assert.equal(saved,1);
  assert.deepEqual(f.calls[0][3],f.calls[1][3]);
 }finally{await close(tree)}
});
test('Agenda blocks server edits while reading a saved copy and does not pretend an error is a free day',async()=>{
 const f=fixture();f.saved=true;const tree=await render(ProfessionalSchedule,{owner:f.owner,kind:'quote',id:quoteId,close:()=>{},onSaved:()=>{throw Error('No mutation')}});
 try{assert.equal(action(tree,'Agendar turno').props.disabled,true);assert.equal(f.calls.length,0);}finally{await close(tree)}
 f.resourceFailure=true;const agenda=await render(ProfessionalAgenda,{owner:f.owner});try{assert.match(words(agenda),/No pudimos consultar/);assert.doesNotMatch(words(agenda),/Sin turnos para este día/);}finally{await close(agenda)}
});
test('Agenda maps only real work coordinates and preserves the contact/work address distinction',async()=>{
 const f=fixture(),now=new Date(),day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;f.quotes.rows=[{id:quoteId,scheduled_date:day,location_lat:-34.6,location_lng:-58.4,location_address:'Obra QA',client_address:'Contacto QA'},{id:'no-point',scheduled_date:day,location_lat:null,location_lng:null}];const tree=await render(ProfessionalAgenda,{owner:f.owner});
 try{const map=tree.root.findByType('Map');assert.deepEqual(map.props.points.map(row=>row.id),[quoteId]);assert.equal(map.props.points[0].address,'Obra QA');assert.equal(map.props.region.latitude,-34.6);assert.match(words(tree),/sin ubicación de obra/);}finally{await close(tree)}
});
