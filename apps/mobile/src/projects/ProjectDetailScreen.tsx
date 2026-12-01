import React, { useEffect, useRef, useState } from 'react';
import { BrandScrollView } from '../navigation/BrandScreenScroll';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Crypto from 'expo-crypto';
import { useProjectOwner } from './ProjectSession';
import { projectRepository } from './projectServices';
import { encodeProjectCopy, metadata, PROJECT_TOOLS, ProjectMeta, ProjectRecord, validateMeta } from './projectWorkspace';
import { withStartupDeadline } from '../navigation/accountBoot';
import { Action, IconButton, Notice, ProjectHeader, TEAL, ui } from './ProjectUI';
import ProjectPlanPreview from './ProjectPlanPreview';
import { ScreenTitle } from '../components/molecules/ScreenTitle';
import { projectWorkTypeLabel, readProjectWorkType } from './projectWorkType';
import ProjectTradeWorkspace from './ProjectTradeWorkspace';
import { projectQuoteContext } from './projectQuote';
import ProjectLinkedQuotes from './ProjectLinkedQuotes';

export default function ProjectDetailScreen({ navigation, route }: any) {
  const owner = useProjectOwner();
  try { validateMeta(route.params?.row, { owner, countryCode: route.params?.row?.countryCode }); }
  catch { return <SafeAreaView style={ui.root}><ProjectHeader back={() => navigation.goBack()}/><ScreenTitle title="Proyecto no disponible" inset /><Notice text="El proyecto no corresponde a esta cuenta y país. Volvé al listado para elegirlo."/></SafeAreaView>; }
  const row = route.params.row as ProjectMeta;
  return <ProjectDetail key={`${owner}:${row.countryCode}:${row.tool}:${row.projectKey}`} owner={owner} navigation={navigation} route={route}/>;
}
function ProjectDetail({ owner, navigation, route }: { owner: string; navigation: any; route: any }) {
  const [selected, setSelected] = useState<ProjectMeta>(route.params.row), [record, setRecord] = useState<ProjectRecord | null>(null);
  const [loading, setLoading] = useState(true), [message, setMessage] = useState(route.params.initialMessage || ''), [busy, setBusy] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false), [versions, setVersions] = useState<ProjectMeta[]>([]), [versionsBusy, setVersionsBusy] = useState(false);
  const [versionMessage, setVersionMessage] = useState(''), [page, setPage] = useState(0), [more, setMore] = useState(false);
  const generation = useRef(0), versionsGeneration = useRef(0), mounted = useRef(true), mutation = useRef(false), prompting = useRef(false), scope = { owner, countryCode: selected.countryCode };
  const selectedId = useRef(selected.id); selectedId.current = selected.id;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; versionsGeneration.current++; }; }, []);
  const load = async () => {
    const request = ++generation.current; setLoading(true); setRecord(null);
    try { validateMeta(selected, scope); const saved = await withStartupDeadline(() => projectRepository.get(scope, selected.id)); if (mounted.current && generation.current === request && selectedId.current === selected.id) setRecord(saved); }
    catch (error) { if (mounted.current && generation.current === request) setMessage((error as Error).message); }
    finally { if (mounted.current && generation.current === request) setLoading(false); }
  };
  useEffect(() => { void load(); }, [selected.id, owner]);
  useEffect(() => { if (route.params.row.id !== selected.id) setSelected(route.params.row); }, [route.params.row.id]);
  const loadVersions = async (nextPage = 0) => {
    const request = ++versionsGeneration.current, id = selected.id;
    const current = () => mounted.current && versionsGeneration.current === request && selectedId.current === id;
    setVersionsBusy(true); setVersionMessage('');
    try {
      const result = await withStartupDeadline(() => projectRepository.versions(scope, selected, nextPage));
      if (!current()) return;
      const all = nextPage ? [...versions, ...result.remote, ...result.local] : [...result.remote, ...result.local];
      const byId = new Map<string, ProjectMeta>();
      for (const row of all) byId.set(row.id, { ...row, synced: row.synced || Boolean(byId.get(row.id)?.synced) });
      setVersions([...byId.values()].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)));
      setPage(nextPage); setMore(result.hasMore);
    } catch (error) {
      if (!current()) return;
      if (nextPage) { setVersionMessage((error as Error).message); return; }
      const local = await withStartupDeadline(() => projectRepository.local(scope)).catch(() => []);
      if (current()) { setVersions(local.filter((row) => row.tool === selected.tool && row.projectKey === selected.projectKey)); setVersionMessage((error as Error).message); setMore(false); }
    } finally { if (current()) setVersionsBusy(false); }
  };
  const openVersions = () => { if (!mutation.current) { setVersionsOpen(true); void loadVersions(); } };
  useEffect(() => { if (route.params.showVersions) openVersions(); }, []);
  const exportCopy = async () => {
    if (!record || mutation.current) return;
    mutation.current = true;
    setBusy(true); setMessage(''); let uri: string | null = null;
    const current = () => mounted.current && selectedId.current === record.id;
    try {
      await projectRepository.assertCurrent(scope); if (!current()) return;
      const json = await encodeProjectCopy(record, value => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value)), name = `urbanfix-proyecto-${record.id}-${Crypto.randomUUID()}.json`;
      if (!current()) return;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' })), anchor = document.createElement('a');
        anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        if (!await Sharing.isAvailableAsync() || !FileSystem.cacheDirectory) throw new Error('No se puede compartir archivos en este dispositivo. El proyecto sigue guardado.');
        await projectRepository.assertCurrent(scope); if (!current()) return;
        uri = `${FileSystem.cacheDirectory}${name}`;
        await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
        await projectRepository.assertCurrent(scope); if (!current()) return;
        await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Copia privada del proyecto' });
      }
    } catch (error) { if (mounted.current) setMessage((error as Error).message); }
    finally { if (uri) await withStartupDeadline(() => FileSystem.deleteAsync(uri!, { idempotent: true }), { timeout: 3000 }).catch(() => {}); mutation.current = false; if (mounted.current) setBusy(false); }
  };
  const restoreCopy = async () => {
    if (!record || mutation.current) return;
    mutation.current = true; setBusy(true); setMessage('');
    try {
      const restored = await projectRepository.restore(scope, metadata(record));
      let result = 'Se creó una nueva versión restaurada. Las versiones anteriores se conservan.';
      try { await withStartupDeadline(() => projectRepository.sync(scope), { timeout: 15000 }); }
      catch { result += ' Guardada en este teléfono; respaldo pendiente.'; }
      if (mounted.current) { versionsGeneration.current++; setVersionsOpen(false); setSelected(metadata(restored)); setMessage(result); }
    } catch (error) { if (mounted.current) setMessage((error as Error).message); }
    finally { mutation.current = false; if (mounted.current) setBusy(false); }
  };
  const confirm = (kind: 'restore' | 'export') => {
    if (mutation.current || prompting.current || !record || record.id !== selected.id) return;
    prompting.current = true;
    const text = kind === 'restore' ? 'Se creará una nueva versión con estos datos. El trabajo anterior se conserva en el historial.' : 'El archivo incluye los datos privados del cliente y la ubicación que cargaste. Compartilo solo con personas autorizadas.';
    const cancel = () => { prompting.current = false; };
    const proceed = () => { cancel(); if (mounted.current && selectedId.current === record.id) void (kind === 'restore' ? restoreCopy() : exportCopy()); };
    if (Platform.OS === 'web') { if (window.confirm(text)) proceed(); else cancel(); }
    else Alert.alert(kind === 'restore' ? 'Restaurar esta versión' : 'Exportar copia privada', text, [{ text: 'Cancelar', style: 'cancel', onPress: cancel }, { text: kind === 'restore' ? 'Restaurar como nueva versión' : 'Exportar', onPress: proceed }], { onDismiss: cancel });
  };
  const visibleRecord = record?.id === selected.id ? record : null;
  const draft = visibleRecord?.document.draft, info = draft?.projectInfo;
  const workType = readProjectWorkType(info?.workType);
  const showTerrain = workType?.kind !== 'trade';
  const openPlan = draft?.kind === 'house-drawing' && selected.tool === 'plano'
    ? () => navigation.navigate('DesignWorkspace', { row: selected }) : undefined;
  const subtitle = showTerrain ? `${PROJECT_TOOLS[selected.tool]} · ${selected.countryCode}`
    : [info?.clientName, info?.location].filter(value => typeof value === 'string' && value.trim()).join(' · ');
  const linkedQuotes = <ProjectLinkedQuotes project={selected} onOpen={jobId => navigation.navigate('JobDetail', { jobId })} />;
  return <SafeAreaView style={ui.root} edges={['bottom']}>
    <ProjectHeader back={() => navigation.goBack()} action={<IconButton header name="time-outline" label="Ver versiones" onPress={openVersions} />} />
    <BrandScrollView contentContainerStyle={ui.content}>
      <ScreenTitle title={selected.name} subtitle={subtitle} />
      <Notice text={message} />
      {loading ? <ActivityIndicator color={TEAL} style={{ margin: 30 }} /> : !visibleRecord ? <Action title="Reintentar carga" icon="refresh" onPress={() => void load()} /> : <>
        {workType?.kind === 'trade' ? <ProjectTradeWorkspace key={workType.key} scope={scope} trade={workType} onPlan={openPlan}
          onQuote={entry => navigation.navigate('JobConfig', { projectQuote: projectQuoteContext(visibleRecord, workType, entry) })}
          onCalculate={mode => navigation.navigate('DesignWorkspace', {
            mode, projectName: visibleRecord.name,
            projectQuote: mode === 'collector' ? projectQuoteContext(visibleRecord, workType) : undefined,
          })}
          onPreview={(workId, workName) => navigation.navigate('DesignWorkspace', { mode: 'work', workId, workName })}>
          {linkedQuotes}
        </ProjectTradeWorkspace> : linkedQuotes}
        <View style={ui.band}><Text style={[ui.heading, { color: visibleRecord.synced ? TEAL : '#8b4f16' }]}>{visibleRecord.synced ? 'Respaldado en tu cuenta' : 'Guardado en este dispositivo'}</Text><Text style={ui.muted}>{new Date(visibleRecord.capturedAt).toLocaleString('es-AR')} · {visibleRecord.label}</Text>{!visibleRecord.synced ? <Text style={ui.muted}>Respaldo pendiente. La copia local no se borra al reintentar.</Text> : null}</View>
        {draft && showTerrain ? <ProjectPlanPreview draft={draft} /> : null}
        <View style={ui.band}><Text style={ui.heading}>Datos del proyecto</Text>
          {workType?.kind === 'dwelling' ? <><Text style={ui.label}>Tipo de proyecto</Text><Text style={[ui.text, { marginBottom: 10 }]}>{projectWorkTypeLabel(workType)}</Text></> : null}
          <Text style={ui.text}>{typeof info?.clientName === 'string' && info.clientName || 'Cliente sin definir'}</Text><Text style={ui.muted}>{typeof info?.location === 'string' && info.location || 'Dirección sin definir'}</Text>{info?.siteLocation && typeof info.siteLocation.lat === 'number' && typeof info.siteLocation.lng === 'number' ? <Text style={ui.muted}>{info.siteLocation.lat}, {info.siteLocation.lng}</Text> : null}</View>
        {draft?.kind === 'house-drawing' ? <View style={ui.band}><Text style={ui.heading}>Plano libre</Text>{showTerrain ? <Text style={ui.text}>Terreno: {String(draft.settings?.lotWidth ?? '—')} × {String(draft.settings?.lotDepth ?? '—')} m</Text> : null}<Text style={ui.muted}>{Array.isArray(draft.walls) ? draft.walls.length : 0} muros · {Array.isArray(draft.elements) ? draft.elements.length : 0} elementos constructivos</Text></View> : null}
        {showTerrain && (openPlan ? <View style={ui.band}><Action title="Diseñar y cotizar" icon="construct-outline" primary disabled={busy} onPress={openPlan} /></View> : <View style={ui.band}><Text style={ui.muted}>Este tipo de proyecto se conserva en el historial. Su edición integrada todavía no está disponible.</Text></View>)}
        <View style={ui.band}><Action title="Restaurar esta versión" icon="refresh-outline" disabled={busy} onPress={() => confirm('restore')}/><Text style={ui.muted}>La restauración agrega una copia al historial y conserva el trabajo anterior.</Text></View>
        <View style={ui.band}><Action title="Exportar copia editable" icon="download-outline" disabled={busy} onPress={() => confirm('export')} /><Text style={[ui.muted, { marginTop: 10 }]}>Archivo privado JSON. Incluye datos del cliente y ubicación si fueron cargados; no es la entrega PDF para el cliente.</Text></View>
        <Text style={[ui.muted, { marginTop: 16 }]}>Anteproyecto. Las versiones respaldadas están disponibles en esta cuenta tanto en la app como en la web. Requiere revisión profesional antes de construir.</Text>
      </>}
    </BrandScrollView>
    <Modal visible={versionsOpen} transparent animationType="slide" onRequestClose={() => setVersionsOpen(false)}><View style={ui.sheetBackdrop}><SafeAreaView edges={['bottom']} style={ui.sheet}><View style={[ui.row, { justifyContent: 'space-between' }]}><Text accessibilityRole="header" style={ui.heading}>Versiones del proyecto</Text><IconButton name="close" label="Cerrar versiones" onPress={() => setVersionsOpen(false)} /></View><Notice text={versionMessage} /><ScrollView>{versions.map((row) => <Pressable accessibilityRole="button" key={row.id} accessibilityLabel={`Ver versión ${row.label}, ${new Date(row.capturedAt).toLocaleString('es-AR')}`} onPress={() => { setSelected(row); setMessage(''); setVersionsOpen(false); }} style={ui.band}><Text style={ui.text}>{row.label}</Text><Text style={ui.muted}>{new Date(row.capturedAt).toLocaleString('es-AR')} · {row.synced ? 'Cuenta' : 'Dispositivo'}</Text></Pressable>)}{versionsBusy ? <ActivityIndicator color={TEAL} /> : !versions.length ? <Text style={ui.muted}>No hay versiones disponibles.</Text> : null}{more ? <Action title="Cargar versiones anteriores" disabled={versionsBusy} onPress={() => void loadVersions(page + 1)} /> : null}{versionMessage ? <Action title="Reintentar historial" onPress={() => void loadVersions()} /> : null}</ScrollView></SafeAreaView></View></Modal>
  </SafeAreaView>;
}
