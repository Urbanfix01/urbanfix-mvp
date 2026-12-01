// SDK auth mutations also change the shared persisted session. Keep sign-in,
// code exchange and sign-out ordered; never release a still-running mutation.
export function createAuthTransitions() {
  let pending: Promise<unknown> = Promise.resolve();
  return <T,>(operation: () => Promise<T>): Promise<T> => {
    const result = pending.then(operation);
    pending = result.catch(() => undefined);
    return result;
  };
}
export const runAuthTransition = createAuthTransitions();
