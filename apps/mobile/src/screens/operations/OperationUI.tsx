import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, View } from 'react-native';
import { confirmAction } from '../../navigation/confirmAction';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { readOwnedResource } from '../../offline/readOwnedResource';
import { assertQuoteOwner } from '../../offline/quoteReads';
import type { OperationRow } from '../../services/professionalOperations';
import { BrandScreenScrollProvider, BrandScrollView } from '../../navigation/BrandScreenScroll';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

export function useOperationResource(owner: string, key: string, loader: () => Promise<OperationRow>) {
  const cachedOnly = useSavedAccount(), current = useRef(loader); current.current = loader;
  const [attempt, setAttempt] = useState(0), [state, setState] = useState<{ key: string; data: OperationRow | null; error: string; loading: boolean; saved: boolean }>({ key: '', data: null, error: '', loading: true, saved: false });
  const scope = `${owner}:${key}:${cachedOnly}`;
  useEffect(() => {
    let active = true; setState({ key: scope, data: null, error: '', loading: true, saved: false });
    const capturedLoader = current.current;
    void readOwnedResource<OperationRow>({ owner, resource: `operations:${key}`, cachedOnly, load: capturedLoader, assertCurrent: () => assertQuoteOwner(owner), valid: (value: any): value is OperationRow => Boolean(value && value.owner === owner) })
      .then(value => { if (active) setState({ key: scope, data: value.data, saved: value.saved, error: '', loading: false }); })
      .catch(() => { if (active) setState({ key: scope, data: null, saved: false, loading: false, error: 'No pudimos consultar estos datos. Conectate y volvé a intentar; no se confirmó una lista vacía.' }); });
    return () => { active = false; };
  }, [scope, attempt]);
  return { ...(state.key === scope ? state : { data: null, error: '', loading: true, saved: false }), refresh: () => setAttempt(value => value + 1) };
}
export function useOperationAction(scope: string, saved = false) {
  const current = useRef(scope); current.current = scope; const alive = useRef(true), pending = useRef(false), failed = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [blocked, setBlocked] = useState(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async (work: () => Promise<void>, mutation = true) => {
    if (!alive.current || current.current !== scope || pending.current || mutation && failed.current) return;
    if (saved && mutation) { setError('Estás consultando una copia guardada. Conectate y actualizá antes de modificar.'); return; }
    pending.current = true; setBusy(true); setError('');
    try { await work(); } catch (failure) { if (alive.current && current.current === scope) { setError(failure instanceof Error ? failure.message : 'No se confirmó la operación.'); if (mutation) { failed.current = true; setBlocked(true); } } }
    finally { pending.current = false; if (alive.current && current.current === scope) setBusy(false); }
  };
  return { busy, error, blocked, setError, run, isCurrent: () => alive.current && current.current === scope, reset: () => { failed.current = false; setError(''); setBlocked(false); } };
}
export function OperationState({ resource }: { resource: { loading: boolean; error: string; saved: boolean } }) {
  return <><Notice text={resource.error}/>{resource.saved && <Notice text="Copia guardada en este teléfono. Actualizá con conexión antes de modificar."/>}{resource.loading && <ActivityIndicator/>}</>;
}
export function OperationPager({ page, total, change, disabled = false }: { page: number; total: number; change: (page: number) => void; disabled?: boolean }) {
  return <View style={ui.band}><Text style={ui.muted}>Página {page} · {total} registros</Text><View style={ui.row}><Action title="Anterior" disabled={disabled || page <= 1} onPress={() => change(page - 1)}/><Action title="Siguiente" disabled={disabled || page * 20 >= total} onPress={() => change(page + 1)}/></View></View>;
}
export function OperationSheet({ title, close, locked = false, action, children }: {
  title: string; close: () => void; locked?: boolean; action?: React.ReactNode; children: React.ReactNode;
}) {
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (!locked) close(); }}>
    <BrandScreenScrollProvider>
      <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.root}>
        <ProjectHeader back={locked ? undefined : close} action={action}/>
        <BrandScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
          <ScreenTitle title={title} />
          {children}
          <Action title="Cerrar" onPress={close} disabled={locked}/>
        </BrandScrollView>
      </SafeAreaView>
    </BrandScreenScrollProvider>
  </Modal>;
}
export const confirmOperation = confirmAction;
