import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Field, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { cashReceiptDisplayDate } from '../../services/cashReceiptFields';
import { operationMoney } from '../../services/professionalOperationFields';
import { contactHistorySize, readContactQuotes, readProfessionalContacts, saveProfessionalContact,
  type ContactFields, type ProfessionalContact } from '../../services/professionalContacts';
import { normalizeRubroText } from '../../utils/rubros';
import { getStatusLabelEs } from '../../utils/status';
import { COLORS, LAYOUT } from '../../utils/theme';
import { commercial } from './CommercialUI';
import { OperationSheet } from './OperationUI';

const listLimit = 20;
const empty: ContactFields = { name: '', email: '', phone: '', address: '', notes: '' };
const contactFields = [
  { key: 'name', label: 'Nombre', max: 180 },
  { key: 'phone', label: 'Teléfono', max: 80, keyboard: 'phone-pad' },
  { key: 'email', label: 'Correo electrónico', max: 220, keyboard: 'email-address' },
  { key: 'address', label: 'Dirección del contacto', max: 300 },
  { key: 'notes', label: 'Notas privadas', max: 1500 },
] as const;
const contactKey = (owner: string) => ['professional-contacts', owner];

export default function ClientsScreen() {
  const owner = useProjectOwner(), saved = useSavedAccount(), navigation = useNavigation<any>(), cache = useQueryClient();
  const [search, setSearch] = useState(''), [limit, setLimit] = useState(listLimit);
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<{ contact?: ProfessionalContact }>();
  const [feedback, setFeedback] = useState('');
  const contacts = useQuery({ queryKey: contactKey(owner), queryFn: ({ signal }) => readProfessionalContacts(owner, signal), enabled: !saved, retry: false });
  const terms = normalizeRubroText(search).split(' ').filter(Boolean);
  const visible = !saved && !contacts.isError ? (contacts.data ?? []).filter(contact => {
    const text = normalizeRubroText([contact.name, contact.email, contact.phone, contact.address].join(' '));
    return terms.every(term => text.includes(term));
  }) : [];
  const current = !saved && !contacts.isError ? contacts.data?.find(contact => contact.id === selected) : undefined;
  const refresh = () => { if (!saved) void contacts.refetch(); };
  const onSaved = (contact: ProfessionalContact) => {
    cache.setQueryData<ProfessionalContact[]>(contactKey(owner), old => old ?
      [...old.filter(item => item.id !== contact.id), contact].sort((a, b) => a.name.localeCompare(b.name, 'es')) : undefined);
    setSelected(contact.id);
    setFeedback('Contacto guardado.');
    setEditing(undefined);
    refresh();
  };

  return <View style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} action={<IconButton header name="refresh-outline" label="Actualizar clientes"
      disabled={contacts.isFetching || saved} onPress={refresh} />} />
    <BrandScrollView contentContainerStyle={[ui.content, commercial.content]} keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Clientes" subtitle="Contactos e historial comercial" />
      <Notice text={saved ? 'Conectate para consultar tus contactos.' : contacts.error?.message} />
      {!saved && contacts.isPending ? <ActivityIndicator accessibilityLabel="Cargando clientes" /> : null}
      {!saved && contacts.isError ? <Action title="Reintentar" onPress={refresh} /> : null}
      {!saved && contacts.isSuccess ? <>
        <View style={[commercial.surface, styles.search]}>
          <Ionicons name="search-outline" size={19} color={COLORS.brand} />
          <TextInput style={[ui.input, styles.input]} accessibilityLabel="Buscar clientes" placeholder="Nombre, teléfono o zona"
            placeholderTextColor={COLORS.textSecondary} value={search} onChangeText={text => { setSearch(text); setLimit(listLimit); }}
            autoCorrect={false} maxLength={120} returnKeyType="search" />
          {search ? <IconButton name="close-outline" label="Limpiar búsqueda" onPress={() => setSearch('')} /> : null}
        </View>
        <Action title="Nuevo cliente" icon="person-add-outline" primary onPress={() => { setFeedback(''); setEditing({}); }} />
        {feedback ? <Text style={commercial.feedback} accessibilityLiveRegion="polite">{feedback}</Text> : null}
        <Text style={ui.muted}>{visible.length} {visible.length === 1 ? 'contacto' : 'contactos'}</Text>
        {visible.length === 0 ? <Text style={[commercial.surface, commercial.empty]}>
          {search ? 'Sin coincidencias para esta búsqueda.' : 'Todavía no tenés contactos guardados.'}
        </Text> : null}
        {visible.slice(0, limit).map(contact => <Pressable key={contact.id} accessibilityRole="button" accessibilityLabel={'Ver cliente ' + contact.name}
          onPress={() => { setFeedback(''); setSelected(contact.id); }} style={({ pressed }) => [commercial.surface, commercial.row, pressed && ui.pressed]}>
          <View style={styles.avatar}><Text style={commercial.amount}>{contact.name.slice(0, 1).toLocaleUpperCase('es')}</Text></View>
          <View style={commercial.grow}><Text style={commercial.title} numberOfLines={2}>{contact.name}</Text>
            {contact.phone || contact.email || contact.address ? <Text style={ui.muted} numberOfLines={1}>{contact.phone || contact.email || contact.address}</Text> : null}</View>
          <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
        </Pressable>)}
        {visible.length > limit ? <Action title="Ver más clientes" onPress={() => setLimit(value => value + listLimit)} /> : null}
      </> : null}
    </BrandScrollView>
    {editing && !saved ? <ContactEditor key={editing.contact?.id ?? 'new'} owner={owner} contact={editing.contact} close={() => setEditing(undefined)}
      onSaved={onSaved} onUncertain={refresh} /> : current ? <ContactDetail key={current.id} owner={owner} contact={current}
      close={() => setSelected(undefined)} edit={() => setEditing({ contact: current })}
      newProject={() => { setSelected(undefined); navigation.navigate('NewProject', { contactId: current.id }); }}
      openQuote={id => { setSelected(undefined); navigation.navigate('JobDetail', { jobId: id }); }} /> : null}
  </View>;
}

function ContactDetail({ owner, contact, edit, close, newProject, openQuote }: {
  owner: string; contact: ProfessionalContact; edit: () => void; close: () => void;
  newProject: () => void; openQuote: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const quotes = useQuery({ queryKey: ['contact-quotes', owner, contact.id, page],
    queryFn: ({ signal }) => readContactQuotes(owner, contact.id, page, signal), retry: false, staleTime: 0 });
  return <OperationSheet title={contact.name} close={close}>
    <View style={[commercial.surface, commercial.content]}>
      <Text style={commercial.title}>Datos de contacto</Text>
      {contact.phone ? <Text style={ui.text}>{contact.phone}</Text> : null}
      {contact.email ? <Text style={ui.text}>{contact.email}</Text> : null}
      {contact.address ? <View><Text style={ui.muted}>Dirección del contacto</Text><Text style={ui.text}>{contact.address}</Text></View> : null}
      {contact.notes ? <View><Text style={ui.muted}>Notas privadas</Text><Text style={ui.text}>{contact.notes}</Text></View> : null}
      <Action title="Editar contacto" icon="pencil-outline" onPress={edit} />
      <Action title="Nuevo proyecto con este cliente" icon="folder-open-outline" onPress={newProject} />
    </View>
    <View style={[commercial.surface, commercial.content]}>
      <Text accessibilityRole="header" style={commercial.title}>Presupuestos vinculados</Text>
      {quotes.isPending ? <ActivityIndicator accessibilityLabel="Cargando historial del cliente" /> : null}
      {quotes.isError ? <><Notice text={quotes.error.message} /><Action title="Actualizar historial" onPress={() => void quotes.refetch()} /></> : null}
      {quotes.isSuccess && quotes.data.total === 0 ? <Text style={ui.muted}>Este contacto todavía no tiene presupuestos vinculados.</Text> : null}
      {quotes.isSuccess && quotes.data.rows.map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={'Abrir presupuesto ' + (row.title || row.quote_number || '')}
        style={[commercial.surface, commercial.row]} onPress={() => openQuote(row.id)}>
        <View style={commercial.grow}><Text style={commercial.title}>{row.title || row.quote_number || 'Presupuesto'}</Text>
          <Text style={ui.muted}>{cashReceiptDisplayDate(row.created_at.slice(0, 10))} · {getStatusLabelEs(row.status)}
            {row.archived_at ? ' · Archivado' : ''}</Text></View>
        <Text style={commercial.amount}>{operationMoney(row.total_amount)}</Text>
      </Pressable>)}
      {quotes.isSuccess && (page > 1 || quotes.data.total > contactHistorySize) ? <View style={commercial.metricRow}>
        <Action title="Anterior" disabled={page <= 1} onPress={() => setPage(value => value - 1)} />
        <Action title="Siguiente" disabled={page * contactHistorySize >= quotes.data.total} onPress={() => setPage(value => value + 1)} />
      </View> : null}
    </View>
  </OperationSheet>;
}

function ContactEditor({ owner, contact, close, onSaved, onUncertain }: {
  owner: string; contact?: ProfessionalContact; close: () => void; onSaved: (row: ProfessionalContact) => void; onUncertain: () => void;
}) {
  const [form, setForm] = useState<ContactFields>(contact ?? empty), [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false), [unconfirmed, setUnconfirmed] = useState(false);
  const running = useRef(false);
  const save = async () => {
    if (running.current || unconfirmed) return;
    running.current = true;
    setBusy(true);
    setMessage('');
    try {
      onSaved(await saveProfessionalContact(owner, form, contact));
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      const uncertain = !status || status >= 500 || Boolean(contact && status === 409);
      if (uncertain) {
        setUnconfirmed(true);
        onUncertain();
      }
      setMessage(uncertain ? contact ? 'Cerrá el formulario y revisá el contacto actualizado.' :
        'El alta quedó sin confirmar. Cerrá el formulario y revisá la lista antes de cargar el contacto de nuevo.' :
        error instanceof Error ? error.message : 'No pudimos guardar el contacto.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return <OperationSheet title={contact ? 'Editar contacto' : 'Nuevo cliente'} close={close} locked={busy}>
    {contactFields.map(field => <Field key={field.key} label={field.label} maxLength={field.max} value={form[field.key]}
      keyboardType={'keyboard' in field ? field.keyboard : 'default'} multiline={field.key === 'notes'} editable={!busy && !unconfirmed}
      onChangeText={text => setForm(values => ({ ...values, [field.key]: text }))} />)}
    <Notice text={message} />
    <Action title="Guardar contacto" icon="checkmark" primary busy={busy} disabled={unconfirmed || !form.name.trim()} onPress={() => void save()} />
  </OperationSheet>;
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', padding: 0, paddingHorizontal: 10, gap: 6 },
  input: { flex: 1, minWidth: 0, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 },
  avatar: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.accentSoft,
    borderRadius: LAYOUT.controlRadius },
});
