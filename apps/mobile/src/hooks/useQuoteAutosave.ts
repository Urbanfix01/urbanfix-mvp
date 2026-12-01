import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { quoteEditorDrafts, type QuoteEditorForm } from '../services/quoteEditorDrafts';

type Status = 'idle' | 'saving' | 'saved' | 'error';
const serialize = (form: QuoteEditorForm) => JSON.stringify([
  form.clientName, form.clientAddress, form.location, form.workTitle, form.items, form.priceDrafts,
  form.discount, form.applyTax, form.taxRate ?? 0.21, form.commercial, form.offerEtaHours, form.projectQuoteId,
]);

export function useQuoteAutosave(owner: string, scope: string, form: QuoteEditorForm, ready: boolean) {
  const [status, setStatus] = useState<Status>('idle');
  const snapshot = serialize(form);
  const latest = useRef({ snapshot, form, ready });
  const tracking = useRef({ enabled: false, base: '', baseline: '', stored: '', hasDraft: false });
  const writing = useRef<{ snapshot: string; promise: Promise<boolean> } | undefined>(undefined);
  const alive = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useLayoutEffect(() => { latest.current = { snapshot, form, ready }; }, [snapshot, form, ready]);

  const start = (baseline: string, initial: QuoteEditorForm, restored?: QuoteEditorForm, rebased = false) => {
    const base = serialize(initial);
    tracking.current = { enabled: true, base, baseline,
      stored: rebased ? '' : restored ? serialize(restored) : base, hasDraft: !!restored };
    setStatus(restored ? 'saved' : 'idle');
  };

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    const current = tracking.current;
    const value = latest.current;
    if (!current.enabled || !value.ready) return Promise.resolve(true);
    if (writing.current?.snapshot === value.snapshot) return writing.current.promise;
    if (!writing.current && value.snapshot === current.stored) return Promise.resolve(true);
    const remove = value.snapshot === current.base;
    if (alive.current) setStatus('saving');
    const request = remove ? quoteEditorDrafts.remove(owner, scope) : quoteEditorDrafts.write(owner, scope, {
      baseline: current.baseline, form: value.form, savedAt: new Date().toISOString(),
    });
    const promise = request.then(() => {
      current.stored = value.snapshot;
      current.hasDraft = !remove;
      if (alive.current && latest.current.snapshot === value.snapshot && current.enabled) setStatus(remove ? 'idle' : 'saved');
      return true;
    }).catch(() => {
      if (alive.current && current.enabled) setStatus('error');
      return false;
    }).finally(() => {
      if (writing.current?.promise === promise) writing.current = undefined;
    });
    writing.current = { snapshot: value.snapshot, promise };
    return promise;
  }, [owner, scope]);

  const clear = async () => {
    tracking.current.enabled = false;
    clearTimeout(timer.current);
    await quoteEditorDrafts.remove(owner, scope);
    tracking.current.hasDraft = false;
    if (alive.current) setStatus('idle');
  };

  useEffect(() => {
    if (!ready || !tracking.current.enabled || snapshot === tracking.current.stored && !writing.current) return;
    setStatus('saving');
    timer.current = setTimeout(() => { void flush(); }, 300);
    return () => clearTimeout(timer.current);
  }, [snapshot, ready, flush]);

  useEffect(() => {
    alive.current = true;
    const app = AppState.addEventListener('change', state => { if (state !== 'active') void flush(); });
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    const onExit = () => { void flush(); };
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onExit);
    }
    return () => {
      alive.current = false;
      void flush();
      app.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onExit);
      }
    };
  }, [flush]);

  return { status, start, flush, clear, hasDraft: tracking.current.hasDraft };
}
