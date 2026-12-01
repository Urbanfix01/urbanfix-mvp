import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { Action, Field, Notice } from '../../projects/ProjectUI';
import { loadProjectClients, type ProjectClient } from '../../projects/projectServices';
import { operationDay, professionalOperations, visitFields } from '../../services/professionalOperations';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { normalizeRubroText } from '../../utils/rubros';
import { AgendaDateTimeFields } from './AgendaDateTimeFields';
import { OperationSheet, useOperationAction } from './OperationUI';

type Props = { owner: string; initialDay: string; close: () => void; onSaved: (startsAt: string) => void };
type Visit = Parameters<typeof professionalOperations.createVisit>[1];
const missingClientMessage = 'Escribí el nombre del cliente o elegí un contacto.';

export function NewAgendaVisit({ owner, initialDay, close, onSaved }: Props) {
  const today = operationDay();
  const [day, setDay] = useState(initialDay < today ? today : initialDay);
  const [time, setTime] = useState('');
  const [client, setClient] = useState<ProjectClient>();
  const [manualName, setManualName] = useState('');
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState(false);
  const command = useRef<Visit | null>(null);
  const action = useOperationAction(`${owner}:new-agenda-visit`);
  const contacts = useQuery({
    queryKey: ['agenda-contacts', owner],
    queryFn: () => loadProjectClients({ owner, countryCode: 'AR' }),
    enabled: choosing,
    gcTime: 0,
  });
  const results = (contacts.data ?? []).filter(row =>
    normalizeRubroText(`${row.name} ${row.email} ${row.phone}`).includes(normalizeRubroText(search)));
  const locked = action.busy || action.blocked;
  const save = (visit: Visit) => void action.run(async () => {
    try {
      const saved = await professionalOperations.createVisit(owner, visit);
      if (action.isCurrent()) onSaved(saved.startsAt);
    } catch (failure) {
      const status = (failure as { status?: number })?.status;
      if (status === 400 || status === 404) {
        command.current = null;
        action.setError(failure instanceof Error ? failure.message : 'Revisá los datos del turno.');
        if (status === 404 && visit.contactId) {
          setManualName(client?.name ?? '');
          setClient(undefined);
          setChoosing(false);
        }
        return;
      }
      throw failure;
    }
  });
  const submit = () => {
    if (locked || command.current) return;
    const clientName = manualName.trim();
    if (choosing || (!client && !clientName)) { action.setError(missingClientMessage); return; }
    try {
      const dates = visitFields({ starts_at: `${day}T${time}`, ends_at: '', notes: '' });
      const visit: Visit = { id: randomUUID(), startsAt: dates.starts_at, ...(client ? { contactId: client.id } : { clientName }) };
      command.current = visit;
      save(visit);
    } catch (error) {
      action.setError(error instanceof Error ? error.message : 'Revisá la fecha y la hora.');
    }
  };

  return <OperationSheet title="Nuevo turno" close={close} locked={action.busy}>
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Cliente</Text>
      {client && !choosing ? <Pressable accessibilityRole="button" accessibilityLabel="Cambiar cliente"
        disabled={locked} onPress={() => setChoosing(true)} style={styles.selected}>
        <Ionicons name="person-circle-outline" size={24} color={COLORS.brand} />
        <Text style={styles.clientName}>{client.name}</Text>
        <Text style={styles.link}>Cambiar</Text>
      </Pressable> : !choosing ? <>
        <Field label="Nombre del cliente" placeholder="Ej. Ana Pérez" value={manualName}
          onChangeText={value => {
            setManualName(value);
            if (value.trim() && action.error === missingClientMessage) action.setError('');
          }} maxLength={160} editable={!locked} />
        <Action title="Elegir de Mis clientes" icon="people-outline" disabled={locked} onPress={() => setChoosing(true)} />
      </> : <>
        <Field label="Buscar cliente" placeholder="Nombre, teléfono o correo" value={search} onChangeText={setSearch} editable={!locked} />
        {contacts.isPending ? <Text style={styles.muted}>Consultando Mis clientes…</Text> : null}
        {contacts.isError ? <>
          <Notice text="No pudimos consultar Mis clientes." />
          <Action title="Reintentar clientes" onPress={() => void contacts.refetch()} />
        </> : null}
        {!contacts.isPending && !contacts.isError && !results.length ? <Text style={styles.muted}>
          {search.trim() ? 'Sin coincidencias.' : 'Todavía no tenés contactos guardados en Mis clientes.'}
        </Text> : null}
        {results.slice(0, 8).map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Elegir cliente ${row.name}`}
          accessibilityHint={row.phone || row.email || undefined}
          disabled={locked} onPress={() => {
            setClient(row);
            setChoosing(false);
            setSearch('');
            if (action.error === missingClientMessage) action.setError('');
          }} style={styles.clientRow}>
          <View style={styles.copy}>
            <Text style={styles.clientName}>{row.name}</Text>
            {row.phone || row.email ? <Text style={styles.muted}>{row.phone || row.email}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
        </Pressable>)}
        {results.length > 8 ? <Text style={styles.muted}>Buscá por nombre para ver más coincidencias.</Text> : null}
        <Action title="Escribir nombre" icon="create-outline" disabled={locked} onPress={() => {
          if (client) setManualName(client.name);
          setClient(undefined);
          setChoosing(false);
          setSearch('');
        }} />
      </>}
    </View>
    <View style={styles.card}>
      <AgendaDateTimeFields day={day} time={time} minimumDay={today} disabled={locked} onDay={setDay} onTime={setTime} />
    </View>
    <Notice text={action.error} />
    {action.blocked ? <Action title="Reintentar guardado" primary onPress={() => {
      if (!command.current) return;
      action.reset();
      save(command.current);
    }} /> : <Action title="Guardar turno" icon="calendar-outline" primary busy={action.busy} disabled={choosing} onPress={submit} />}
  </OperationSheet>;
}

const styles = StyleSheet.create({
  card: { gap: 9, padding: 12, marginBottom: 10, borderRadius: 15, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  title: { fontFamily: FONTS.title, fontSize: 15, color: COLORS.brand },
  selected: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1, gap: 3 },
  clientName: { flexShrink: 1, fontFamily: FONTS.subtitle, fontSize: 14, color: COLORS.brand },
  link: { marginLeft: 'auto', fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.brand },
  muted: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textLight },
  clientRow: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 5, borderTopWidth: 1, borderColor: COLORS.border },
});
