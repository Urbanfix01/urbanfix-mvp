import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Action, Field, Notice, ui } from '../../projects/ProjectUI';
import { useProjectOwner } from '../../projects/ProjectSession';
import { offerFields, operationId, operationMoney, professionalOperations, type OperationRow } from '../../services/professionalOperations';
import { emptyOfferDraft, offerDrafts, type OfferDraft } from '../../services/professionalDrafts';
import { clientReceipt } from '../../services/clientReceipts';
import { confirmOperation, OperationSheet, OperationState, useOperationAction, useOperationResource } from './OperationUI';
import { MessageSheet } from './MessageWorkspace';

export function ProfessionalOpportunityScreen() {
  const owner = useProjectOwner(), route = useRoute<any>(), navigation = useNavigation<any>();
  const id = String(route.params?.requestId || route.params?.request?.id || '');
  return <ProfessionalOpportunity key={`${owner}:${id}`} owner={owner} id={id} close={() => navigation.goBack()} initialPriced={route.params?.priced === true}/>;
}
export default function ProfessionalOpportunity({ owner, id, close, initialPriced = false }: { owner: string; id: string; close: () => void; initialPriced?: boolean }) {
  const resource = useOperationResource(owner, `opportunity:${id}`, () => professionalOperations.opportunity(owner, id));
  const [draft, setDraft] = useState<OfferDraft>(() => ({ ...emptyOfferDraft(), priced: initialPriced })), [draftReady, setDraftReady] = useState(false), [notice, setNotice] = useState('');
  const [messaging, setMessaging] = useState(false);
  const savedDraft = useRef(''), dirty = useRef(false);
  const receipt = clientReceipt(owner, `professional-offer:${id}`), action = useOperationAction(`${owner}:opportunity:${id}`, resource.saved), row = resource.data?.request;
  useEffect(() => {
    let active = true;
    void offerDrafts.read(owner, id).then(value => { if (active) {
      const pending = receipt.get()?.payload;
      if (pending) setDraft({ priced: pending.price_ars !== null, message: pending.message, price_ars: String(pending.price_ars ?? ''), visit_eta_hours: String(pending.visit_eta_hours ?? ''), eta_hours: String(pending.eta_hours ?? '') });
      else if (value) setDraft(value);
      savedDraft.current = JSON.stringify(value || { ...emptyOfferDraft(), priced: initialPriced });
    } }).catch(() => { if (active) setNotice('No pudimos leer el borrador guardado. No se reemplazará automáticamente.'); }).finally(() => { if (active) setDraftReady(true); });
    return () => { active = false; };
  }, [owner, id]);
  dirty.current = draftReady && savedDraft.current !== JSON.stringify(draft);
  const locked = action.busy || !draftReady || Boolean(receipt.get());
  const update = (key: keyof OfferDraft, value: string | boolean) => { if (!locked) setDraft(current => ({ ...current, [key]: value })); };
  const leave = () => {
    if (action.busy) return;
    if (dirty.current && !receipt.get()) Alert.alert('Borrador sin guardar', 'Podés volver a guardarlo en este teléfono antes de salir. Salir descarta solo los cambios sin guardar de este pedido.', [{ text: 'Seguir editando', style: 'cancel' }, { text: 'Salir sin guardar', style: 'destructive', onPress: close }]); else close();
  };
  const save = () => action.run(async () => { await offerDrafts.save(owner, id, draft); if (action.isCurrent()) { savedDraft.current = JSON.stringify(draft); dirty.current = false; setNotice('Borrador guardado en este teléfono. Todavía no se envió al cliente.'); } }, false);
  const send = () => {
    if (!row || action.busy || action.blocked || resource.saved) return;
    let fields: OperationRow;
    try { fields = receipt.get()?.payload || offerFields(draft, draft.priced); } catch (failure) { action.setError(failure instanceof Error ? failure.message : 'Revisá la propuesta.'); return; }
    confirmOperation(fields.price_ars === null ? 'Enviar postulación sin precio' : 'Enviar propuesta comercial', `${fields.message}\n${fields.price_ars === null ? 'Sin presupuesto ni importe.' : operationMoney(fields.price_ars)}\nEsto no registra un pago.`, () => void action.run(async () => {
      await receipt.send(fields, (_deliveryId, captured) => professionalOperations.offer(owner, id, captured));
      if (!action.isCurrent()) return;
      try { await offerDrafts.remove(owner, id); } catch { if (action.isCurrent()) setNotice('La respuesta fue confirmada. No se pudo quitar el borrador local anterior.'); }
      if (action.isCurrent()) { savedDraft.current = JSON.stringify(draft); dirty.current = false; setNotice('Respuesta confirmada por el servicio. Actualizá para ver la propuesta enviada.'); resource.refresh(); }
    }));
  };
  if (messaging && row) return <MessageSheet owner={owner} audience="professional"
    target={{ request_id: id, subject: row.title }} close={() => setMessaging(false)} />;
  return <OperationSheet title="Pedido y respuesta profesional" close={leave} locked={action.busy}><Action title="Actualizar pedido" disabled={action.busy} onPress={() => { action.reset(); resource.refresh(); }}/><OperationState resource={resource}/><Notice text={action.error || notice}/>
    {!operationId(id) && <Notice text="El pedido no tiene un identificador válido."/>}
    {row && <><Text style={ui.title}>{row.title}</Text><Text style={ui.text}>{row.category} · {row.city} · {row.province}</Text><Text style={ui.text}>{row.description}</Text><Text style={ui.muted}>{row.preferred_window}</Text>
      {row.files_allowed && <Action title="Consultar fotos autorizadas" disabled={action.busy || resource.saved} onPress={() => action.run(async () => {
        const files = await professionalOperations.files(owner, id); if (!action.isCurrent()) return;
        Alert.alert('Fotos privadas del pedido', 'Elegí una foto para abrirla con un permiso actualizado.', [{ text: 'Cerrar', style: 'cancel' }, ...files.filter((file: OperationRow) => file.signed_url).map((file: OperationRow) => ({ text: file.name, onPress: () => void action.run(async () => { const latest = await professionalOperations.files(owner, id); const found = latest.find((item: OperationRow) => item.id === file.id); if (!found?.signed_url) throw Error('La foto ya no está disponible.'); if (action.isCurrent()) await Linking.openURL(found.signed_url); }, false) }))]);
      }, false)}/>}
      {row.proposal && <View style={ui.band}><Text style={ui.heading}>Tu respuesta enviada</Text><Text style={ui.text}>{row.proposal.response_message}</Text><Text style={ui.muted}>{row.proposal.price_ars === null ? 'Postulación sin presupuesto' : operationMoney(row.proposal.price_ars)} · {row.proposal.quote_status}</Text></View>}
      {['submitted', 'accepted'].includes(row.proposal?.quote_status) ? <Action title="Mensajes con el vecino"
        icon="chatbubble-outline" disabled={action.busy || resource.saved} onPress={() => setMessaging(true)} /> : null}
      {(row.can_offer || receipt.get()) && <View style={ui.band}><Notice text="Preparar o guardar este borrador no cambia el pedido del cliente ni reemplaza otros borradores."/>
        <Action title={draft.priced ? 'Propuesta con importe' : 'Postulación sin precio'} disabled={locked} onPress={() => update('priced', !draft.priced)}/>
        <Field label="Presentación y alcance" value={draft.message} onChangeText={value => update('message', value)} multiline maxLength={1500} editable={!locked}/>
        {draft.priced && <Field label="Importe de la propuesta (ARS)" value={draft.price_ars} onChangeText={value => update('price_ars', value)} keyboardType="decimal-pad" maxLength={30} editable={!locked}/>}
        <Field label="Visita estimada en horas (opcional)" value={draft.visit_eta_hours} onChangeText={value => update('visit_eta_hours', value)} keyboardType="number-pad" maxLength={6} editable={!locked}/>
        {draft.priced && <Field label="Duración estimada en horas (opcional)" value={draft.eta_hours} onChangeText={value => update('eta_hours', value)} keyboardType="number-pad" maxLength={6} editable={!locked}/>}
        <Action title="Guardar borrador en este teléfono" disabled={locked} onPress={save}/>
        {receipt.get() && <Notice text="El envío quedó sin confirmar. El reintento conserva los datos originales; no se envía automáticamente."/>}
        <Action title={receipt.get() ? 'Reintentar la misma respuesta' : 'Revisar y enviar respuesta'} primary disabled={!draftReady || action.busy || action.blocked || resource.saved} onPress={send}/>
      </View>}
    </>}
  </OperationSheet>;
}
