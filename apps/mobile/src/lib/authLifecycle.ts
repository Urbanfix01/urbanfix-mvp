type AuthRefresh = { startAutoRefresh(): void; stopAutoRefresh(): void };
type Lifecycle = {
  currentState: string | null;
  addEventListener(event: 'change', listener: (state: string) => void): { remove(): void };
};

export function attachAuthRefresh(auth: AuthRefresh, lifecycle: Lifecycle) {
  const change = (state: string | null) => {
    if (state === 'active') auth.startAutoRefresh();
    else auth.stopAutoRefresh();
  };
  const subscription = lifecycle.addEventListener('change', change);
  change(lifecycle.currentState);
  return () => { subscription.remove(); auth.stopAutoRefresh(); };
}

// Android system activities can briefly background the app. Only a genuine
// transition back to active should retry an interrupted startup, once.
export function observeAppResume(lifecycle: Lifecycle, onResume: () => void) {
  let active = true;
  let previous = lifecycle.currentState;
  const subscription = lifecycle.addEventListener('change', state => {
    if (!active) return;
    const resumed = state === 'active' && (previous === 'background' || previous === 'inactive');
    previous = state;
    if (resumed) onResume();
  });
  return () => { active = false; subscription.remove(); };
}
