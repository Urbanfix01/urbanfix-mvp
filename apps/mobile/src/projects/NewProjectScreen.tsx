import React, { useEffect, useRef, useState } from 'react';
import { BrandScrollView } from '../navigation/BrandScreenScroll';
import { OfixBottomControls } from '../navigation/OfixBottomControls';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useProjectOwner } from './ProjectSession';
import { loadProjectClients, ProjectClient, projectRepository } from './projectServices';
import { Country, createProjectDraft, EMPTY_PROJECT_FORM, metadata, NewProjectForm, PROJECT_STEPS, validateProjectForm, type ProjectRecord } from './projectWorkspace';
import { locateProject, manualProjectPoint } from './projectLocation';
import { withStartupDeadline } from '../navigation/accountBoot';
import { Action, Field, IconButton, Notice, ProjectHeader, TEAL, ui } from './ProjectUI';
import ProjectPlanPreview from './ProjectPlanPreview';
import ProjectRubroPicker from './ProjectRubroPicker';
import { COMPLETE_HOME, projectWorkTypeLabel } from './projectWorkType';
import { ScreenTitle } from '../components/molecules/ScreenTitle';

export default function NewProjectScreen({ navigation, route }: any) {
  const owner = useProjectOwner();
  const contactId = typeof route.params?.contactId === 'string' ? route.params.contactId : undefined;
  return <NewProjectWithPreference key={owner + ':' + (contactId ?? '')} owner={owner}
    navigation={navigation} country={route.params?.countryCode} contactId={contactId} />;
}
const countryPreference = (owner: string) => `urbanfix:mobile-project-country:${owner}`;

function NewProjectWithPreference({ navigation, owner, country, contactId }: { navigation: any; owner: string; country?: Country; contactId?: string }) {
  const [initialCountry, setInitialCountry] = useState<Country | null>(() => country === 'AR' || country === 'UY' ? country : null);
  useEffect(() => {
    if (initialCountry) return;
    let active = true;
    void withStartupDeadline(() => AsyncStorage.getItem(countryPreference(owner)), { timeout: 3000 })
      .then(value => { if (active) setInitialCountry(value === 'UY' ? 'UY' : 'AR'); })
      .catch(() => { if (active) setInitialCountry('AR'); });
    return () => { active = false; };
  }, [initialCountry, owner]);
  if (initialCountry) return <ProjectForm navigation={navigation} owner={owner} initialCountry={initialCountry} contactId={contactId} />;
  return <SafeAreaView style={ui.root} edges={['bottom']}>
    <ProjectHeader back={() => navigation.goBack()} />
    <ScreenTitle title="Nuevo proyecto" inset />
    <ActivityIndicator accessibilityLabel="Cargando el proyecto" color={TEAL} />
  </SafeAreaView>;
}

function ProjectForm({ navigation, owner, initialCountry, contactId }: { navigation: any; owner: string; initialCountry: Country; contactId?: string }) {
  const [countryCode, setCountryCode] = useState(initialCountry);
  const scope = { owner, countryCode };
  const [form, setForm] = useState<NewProjectForm>({ ...EMPTY_PROJECT_FORM }), [step, setStep] = useState(0);
  const workType = form.workType ?? COMPLETE_HOME;
  const trade = workType.kind === 'trade' ? workType : null;
  const steps = trade ? PROJECT_STEPS.filter(item => item.id !== 'lot') : PROJECT_STEPS;
  const currentStep = steps[step];
  const reviewing = currentStep.id === 'review';
  const [errors, setErrors] = useState<Record<string, string>>({}), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [clients, setClients] = useState<ProjectClient[]>([]), [clientsBusy, setClientsBusy] = useState(true), [clientError, setClientError] = useState('');
  const [picker, setPicker] = useState(false), [search, setSearch] = useState(''), [gpsBusy, setGpsBusy] = useState(false);
  const [rubroPicker, setRubroPicker] = useState(false);
  const [manual, setManual] = useState(false), [lat, setLat] = useState(''), [lng, setLng] = useState('');
  const active = useRef(true), locationRequest = useRef(0), scroll = useRef<ScrollView>(null), saving = useRef(false);
  const exitAllowed = useRef(false), exitPrompt = useRef(false);
  const committed = useRef<ProjectRecord | null>(null);
  const awaitingContact = useRef(contactId);
  const [clientAttempt, setClientAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setClientsBusy(true); setClientError('');
    void loadProjectClients({ owner, countryCode }).then(rows => {
      if (!current) return;
      setClients(rows);
      if (!awaitingContact.current) return;
      const chosen = rows.find(item => item.id === awaitingContact.current);
      awaitingContact.current = undefined;
      if (chosen) setForm(previous => previous.clientName ? previous : {
        ...previous, clientName: chosen.name, clientReference: { contactId: chosen.id, owner },
      });
    })
      .catch((error) => { if (current) setClientError(error.message); }).finally(() => { if (current) setClientsBusy(false); });
    return () => { current = false; };
  }, [owner, countryCode, clientAttempt]);
  useEffect(() => { active.current = true; return () => { active.current = false; locationRequest.current++; }; }, []);
  const update = (key: keyof NewProjectForm, value: any) => {
    if (saving.current || committed.current) return;
    if (key === 'clientName') awaitingContact.current = undefined;
    if (key === 'location') { locationRequest.current++; setGpsBusy(false); }
    setForm((previous) => ({ ...previous, [key]: value, ...(key === 'clientName' ? { clientReference: null } : {}), ...(key === 'location' ? { siteLocation: null } : {}) }));
    setErrors((previous) => ({ ...previous, [key]: '' })); setMessage('');
  };
  const go = (next: number) => { if (saving.current || committed.current) return; locationRequest.current++; setGpsBusy(false); setStep(next); setMessage(''); setErrors({}); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const hasChanges = Object.keys(EMPTY_PROJECT_FORM).some(key => form[key as keyof NewProjectForm] !== EMPTY_PROJECT_FORM[key as keyof NewProjectForm]) || Boolean(lat || lng);
  usePreventRemove(busy || step > 0 || hasChanges, ({ data }) => {
    if (exitAllowed.current || committed.current && !saving.current) { navigation.dispatch(data.action); return; }
    if (saving.current) { setMessage('Estamos guardando el proyecto. Esperá la confirmación antes de salir.'); return; }
    if (step > 0) { go(step - 1); return; }
    if (exitPrompt.current) return;
    exitPrompt.current = true;
    const cancel = () => { exitPrompt.current = false; };
    const discard = () => { cancel(); navigation.dispatch(data.action); };
    if (Platform.OS === 'web') {
      if (window.confirm('El proyecto todavía no está creado. ¿Salir y descartar los datos ingresados?')) discard();
      else cancel();
    } else Alert.alert('Proyecto sin crear', 'Los datos ingresados todavía no se guardaron. ¿Querés salir?', [
      { text: 'Seguir completando', style: 'cancel', onPress: cancel },
      { text: 'Descartar y salir', style: 'destructive', onPress: discard },
    ], { onDismiss: cancel });
  });
  const next = () => {
    const fields: readonly string[] = currentStep.fields;
    const issues = validateProjectForm(form, scope).filter((error) => fields.includes(error.field));
    if (issues.length) { setErrors(Object.fromEntries(issues.map((error) => [error.field, error.message]))); return; }
    go(step + 1);
  };
  const locate = async () => {
    const request = ++locationRequest.current; setGpsBusy(true); setMessage('');
    const isCurrent = () => active.current && request === locationRequest.current;
    try {
      const point = await locateProject(isCurrent);
      if (!isCurrent()) return;
      setForm((previous) => ({ ...previous, siteLocation: point })); setManual(false);
    } catch (error) { if (isCurrent()) setMessage((error as Error).message); }
    finally { if (isCurrent()) setGpsBusy(false); }
  };
  const applyCoordinates = () => {
    try {
      if (!lat.trim() || !lng.trim()) throw new Error('Completá latitud y longitud.');
      const point = manualProjectPoint(lat, lng);
      locationRequest.current++; setGpsBusy(false); setForm((previous) => ({ ...previous, siteLocation: point })); setManual(false); setMessage('');
    } catch (error) { setMessage((error as Error).message); }
  };
  const create = async () => {
    if (saving.current) return;
    const issues = validateProjectForm(form, scope);
    if (issues.length) { setErrors(Object.fromEntries(issues.map((error) => [error.field, error.message]))); setMessage(issues[0].message); return; }
    saving.current = true; setBusy(true); setMessage('');
    try {
      const saved = committed.current || await projectRepository.create(scope, form);
      committed.current = saved;
      // Creation is local-first. A failed cloud request must not undo the saved project.
      let syncMessage = '';
      try { await withStartupDeadline(() => projectRepository.sync(scope), { timeout: 15000 }); } catch { syncMessage = 'Proyecto guardado en este teléfono. El respaldo en cuenta sigue pendiente; podés reintentarlo desde el proyecto.'; }
      if (!active.current) return;
      const row = await projectRepository.get(scope, saved.id).catch(() => saved);
      if (!active.current) return;
      exitAllowed.current = true;
      navigation.replace('ProjectDetail', { row: metadata(row), initialMessage: syncMessage });
    } catch (error) { if (active.current) setMessage((error as Error).message); }
    finally { saving.current = false; if (active.current) setBusy(false); }
  };
  const reviewDraft = reviewing && !trade && !validateProjectForm(form, scope).length ? createProjectDraft(form, scope, '00000000-0000-4000-8000-000000000001', '2026-01-01T00:00:00.000Z') : null;
  const filteredClients = clients.filter((client) => `${client.name} ${client.email} ${client.phone}`.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
  return <SafeAreaView style={ui.root} edges={['bottom']}>
    <ProjectHeader back={() => { if (!busy) step && !committed.current ? go(step - 1) : navigation.goBack(); }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <BrandScrollView ref={scroll} pointerEvents={busy || committed.current ? 'none' : 'auto'} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <ScreenTitle title="Nuevo proyecto" subtitle={`${countryCode} · ${countryCode === 'AR' ? 'ARS' : 'UYU'}`} />
        <View style={{ marginBottom: 16 }}>
          <Text style={ui.muted}>PASO {step + 1} DE {steps.length}</Text>
          <Text accessibilityRole="header" style={ui.heading}>{currentStep.title}</Text>
          <View style={[ui.row, { gap: 5 }]}>
            {steps.map((item, index) => <View key={item.id} style={{ flex: 1, height: 3, backgroundColor: index <= step ? TEAL : '#d5dfdf' }} />)}
          </View>
        </View>
        <Notice text={message} />
        {currentStep.id === 'project' ? <>
          <View style={{ gap: 8, marginBottom: 18 }}>
            <Text style={ui.label}>Tipo de proyecto</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Vivienda completa" accessibilityState={{ selected: !trade }}
              onPress={() => update('workType', COMPLETE_HOME)}
              style={({ pressed }) => [ui.action, { justifyContent: 'flex-start' }, !trade && { borderColor: TEAL }, pressed && ui.pressed]}>
              <Ionicons name="home-outline" color={TEAL} size={21} />
              <View style={{ flex: 1 }}><Text style={ui.actionText}>Vivienda completa</Text><Text style={ui.muted}>Terreno y plano libre</Text></View>
              {!trade ? <Ionicons name="checkmark-circle" color={TEAL} size={21} /> : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Elegir rubro del proyecto" accessibilityState={{ selected: !!trade, expanded: rubroPicker }}
              onPress={() => setRubroPicker(true)}
              style={({ pressed }) => [ui.action, { justifyContent: 'flex-start' }, trade && { borderColor: TEAL }, pressed && ui.pressed]}>
              <Ionicons name="construct-outline" color={TEAL} size={21} />
              <View style={{ flex: 1 }}><Text style={ui.actionText}>{trade?.label ?? 'Elegir rubro'}</Text><Text style={ui.muted}>{trade ? 'Cambiar rubro' : 'Catálogo de mano de obra'}</Text></View>
              <Ionicons name="chevron-forward" color={TEAL} size={18} />
            </Pressable>
            {errors.workType ? <Notice text={errors.workType} /> : null}
          </View>
          <Field label="Nombre del proyecto" placeholder={trade ? `Ej. ${trade.label} en obra Belén` : 'Ej. Vivienda Belén'} value={form.name} maxLength={100} onChangeText={(text) => update('name', text)} error={errors.name} />
          <Field label="Cliente (opcional)" value={form.clientName} maxLength={100} onChangeText={(text) => update('clientName', text)} error={errors.clientName} />
          <Action title={clientsBusy ? 'Consultando clientes' : 'Elegir de mis clientes'} icon="people-outline" disabled={clientsBusy} onPress={() => setPicker(true)} />
          <Notice text={clientError} />{clientError ? <Action title="Reintentar consulta de clientes" disabled={clientsBusy} onPress={() => setClientAttempt(value => value + 1)}/> : null}{form.clientReference ? <Text style={[ui.muted, { marginTop: 12 }]}>Vinculado al historial de clientes.</Text> : null}
        </> : null}
        {currentStep.id === 'site' ? <>
          <Text style={ui.label}>País de la obra</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="País de la obra" style={[ui.row, { flexWrap: 'wrap', marginBottom: 18 }]}>
            {(['AR', 'UY'] as const).map(code => {
              const name = code === 'AR' ? 'Argentina' : 'Uruguay';
              return <Pressable key={code} accessibilityRole="radio" accessibilityLabel={name}
                accessibilityState={{ checked: countryCode === code }}
                style={[ui.action, { flexGrow: 1 }, countryCode === code && { borderColor: TEAL }]}
                onPress={() => {
                  setCountryCode(code);
                  void AsyncStorage.setItem(countryPreference(owner), code).catch(() => {});
                }}><Text style={ui.actionText}>{name}</Text></Pressable>;
            })}
          </View>
          <Field label="Dirección de la obra (opcional)" placeholder="Calle, localidad y provincia" value={form.location} multiline maxLength={200} onChangeText={(text) => update('location', text)} error={errors.location} />
          <Action title="Usar ubicación actual" icon="locate-outline" busy={gpsBusy} onPress={() => void locate()} />
          {form.siteLocation ? <View style={ui.band}><Text style={ui.text}>{form.siteLocation.lat}, {form.siteLocation.lng}</Text><Text style={ui.muted}>{form.siteLocation.source === 'gps' ? form.siteLocation.accuracy === null ? 'GPS · precisión no informada' : `GPS · precisión aproximada ${Math.round(form.siteLocation.accuracy)} m` : 'Coordenadas manuales'}</Text><Action title="Quitar coordenadas" icon="close" onPress={() => { locationRequest.current++; setGpsBusy(false); setForm((previous) => ({ ...previous, siteLocation: null })); }} /></View> : null}
          <View style={{ marginTop: 12 }}><Action title={manual ? 'Cerrar coordenadas manuales' : 'Cargar coordenadas manuales'} icon="pin-outline" onPress={() => { locationRequest.current++; setGpsBusy(false); setManual(!manual); }} /></View>
          {manual ? <View style={ui.band}><Field label="Latitud" placeholder="-34.60" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" /><Field label="Longitud" placeholder="-58.38" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" /><Action title="Aplicar coordenadas" onPress={applyCoordinates} /></View> : null}
          <Text style={[ui.muted, { marginTop: 16 }]}>La posición no determina linderos ni reemplaza una mensura. Confirmá que corresponda a la obra.</Text>
        </> : null}
        {currentStep.id === 'lot' ? <>
          <Field label="Frente del terreno (m)" value={form.width} keyboardType="decimal-pad" onChangeText={(text) => update('width', text.replace(',', '.'))} error={errors.width} />
          <Field label="Fondo del terreno (m)" value={form.depth} keyboardType="decimal-pad" onChangeText={(text) => update('depth', text.replace(',', '.'))} error={errors.depth} />
          <Field label="Altura de dibujo (m)" value={form.height} keyboardType="decimal-pad" onChangeText={(text) => update('height', text.replace(',', '.'))} error={errors.height} />
          <Text style={ui.muted}>Terreno rectangular de referencia. Retiros, edificabilidad y normativa quedan pendientes de verificación.</Text>
        </> : null}
        {reviewing ? <>
          <Text style={ui.heading}>{form.name}</Text><Text style={ui.text}>{projectWorkTypeLabel(workType)}</Text><Text style={ui.text}>{form.clientName || 'Cliente sin definir'}</Text><Text style={ui.muted}>{form.location || 'Dirección sin definir'}</Text>
          {form.siteLocation ? <Text style={ui.muted}>{form.siteLocation.lat}, {form.siteLocation.lng}</Text> : null}
          {reviewDraft ? <><ProjectPlanPreview draft={reviewDraft} /><Text style={ui.text}>{form.width} × {form.depth} m · {Number(form.width) * Number(form.depth)} m²</Text><Text style={ui.muted}>Altura de dibujo: {form.height} m</Text></> : null}
          <View style={ui.band}><Text style={ui.muted}>Plano libre nuevo, sin muros ni costos asignados. El proyecto actual de la web no será reemplazado al crearlo.</Text></View>
          <Text style={ui.muted}>Anteproyecto. No constituye documentación aprobada para construir.</Text>
        </> : null}
      </BrandScrollView>
      <OfixBottomControls safeArea="parent" style={ui.footer}>
        {step ? <IconButton name="arrow-back" label="Paso anterior" disabled={busy || Boolean(committed.current)} onPress={() => go(step - 1)} /> : null}
        <View style={{ flex: 1 }}><Action title={committed.current ? 'Abrir proyecto guardado' : reviewing ? 'Crear proyecto' : 'Continuar'}
          icon={reviewing ? 'checkmark' : 'arrow-forward'} primary busy={busy} onPress={reviewing ? () => void create() : next} /></View>
      </OfixBottomControls>
    </KeyboardAvoidingView>
    {rubroPicker ? <ProjectRubroPicker owner={owner} selectedKey={trade?.key}
      onSelect={option => { update('workType', option); setRubroPicker(false); }}
      onClose={() => setRubroPicker(false)} /> : null}
    <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}><View style={ui.sheetBackdrop}><SafeAreaView edges={['bottom']} style={ui.sheet}><View style={[ui.row, { justifyContent: 'space-between' }]}><Text accessibilityRole="header" style={ui.heading}>Mis clientes</Text><IconButton name="close" label="Cerrar clientes" onPress={() => setPicker(false)} /></View><Field label="Buscar cliente" value={search} onChangeText={setSearch} /><ScrollView keyboardShouldPersistTaps="handled">{clientsBusy ? <ActivityIndicator color={TEAL} /> : !filteredClients.length ? <Text style={ui.muted}>No hay clientes disponibles para esta búsqueda.</Text> : filteredClients.map((client) => <Pressable accessibilityRole="button" key={client.id} onPress={() => { setForm((previous) => ({ ...previous, clientName: client.name, clientReference: { contactId: client.id, owner } })); setPicker(false); }} style={ui.band}><Text style={ui.text}>{client.name}</Text><Text style={ui.muted}>{client.email || client.phone}</Text></Pressable>)}</ScrollView></SafeAreaView></View></Modal>
  </SafeAreaView>;
}
