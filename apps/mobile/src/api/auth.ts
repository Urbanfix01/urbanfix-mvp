import { Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import { authFeedback, confirmedAuthUser, strongNewPassword, validEmail } from '../lib/authContracts';
import { sessionDevices } from '../services/sessionDevices';
import { runAuthTransition } from '../lib/authTransitions';

export const signIn = async (email: string, password: string) => {
  try {
    if (!validEmail(email) || !password) throw new Error('Invalid credentials');
    const { data, error } = await runAuthTransition(() => supabase.auth.signInWithPassword({ email: email.trim(), password }));
    if (error) throw error;
    confirmedAuthUser(data?.session, email);
    return data;
  } catch (error) { Alert.alert('No pudimos ingresar', authFeedback(error)); return null; }
};

export const signUp = async (email: string, password: string) => {
  try {
    if (!validEmail(email) || !strongNewPassword(password)) throw new Error('Invalid registration');
    const { data, error } = await runAuthTransition(() => supabase.auth.signUp({ email: email.trim(), password }));
    if (error || !data?.user?.id) throw error || new Error('Unconfirmed registration');
    if (!data.session) {
      Alert.alert('Revisá tu correo', 'Si corresponde, recibirás instrucciones para confirmar la cuenta. Después volvé a ingresar.');
      return null;
    }
    confirmedAuthUser(data.session, email);
    return data;
  } catch (error) { Alert.alert('No pudimos confirmar el registro', authFeedback(error)); return null; }
};

export const signOut = async () => {
  try { await sessionDevices.signOut(); }
  catch (error) { Alert.alert('No pudimos salir', authFeedback(error)); }
};
