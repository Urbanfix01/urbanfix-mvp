import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSavedAccount } from '../offline/SavedAccountContext';
import { isConnectionFailure, ownedReadCache } from '../offline/ownedReadCache';
import type { ReadResult } from '../offline/readOwnedResource';
import { assertProjectListOwner, changeProjectListState, loadProjectListState } from './projectServices';
import { entryKey, validProjectListState, type ProjectListAction, type ProjectListEntry } from './projectListState';

const resource = 'project-list-state';
const empty: ProjectListEntry[] = [];

async function readProjectListState(owner: string, cachedOnly: boolean, signal: AbortSignal): Promise<ReadResult<ProjectListEntry[]>> {
  const assertCurrent = async () => {
    await assertProjectListOwner(owner);
    if (signal.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
  };
  await assertCurrent();
  if (!cachedOnly) {
    try {
      const data = await loadProjectListState(owner);
      await assertCurrent();
      const snapshot = { owner, resource, data, savedAt: Date.now() };
      await ownedReadCache.write(snapshot).catch(() => undefined);
      return { ...snapshot, saved: false };
    } catch (failure) {
      if (signal.aborted || !isConnectionFailure(failure)) throw failure;
    }
  }
  const snapshot = await ownedReadCache.read(owner, resource, (value): value is ProjectListEntry[] => validProjectListState(value, owner));
  await assertCurrent();
  if (!snapshot) throw Error('No se pudo consultar el estado de los proyectos.');
  return { ...snapshot, saved: true };
}

export function useProjectListState(owner: string) {
  const cachedOnly = useSavedAccount();
  const client = useQueryClient();
  const queryKey = [resource, owner, cachedOnly] as const;
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => readProjectListState(owner, cachedOnly, signal),
    retry: false,
  });
  useFocusEffect(useCallback(() => { void refetch({ cancelRefetch: false }); }, [refetch]));
  const canManage = Boolean(data && !data.saved && !cachedOnly && !error);
  const errorCode = (error as { code?: string } | null)?.code;
  const actionNotice = canManage ? ''
    : isPending ? 'Consultando el estado de los proyectos…'
    : errorCode === 'PGRST205' || errorCode === '42P01' ? 'Archivo y Papelera todavía no están disponibles en esta vista.'
    : 'Actualizá los proyectos con conexión para guardar cambios.';

  return {
    entries: data?.data ?? empty,
    loading: isPending,
    refreshing: isFetching,
    canManage,
    actionNotice,
    hasSnapshot: Boolean(data),
    refresh: refetch,
    async change(action: ProjectListAction, selected: ProjectListEntry[]) {
      if (!canManage || !data) throw Error('Conectate y actualizá la lista para cambiar el estado de tus proyectos.');
      await client.cancelQueries({ queryKey, exact: true });
      try {
        const confirmed = await changeProjectListState(owner, action, selected);
        const merged = new Map(data.data.map(row => [entryKey(row), row]));
        for (const row of confirmed) merged.set(entryKey(row), row);
        const snapshot: ReadResult<ProjectListEntry[]> = { owner, resource, saved: false, savedAt: Date.now(), data: [...merged.values()] };
        client.setQueryData(queryKey, snapshot);
        await ownedReadCache.write(snapshot).catch(() => undefined);
      } finally {
        void refetch({ cancelRefetch: false });
      }
    },
  };
}
