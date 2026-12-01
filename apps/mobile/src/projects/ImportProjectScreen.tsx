import React, { useEffect, useRef, useState } from 'react';
import { BrandScrollView } from '../navigation/BrandScreenScroll';
import { Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import { useProjectOwner } from './ProjectSession';
import { projectRepository } from './projectServices';
import { decodeProjectCopy, metadata, PROJECT_COPY_MAX_BYTES, PROJECT_TOOLS, type Country, type ProjectRecord } from './projectWorkspace';
import { withStartupDeadline } from '../navigation/accountBoot';
import { Action, Notice, ProjectHeader, ui } from './ProjectUI';
import { ScreenTitle } from '../components/molecules/ScreenTitle';

type Candidate = { raw: string; name: string; record: ProjectRecord };
export default function ImportProjectScreen({ navigation, route }: any) {
  const owner = useProjectOwner();
  return <ImportProject key={owner} owner={owner} navigation={navigation} route={route}/>;
}
function ImportProject({ owner, navigation, route }: any) {
  const [countryCode] = useState<Country | undefined>(() => {
    const country = route.params?.countryCode;
    return country === 'UY' || country === 'AR' ? country : undefined;
  });
  const scope = { owner, countryCode }, active = useRef(true), pending = useRef(false), committed = useRef<ProjectRecord | null>(null);
  const [candidate, setCandidate] = useState<Candidate | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const choose = async () => {
    if (pending.current || committed.current) return;
    pending.current = true; setBusy(true); setMessage('');
    let cacheCopy: string | null = null;
    try {
      if (countryCode) await projectRepository.assertCurrent({ owner, countryCode });
      if (!active.current) return;
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', 'application/octet-stream'], copyToCacheDirectory: true, multiple: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset || typeof asset.uri !== 'string' || typeof asset.name !== 'string') throw Error('No se pudo leer el archivo seleccionado.');
      if (Platform.OS !== 'web' && FileSystem.cacheDirectory && asset.uri.startsWith(FileSystem.cacheDirectory)) cacheCopy = asset.uri;
      if (!active.current) return;
      if (typeof asset.size === 'number' && asset.size > PROJECT_COPY_MAX_BYTES) throw Error('La copia supera los 6 MB permitidos. El archivo original se conserva.');
      let raw: string;
      if (Platform.OS === 'web' && asset.file) raw = await withStartupDeadline(() => asset.file!.text());
      else {
        if (!cacheCopy) throw Error('No se pudo preparar una copia temporal privada del archivo.');
        const info = await withStartupDeadline(() => FileSystem.getInfoAsync(cacheCopy!));
        if (!info.exists || info.isDirectory || info.size > PROJECT_COPY_MAX_BYTES) throw Error('La copia no está disponible o supera los 6 MB permitidos.');
        raw = await withStartupDeadline(() => FileSystem.readAsStringAsync(cacheCopy!, { encoding: FileSystem.EncodingType.UTF8 }));
      }
      const record = await decodeProjectCopy(scope, raw, value => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value));
      await projectRepository.assertCurrent({ owner, countryCode: record.countryCode });
      if (active.current) setCandidate({ raw, record, name: asset.name.slice(0, 180) });
    } catch (error) { if (active.current) setMessage(error instanceof Error ? error.message : 'No se pudo leer esta copia.'); }
    finally {
      if (cacheCopy) await withStartupDeadline(() => FileSystem.deleteAsync(cacheCopy!, { idempotent: true }), { timeout: 3000 }).catch(() => {});
      pending.current = false; if (active.current) setBusy(false);
    }
  };
  const save = async () => {
    if (pending.current || !candidate) return;
    pending.current = true; setBusy(true); setMessage('');
    try {
      const target = { owner, countryCode: candidate.record.countryCode };
      const saved = committed.current || await projectRepository.importCopy(target, candidate.raw);
      committed.current = saved;
      let initialMessage = 'La copia se importó como una nueva versión. Las versiones anteriores se conservan.';
      try { await withStartupDeadline(() => projectRepository.sync(target), { timeout: 15000 }); }
      catch { initialMessage += ' Guardada en este teléfono; respaldo pendiente.'; }
      if (active.current) navigation.replace('ProjectDetail', { row: metadata(saved), initialMessage });
    } catch (error) { if (active.current) setMessage(error instanceof Error ? error.message : 'No se pudo importar esta copia.'); }
    finally { pending.current = false; if (active.current) setBusy(false); }
  };
  return <SafeAreaView edges={['bottom']} style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()}/>
    <BrandScrollView contentContainerStyle={ui.content}>
      <ScreenTitle title="Importar copia de proyecto" subtitle={countryCode ? `${countryCode} · ${countryCode === 'AR' ? 'ARS' : 'UYU'}` : undefined} />
      <Text style={ui.text}>Elegí una copia JSON de un proyecto de tu cuenta.</Text>
      <Text style={ui.muted}>Primero revisás el contenido. Importar agrega una nueva versión; los proyectos y versiones anteriores se conservan.</Text>
      <Notice text={message}/>
      <View style={ui.band}><Action title="Elegir archivo JSON" icon="document-outline" busy={busy} disabled={Boolean(committed.current)} onPress={() => void choose()}/></View>
      {candidate ? <View style={ui.band}>
        <Text accessibilityRole="header" style={ui.heading}>Revisar copia seleccionada</Text>
        <Text style={ui.text}>{candidate.record.name}</Text><Text style={ui.muted}>{candidate.name}</Text>
        <Text style={ui.muted}>{PROJECT_TOOLS[candidate.record.tool]} · {candidate.record.countryCode} · {new Date(candidate.record.capturedAt).toLocaleString('es-AR')}</Text>
        <Text style={ui.muted}>Puede incluir datos privados del cliente y la ubicación de la obra. Solo se guarda cuando confirmás la importación.</Text>
        <View style={{ marginTop: 16 }}><Action title={committed.current ? 'Abrir proyecto importado' : 'Importar como nueva versión'} primary busy={busy} onPress={() => void save()}/></View>
      </View> : null}
    </BrandScrollView>
  </SafeAreaView>;
}
