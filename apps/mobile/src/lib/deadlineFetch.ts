const abortFailure = () => Object.assign(new Error('La consulta se interrumpió.'), { name: 'AbortError' });

// Abort the actual request as well as bounding the caller's wait. JSON auth
// responses must finish reading before the deadline can be released.
export function createDeadlineFetch(fetcher: typeof fetch, timeoutMs = 20_000, lifetime?: AbortSignal): typeof fetch {
  return (input, init) => new Promise<Response>((resolve, reject) => {
    const controller = new AbortController();
    const original = init?.signal || (typeof Request !== 'undefined' && input instanceof Request ? input.signal : null);
    let settled = false;
    const finish = (response?: Response, error?: unknown) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      original?.removeEventListener('abort', cancel); lifetime?.removeEventListener('abort', cancel);
      if (response) resolve(response); else reject(error);
    };
    const cancel = () => { finish(undefined, abortFailure()); controller.abort(); };
    const timer = setTimeout(() => {
      finish(undefined, Object.assign(new Error('La conexión tardó demasiado. Revisá Internet y volvé a intentar.'), { code: 'NETWORK_TIMEOUT' }));
      controller.abort();
    }, timeoutMs);
    if (original?.aborted || lifetime?.aborted) { cancel(); return; }
    original?.addEventListener('abort', cancel, { once: true }); lifetime?.addEventListener('abort', cancel, { once: true });
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) throw abortFailure();
      const response = await fetcher(input, { ...init, signal: controller.signal });
      if (/\bjson\b/i.test(response.headers.get('content-type') || '')) {
        const body = await response.text();
        return new Response([204, 205, 304].includes(response.status) ? null : body, {
          status: response.status, statusText: response.statusText, headers: response.headers,
        });
      }
      return response;
    }).then(response => finish(response), error => finish(undefined, error));
  });
}
