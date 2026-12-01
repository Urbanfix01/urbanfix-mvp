import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { mergeProjects, ProjectMeta, ProjectScope } from './projectWorkspace';
import { projectRepository } from './projectServices';
import { useSavedAccount } from '../offline/SavedAccountContext';

export function useProjects(scope: ProjectScope) {
  const key = `${scope.owner}:${scope.countryCode}`, latest = useRef(key), dataScope = useRef(key);
  latest.current = key;
  const [loadedScope, setLoadedScope] = useState(key);
  const [rows, setRows] = useState<ProjectMeta[]>([]), [loading, setLoading] = useState(true), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const savedAccount = useSavedAccount();
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current, active = () => generation.current === request && latest.current === key;
    if (dataScope.current !== key) { dataScope.current = key; setRows([]); setLoading(true); }
    setLoadedScope(key);
    setRefreshing(true); setMessage(''); setError('');
    let local: ProjectMeta[] = [], localError = '';
    try { local = await projectRepository.local(scope); if (active()) setRows(mergeProjects(local, [])); }
    catch { localError = 'No se pudo leer todo el historial local; se conserva sin modificar.'; }
    if (active()) setLoading(false);
    if (savedAccount) {
      if (active()) {
        setMessage('Solo se muestran los proyectos guardados en este teléfono. La copia en la nube se comprobará al reconectar.');
        setError(localError); setRefreshing(false);
      }
      return;
    }
    try {
      try { await projectRepository.sync(scope); } catch (failure) { if (active()) setMessage((failure as Error).message); }
      const remote = await projectRepository.remote(scope);
      try { local = await projectRepository.local(scope); } catch { /* The account remains readable without local storage. */ }
      if (active()) { setRows(mergeProjects(local, remote)); setError(localError); }
    } catch (failure) { if (active()) setError([localError, (failure as Error).message].filter(Boolean).join(' ')); }
    finally { if (active()) { setLoading(false); setRefreshing(false); } }
  }, [scope.owner, scope.countryCode, savedAccount]);
  useFocusEffect(useCallback(() => { void refresh(); return () => { generation.current++; }; }, [refresh]));
  return loadedScope === key ? { rows, loading, refreshing, message, error, refresh } : { rows: [], loading: true, refreshing: true, message: '', error: '', refresh };
}
