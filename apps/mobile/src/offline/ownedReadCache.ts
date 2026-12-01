import AsyncStorage from '@react-native-async-storage/async-storage';

type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem' | 'getAllKeys'>;
export type SavedRead<T> = { owner: string; resource: string; savedAt: number; data: T };
const PREFIX = 'urbanfix:owned-read:v1:';
export const READ_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// This cache contains display data, never credentials or permission decisions.
export function createOwnedReadCache(storage: Storage, now = Date.now) {
  const queues = new Map<string, Promise<unknown>>();
  const generations = new Map<string, number>();
  const prefix = (owner: string) => `${PREFIX}${encodeURIComponent(owner)}:`;
  const key = (owner: string, resource: string) => `${prefix(owner)}${encodeURIComponent(resource)}`;
  const serial = <T>(owner: string, operation: () => Promise<T>) => {
    const pending = (queues.get(owner) || Promise.resolve()).catch(() => undefined).then(operation);
    queues.set(owner, pending);
    void pending.finally(() => { if (queues.get(owner) === pending) queues.delete(owner); }).catch(() => undefined);
    return pending;
  };
  return {
    async read<T>(owner: string, resource: string, valid: (data: unknown) => data is T): Promise<SavedRead<T> | null> {
      if (!owner) return null;
      const generation = generations.get(owner);
      try {
        await queues.get(owner);
        const raw = await storage.getItem(key(owner, resource));
        if (!raw || generations.get(owner) !== generation) return null;
        const value = JSON.parse(raw);
        if (value.version !== 1 || value.owner !== owner || value.resource !== resource || !Number.isFinite(value.savedAt)
          || value.savedAt > now() || now() - value.savedAt > READ_CACHE_MAX_AGE || !valid(value.data)) return null;
        return value as SavedRead<T>;
      } catch { return null; }
    },
    write<T>(snapshot: SavedRead<T>) {
      const generation = generations.get(snapshot.owner);
      return serial(snapshot.owner, async () => {
        if (generations.get(snapshot.owner) !== generation) return;
        const cacheKey = key(snapshot.owner, snapshot.resource);
        const raw = await storage.getItem(cacheKey);
        let previous: any;
        try { previous = raw ? JSON.parse(raw) : null; } catch { /* Replace a damaged snapshot. */ }
        if (previous?.savedAt > snapshot.savedAt) return;
        await storage.setItem(cacheKey, JSON.stringify({ ...snapshot, version: 1 }));
      });
    },
    clear(owner: string) {
      generations.set(owner, (generations.get(owner) || 0) + 1);
      return serial(owner, async () => {
        const keys = await storage.getAllKeys();
        await Promise.all(keys.filter(value => value.startsWith(prefix(owner))).map(value => storage.removeItem(value)));
      });
    },
  };
}

export const ownedReadCache = createOwnedReadCache(AsyncStorage);

export function isConnectionFailure(error: unknown): boolean {
  const failure = error as { status?: number; code?: string; message?: string; details?: string; name?: string } | null;
  if (!failure || failure.status && failure.status >= 400 || failure.code && failure.code !== 'STARTUP_TIMEOUT') return false;
  return failure.code === 'STARTUP_TIMEOUT'
    || /network request failed|failed to fetch|fetch failed|networkerror|network connection|internet connection|load failed/i.test(`${failure.message || ''} ${failure.details || ''}`);
}

export function sessionAllowsSavedRead(session: { user: { id: string }; expires_at?: number } | null, owner: string, now = Date.now()): boolean {
  return Boolean(owner && session?.user.id === owner && Number.isFinite(session.expires_at) && session.expires_at! * 1000 > now);
}
