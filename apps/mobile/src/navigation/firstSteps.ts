import { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MobileAudience } from '../utils/audience';

export const FIRST_STEPS_VERSION = 1;
export const FirstStepsContext = createContext(false);

export function firstStepsScope(owner: string, audience: MobileAudience) {
  return `urbanfix:first-steps:v${FIRST_STEPS_VERSION}:${audience}:${owner}`;
}

export function rememberProfileSetup(scope: string) {
  return AsyncStorage.setItem(`${scope}:profile`, '1');
}

export function useFirstSteps(owner: string, audience: MobileAudience) {
  const eligible = useContext(FirstStepsContext);
  const scope = owner ? firstStepsScope(owner, audience) : '';
  const [visibleScope, setVisibleScope] = useState('');
  const [dismissedScope, setDismissedScope] = useState('');

  useEffect(() => {
    if (!scope) return;
    let active = true;
    Promise.all([
      AsyncStorage.getItem(`${scope}:dismissed`).catch(() => null),
      eligible ? Promise.resolve('1') : AsyncStorage.getItem(`${scope}:profile`).catch(() => null),
    ]).then(([dismissed, completed]) => {
      if (active) setVisibleScope(!dismissed && completed ? scope : '');
    });
    return () => { active = false; };
  }, [eligible, scope]);

  return {
    visible: Boolean(scope && visibleScope === scope && dismissedScope !== scope),
    dismiss: () => {
      setDismissedScope(scope);
      void AsyncStorage.setItem(`${scope}:dismissed`, '1').catch(() => {});
    },
  };
}
