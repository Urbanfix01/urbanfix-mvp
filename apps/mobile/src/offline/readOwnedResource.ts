import { isConnectionFailure, ownedReadCache, type SavedRead } from './ownedReadCache';

export type ReadResult<T> = SavedRead<T> & { saved: boolean };
export async function readOwnedResource<T>({ owner, resource, load, valid, assertCurrent, cachedOnly, signal }: {
  owner: string; resource: string; load: () => Promise<T>; valid: (data: unknown) => data is T;
  assertCurrent: () => Promise<void>; cachedOnly?: boolean; signal?: AbortSignal;
}): Promise<ReadResult<T>> {
  const current = async () => {
    if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
    await assertCurrent();
    if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
  };
  await current();
  if (!cachedOnly) {
    try {
      const data = await load();
      await current();
      if (!valid(data)) throw new Error('La respuesta no contiene los datos esperados.');
      const snapshot = { owner, resource, savedAt: Date.now(), data };
      await ownedReadCache.write(snapshot).catch(() => undefined);
      await current();
      return { ...snapshot, saved: false };
    } catch (failure) {
      await current();
      if (!isConnectionFailure(failure)) {
        await ownedReadCache.clear(owner).catch(() => undefined);
        throw failure;
      }
    }
  }
  const snapshot = await ownedReadCache.read(owner, resource, valid);
  await current();
  if (!snapshot) throw new Error('No hay una copia guardada disponible. Conectate para cargar estos datos.');
  return { ...snapshot, saved: true };
}
