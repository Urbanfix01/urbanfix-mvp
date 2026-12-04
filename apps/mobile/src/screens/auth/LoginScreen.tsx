import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Dimensions,
  Platform,
  StatusBar,
  Image,
  useWindowDimensions,
  type ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandHeaderRow, BRAND_HEADER_HEIGHT, brandOverlay, useBrandOpacity } from '../../components/molecules/BrandHeaderRow';
import { BrandScrollView, useBrandHeader } from '../../navigation/BrandScreenScroll';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { assertSupabaseConfig, supabase } from '../../lib/supabase';
import { beginAudienceSignIn, cancelAudienceSignIn, setStoredAudience } from '../../utils/audience';
import { authFeedback, confirmedAuthUser, strongNewPassword, validEmail } from '../../lib/authContracts';
import { SIGNUP_CODE_LENGTH, SIGNUP_PASSWORD_HINT, SIGNUP_RESEND_WAIT, signupFeedback, type SignupIssue } from '../../lib/signupFeedback';
import { registrationMedia } from '../../services/registrationMedia';
import { mobileOAuth } from '../../lib/mobileOAuth';
import { signInWithGoogleBrowser } from '../../lib/browserOAuth';
import { runAuthTransition } from '../../lib/authTransitions';
import PasswordRecoveryDialog from './PasswordRecoveryDialog';
import SignupConfirmation from './SignupConfirmation';
import { OnboardingProfileChoice, OnboardingWelcome, onboardingProfileLabels } from './OnboardingEntry';
import { isIosAdminAccount } from '../../navigation/accountBoot';
import { FIRST_STEPS_VERSION } from '../../navigation/firstSteps';
import type { User } from '@supabase/supabase-js';
import { COLORS, FONTS, LAYOUT, SPACING } from '../../utils/theme';
import { getArgentinaCitiesByProvince, getArgentinaProvinces, type GeoOption } from '../../utils/argentinaGeo';
import { OptionSelectModal } from '../../components/molecules/OptionSelectModal';
import { isExpoGoRuntime } from '../../utils/runtime';

WebBrowser.maybeCompleteAuthSession();

type Audience = 'tecnico' | 'cliente';
type Verification = { email: string; resendAt: number; editableEmail?: boolean };
type PendingSignup = { email: string; audience: Audience; resendAt: number; expiresAt: number };
type FieldName = 'fullName' | 'businessName' | 'clientPhone' | 'email' | 'password';
type PickerMode = 'province' | 'city' | null;
type RegistrationMediaKind = 'avatar' | 'logo' | 'banner';
type RegistrationMediaState = Record<RegistrationMediaKind, string | null>;
const PENDING_SIGNUP_KEY = 'urbanfix.mobile.pendingSignup';
const PENDING_SIGNUP_MAX_AGE = 24 * 60 * 60_000;

function readPendingSignup(raw: string | null): PendingSignup | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw);
    const now = Date.now();
    if (typeof draft?.email !== 'string' || !validEmail(draft.email)
      || !['tecnico', 'cliente'].includes(draft.audience)
      || !Number.isFinite(draft.expiresAt) || draft.expiresAt <= now
      || draft.expiresAt > now + PENDING_SIGNUP_MAX_AGE
      || !Number.isFinite(draft.resendAt)) return null;
    return { email: draft.email.trim(), audience: draft.audience, resendAt: Math.min(draft.resendAt, now + SIGNUP_RESEND_WAIT), expiresAt: draft.expiresAt };
  } catch {
    return null;
  }
}

const EMPTY_REGISTRATION_MEDIA: RegistrationMediaState = {
  avatar: null,
  logo: null,
  banner: null,
};

const cloneRegistrationMedia = (): RegistrationMediaState => ({ ...EMPTY_REGISTRATION_MEDIA });

const getRegistrationMediaAspect = (kind: RegistrationMediaKind): [number, number] => {
  if (kind === 'avatar') return [1, 1];
  if (kind === 'logo') return [4, 3];
  return [16, 9];
};

const hasRegistrationMedia = (media: RegistrationMediaState) =>
  Boolean(media.avatar || media.logo || media.banner);

const getRegistrationMediaTitle = (kind: RegistrationMediaKind) => {
  if (kind === 'avatar') return 'Foto de perfil';
  if (kind === 'logo') return 'Imagen de empresa';
  return 'Banner del perfil';
};

export default function AuthScreen() {
  const [audience, setAudience] = useState<Audience>('tecnico');
  const [isLogin, setIsLogin] = useState(true);
  const [welcomeIntent, setWelcomeIntent] = useState<'login' | 'register' | 'verify'>('login');
  const [hasStartedAuth, setHasStartedAuth] = useState(false);
  const [hasSelectedAudience, setHasSelectedAudience] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [province, setProvince] = useState('');
  const [clientCity, setClientCity] = useState('');
  const [provinceOptions, setProvinceOptions] = useState<GeoOption[]>([]);
  const [cityOptions, setCityOptions] = useState<GeoOption[]>([]);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [provinceLoading, setProvinceLoading] = useState(false);
  const [cityLoading, setCityLoading] = useState(false);
  const [registerMedia, setRegisterMedia] = useState<RegistrationMediaState>(cloneRegistrationMedia());
  const [showRegistrationMedia, setShowRegistrationMedia] = useState(false);
  const [pickingMedia, setPickingMedia] = useState<RegistrationMediaKind | null>(null);
  const [showRegistrationDetails, setShowRegistrationDetails] = useState(false);
  const [signupIssue, setSignupIssue] = useState<SignupIssue | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [verificationNotice, setVerificationNotice] = useState('');

  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [debugInfo, setDebugInfo] = useState('');
  const [activeField, setActiveField] = useState<FieldName | null>(null);
  const authAttempt = useRef(false);
  const signupWaits = useRef(new Map<string, { resendAt: number; startedSignup: boolean }>());
  const pendingSignup = useRef<PendingSignup | null | undefined>(undefined);
  const mounted = useRef(true), cityRequest = useRef(0), mediaPickPending = useRef(false), formEpoch = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; cityRequest.current++; }; }, []);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(PENDING_SIGNUP_KEY).then((raw) => {
      if (!active || pendingSignup.current !== undefined) return;
      pendingSignup.current = readPendingSignup(raw);
      if (raw && !pendingSignup.current) void AsyncStorage.removeItem(PENDING_SIGNUP_KEY).catch(() => undefined);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const fullNameRef = useRef<TextInput>(null);
  const businessNameRef = useRef<TextInput>(null);
  const clientPhoneRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);

  const insets = useSafeAreaInsets();
  const brandOpacity = useBrandOpacity(useBrandHeader().dimmed);
  const { height } = useWindowDimensions();
  const isAndroid = Platform.OS === 'android';
  const isRegister = !isLogin;
  const isClientAudience = audience === 'cliente';
  const isExpoGo = Platform.OS !== 'web' && isExpoGoRuntime();
  const showAppleButton = Platform.OS === 'ios' && !isExpoGo;
  // The Android window can shrink when the keyboard opens. Keep the form layout stable.
  const isCompactScreen = (isAndroid ? Dimensions.get('screen').height : height) < 860;
  const isCompressedLogin = isLogin && isCompactScreen;
  const useCompactRegister = isRegister && isCompactScreen;
  const useCompactAuthLayout = isCompactScreen;

  const clearRegisterFields = () => {
    formEpoch.current++;
    cityRequest.current++; setCityLoading(false);
    setFullName('');
    setBusinessName('');
    setClientPhone('');
    setProvince('');
    setClientCity('');
    setCityOptions([]);
    setPickerMode(null);
    setRegisterMedia(cloneRegistrationMedia());
    setShowRegistrationMedia(false);
    setPickingMedia(null);
    setShowRegistrationDetails(false);
    setSignupIssue(null);
    setVerification(null);
    setVerificationNotice('');
  };

  const ensureProvinceOptions = async () => {
    if (provinceOptions.length || provinceLoading) return;

    try {
      setProvinceLoading(true);
      const provinces = await getArgentinaProvinces();
      setProvinceOptions(provinces);
    } catch {
      if (mounted.current) Alert.alert('No pudimos cargar las provincias', 'Podés seguir con el registro y completar la ubicación desde Mi perfil.');
    } finally {
      setProvinceLoading(false);
    }
  };

  const loadCitiesForProvince = async (provinceName: string) => {
    const request = ++cityRequest.current;
    try {
      setCityLoading(true);
      const cities = await getArgentinaCitiesByProvince(provinceName);
      if (mounted.current && request === cityRequest.current) setCityOptions(cities);
    } catch {
      if (mounted.current && request === cityRequest.current) Alert.alert('No pudimos cargar las ciudades', 'Podés seguir con el registro y completar la localidad desde Mi perfil.');
    } finally {
      if (mounted.current && request === cityRequest.current) setCityLoading(false);
    }
  };

  useEffect(() => {
    if (!hasSelectedAudience || !isRegister || !showRegistrationDetails) return;
    ensureProvinceOptions();
  }, [hasSelectedAudience, isRegister, showRegistrationDetails]);

  const handleRegisterMediaPick = async (kind: RegistrationMediaKind) => {
    if (authAttempt.current || mediaPickPending.current) return;
    mediaPickPending.current = true; setPickingMedia(kind);
    const request = formEpoch.current;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: getRegistrationMediaAspect(kind),
        quality: 0.72,
      });

      if (result.canceled || !mounted.current || request !== formEpoch.current) return;
      const localUri = result.assets[0]?.uri || null;
      if (!localUri) throw new Error('No pudimos leer la imagen seleccionada.');

      const nextMedia = {
        ...registerMedia,
        [kind]: localUri,
      } satisfies RegistrationMediaState;

      setRegisterMedia(nextMedia);

    } catch (error: any) {
      if (mounted.current && request === formEpoch.current) Alert.alert('Error', 'No pudimos abrir tu galería.');
    } finally {
      mediaPickPending.current = false;
      if (mounted.current) setPickingMedia(null);
    }
  };

  const uploadPendingTechnicianMedia = async (user: User) => {
    try {
      await registrationMedia.apply(user.id, user.email || '', registerMedia);
      if (mounted.current) setRegisterMedia(cloneRegistrationMedia());
    } catch {
      if (mounted.current) Alert.alert('Imágenes pendientes', 'El acceso se completó, pero las imágenes no se confirmaron. Podés reintentar desde Mi perfil.');
    }
  };

  const resetPassword = () => {
    setPassword('');
    setShowPassword(false);
  };
  const scrollToStart = () => scrollRef.current?.scrollTo({ y: 0, animated: false });

  const handleAudienceChoice = (nextAudience: Audience) => {
    if (authAttempt.current) return;
    const shouldRegister = welcomeIntent === 'register';
    setAudience(nextAudience);
    setIsLogin(!shouldRegister);
    clearRegisterFields();
    setHasSelectedAudience(true);
    resetPassword();
    if (welcomeIntent === 'verify') {
      setVerification({ email: '', resendAt: 0, editableEmail: true });
    }
    scrollToStart();
  };

  const handleCompanyInfo = () => {
    Alert.alert('Acceso empresa', 'El espacio de empresa está en preparación. Podés continuar como profesional o vecino.');
  };

  const handleStartAuth = () => {
    if (authAttempt.current) return;
    setWelcomeIntent('login');
    setHasStartedAuth(true);
    setHasSelectedAudience(false);
    setIsLogin(true);
    clearRegisterFields();
    scrollToStart();
  };

  const handleStartRegister = () => {
    if (authAttempt.current) return;
    setWelcomeIntent('register');
    setHasStartedAuth(true);
    setHasSelectedAudience(false);
    setIsLogin(false);
    clearRegisterFields();
    scrollToStart();
  };

  const handleStartVerification = () => {
    if (authAttempt.current) return;
    const draft = pendingSignup.current;
    setWelcomeIntent('verify');
    setHasStartedAuth(true);
    setIsLogin(true);
    clearRegisterFields();
    if (draft && draft.expiresAt > Date.now()) {
      setAudience(draft.audience);
      setEmail(draft.email);
      setHasSelectedAudience(true);
      setVerification({ email: draft.email, resendAt: draft.resendAt });
    } else {
      setHasSelectedAudience(false);
    }
    scrollToStart();
  };

  const handleBackToWelcome = () => {
    if (authAttempt.current) return;
    resetPassword();
    setWelcomeIntent('login');
    setHasStartedAuth(false);
    setHasSelectedAudience(false);
    setIsLogin(true);
    clearRegisterFields();
    scrollToStart();
  };

  const handleBackToAudienceChoice = () => {
    if (authAttempt.current) return;
    resetPassword();
    setHasSelectedAudience(false);
    setIsLogin(true);
    clearRegisterFields();
    scrollToStart();
  };

  const handleChangeIntent = () => {
    if (authAttempt.current) return;
    setWelcomeIntent(isLogin ? 'register' : 'login');
    setIsLogin(!isLogin);
    resetPassword();
    clearRegisterFields();
    scrollToStart();
  };

  const handleOpenProvincePicker = async () => {
    await ensureProvinceOptions();
    setPickerMode('province');
  };

  const handleOpenCityPicker = async () => {
    if (!province) {
      Alert.alert('Selecciona provincia', 'Primero elige una provincia para ver sus ciudades.');
      return;
    }

    if (!cityOptions.length && !cityLoading) {
      await loadCitiesForProvince(province);
    }

    setPickerMode('city');
  };

  const handleProvinceSelect = async (option: GeoOption) => {
    setPickerMode(null);
    setProvince(option.label);
    setClientCity('');
    await loadCitiesForProvince(option.label);
  };

  const handleCitySelect = (option: GeoOption) => {
    setPickerMode(null);
    setClientCity(option.label);
  };

  const getRedirectUrl = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return window.location.origin;
    }

    if (isExpoGo) {
      throw new Error('Para ingresar con Google, abrí UrbanFix Prueba. En Expo Go usá correo y contraseña.');
    }

    const scheme = Constants.expoConfig?.scheme;
    return `${Array.isArray(scheme) ? scheme[0] : scheme || 'urbanfix'}://auth/callback`;
  };

  const parseAuthParams = (url: string, redirectTo: string) => {
    const actual = new URL(url), expected = new URL(redirectTo);
    if (actual.protocol !== expected.protocol || actual.hostname !== expected.hostname || actual.port !== expected.port
      || actual.pathname !== expected.pathname || actual.username || actual.password) {
      throw new Error('Google no volvió a la dirección de esta app. Revisá el retorno de acceso configurado.');
    }
    const params: Record<string, string> = {};

    const querySplit = url.split('?')[1];
    if (querySplit) {
      const queryString = querySplit.split('#')[0];
      const queryParams = new URLSearchParams(queryString);
      queryParams.forEach((value, key) => {
        params[key] = value;
      });
    }

    const hashString = url.split('#')[1];
    if (hashString) {
      const hashParams = new URLSearchParams(hashString);
      hashParams.forEach((value, key) => {
        if (!(key in params)) {
          params[key] = value;
        }
      });
    }

    return params;
  };

  const normalizeOptionalText = (value: unknown) => {
    const safeValue = String(value || '').trim();
    return safeValue || null;
  };

  const buildAppleDisplayName = (credential: AppleAuthentication.AppleAuthenticationCredential) => {
    const parts = [
      normalizeOptionalText(credential.fullName?.givenName),
      normalizeOptionalText(credential.fullName?.middleName),
      normalizeOptionalText(credential.fullName?.familyName),
    ].filter((part): part is string => Boolean(part));

    return parts.length ? parts.join(' ') : null;
  };

  const hydrateSocialProfile = async ({
    nextAudience,
    expectedUser,
    emailValue,
    fullNameValue,
  }: {
    nextAudience: Audience;
    expectedUser: User;
    emailValue?: string | null;
    fullNameValue?: string | null;
  }) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user?.id || user.id !== expectedUser.id) return;

    await setStoredAudience(nextAudience, user.id);

    const metadata = ((user as any)?.user_metadata || {}) as Record<string, unknown>;
    const resolvedFullName =
      normalizeOptionalText(fullNameValue) ||
      normalizeOptionalText(metadata.full_name) ||
      normalizeOptionalText(metadata.name);
    const resolvedEmail = normalizeOptionalText(emailValue) || normalizeOptionalText(user.email);

    const profilePayload: Record<string, unknown> = {};
    if (resolvedEmail) profilePayload.email = resolvedEmail;
    if (resolvedFullName) profilePayload.full_name = resolvedFullName;

    if (Object.keys(profilePayload).length > 0) {
      const { error: profileError } = await supabase.from('profiles').update(profilePayload).eq('id', user.id);
      if (profileError) throw profileError;
    }
  };

  const credentialTransition = <T,>(operation: () => Promise<T>, credentialEmail?: string) =>
    runAuthTransition(async () => {
      if (!mounted.current) throw new Error('La pantalla de acceso se cerró.');
      await beginAudienceSignIn(audience, credentialEmail);
      try {
        if (!mounted.current) throw new Error('La pantalla de acceso se cerró.');
        return await operation();
      }
      finally { cancelAudienceSignIn(); }
    });

  const handleGoogleAuth = async () => {
    if (isExpoGo) {
      Alert.alert('Acceso en Expo Go', 'Usá correo y contraseña para esta prueba. Para ingresar con Google, abrí UrbanFix Prueba.');
      return;
    }
    if (authAttempt.current) return;
    authAttempt.current = true;
    setLoading(true);
    let attempt: { id: string } | null = null;
    try {
      assertSupabaseConfig();
      if (Platform.OS === 'web') {
        const user = await signInWithGoogleBrowser({
          origin: window.location.origin, audience, auth: supabase.auth,
          openSession: (url, redirectTo) => WebBrowser.openAuthSessionAsync(url, redirectTo),
          transition: runAuthTransition, beginAudienceSignIn, cancelAudienceSignIn, setStoredAudience,
          active: () => mounted.current,
        });
        if (user) {
          clearPendingSignup(user.email);
          try { await hydrateSocialProfile({ nextAudience: audience, expectedUser: user }); }
          catch { /* The optional profile update is independent of confirmed access. */ }
          if (audience === 'tecnico') await uploadPendingTechnicianMedia(user);
        }
        return;
      }

      const redirectTo = getRedirectUrl();
      attempt = await mobileOAuth.begin(audience, redirectTo);
      if (__DEV__) {
        setDebugInfo(`redirectTo: ${redirectTo}`);
      }

      const { data, error } = await runAuthTransition(() => {
        if (!mounted.current) throw new Error('La pantalla de acceso se cerró.');
        return supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true },
        });
      });

      if (error) {
        throw error;
      }
      if (!mounted.current) {
        await mobileOAuth.cancel(attempt.id);
        return;
      }

      const authUrl = data?.url;
      if (!authUrl) {
        throw new Error('No se pudo iniciar Google Sign-In (url vacia).');
      }

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);

      if (result.type === 'success') {
        const urlResult = result.url;
        if (!urlResult) {
          throw new Error('Respuesta de Google incompleta.');
        }

        const params = parseAuthParams(urlResult, redirectTo);
        const errorMessage = params.error_description || params.error;

        if (errorMessage) {
          throw new Error(String(errorMessage));
        }

        if (!params.code || urlResult.includes('#')) throw new Error('Respuesta de Google incompleta.');
        const completed = await mobileOAuth.complete(urlResult);
        if (!completed?.user) throw new Error('No se pudo confirmar el acceso con Google.');
        clearPendingSignup(completed.user.email);
        if (isIosAdminAccount(Platform.OS, completed.user)) return;
        try { await hydrateSocialProfile({ nextAudience: audience, expectedUser: completed.user }); }
        catch { /* Access is already confirmed; an optional profile update is independent. */ }
        if (audience === 'tecnico') await uploadPendingTechnicianMedia(completed.user);
        return;
      }

      if (result.type === 'cancel' || result.type === 'dismiss') {
        // The native listener may already be exchanging a confirmed callback.
        if (mobileOAuth.getSnapshot().status === 'processing') return;
        await mobileOAuth.cancel(attempt?.id);
        return;
      }

      throw Object.assign(new Error('El navegador no confirmó el acceso con Google.'), { code: 'BROWSER_NOT_CONFIRMED' });
    } catch (error: any) {
      if (attempt) await mobileOAuth.cancel(attempt.id).catch(() => undefined);
      if (mounted.current) Alert.alert('Error', error?.code === 'BROWSER_NOT_CONFIRMED' ? 'El navegador no confirmó el acceso con Google. Volvé a intentar.' : authFeedback(error, 'No pudimos confirmar el acceso con Google. Volvé a intentar.'));
    } finally {
      authAttempt.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  const handleAppleAuth = async () => {
    if (!showAppleButton) return;
    if (authAttempt.current) return;
    authAttempt.current = true;
    setLoading(true);

    try {
      assertSupabaseConfig();
      const isAvailable = await AppleAuthentication.isAvailableAsync();
      if (!mounted.current) return;
      if (!isAvailable) {
        throw new Error('Apple Sign-In no disponible en este dispositivo.');
      }

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!mounted.current) return;

      const identityToken = credential.identityToken;
      if (!identityToken) {
        throw new Error('Apple no devolvio un token valido.');
      }

      const { data, error } = await credentialTransition(() => supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: identityToken,
      }));

      if (error) {
        throw error;
      }
      const user = confirmedAuthUser(data?.session);
      clearPendingSignup(user.email);

      try { await hydrateSocialProfile({
        nextAudience: audience,
        expectedUser: user,
        emailValue: credential.email || null,
        fullNameValue: buildAppleDisplayName(credential),
      }); } catch { /* A profile failure is not a rejected Apple session. */ }

      if (audience === 'tecnico') {
        await uploadPendingTechnicianMedia(user);
      }
    } catch (error: any) {
      if (error?.code === 'ERR_REQUEST_CANCELED') {
        return;
      }
      if (mounted.current) Alert.alert('Error', authFeedback(error, 'No pudimos confirmar el acceso con Apple. Volvé a intentar.'));
    } finally {
      authAttempt.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  const upsertProfileIfPossible = async (safeEmail: string, expectedUser: User) => {
    const { data } = await supabase.auth.getSession();
    const userId = data?.session?.user?.id;
    if (!userId || userId !== expectedUser.id) return false;

    const basePayload: Record<string, unknown> = {
      email: safeEmail || null,
      full_name: fullName.trim(),
      ...(clientPhone.trim() ? { phone: clientPhone.trim() } : {}),
      ...(clientCity.trim() ? { city: clientCity.trim() } : {}),
      ...(!isClientAudience && businessName.trim() ? { business_name: businessName.trim() } : {}),
    };

    const { data: updated, error } = await supabase.from('profiles').update(basePayload).eq('id', userId).select('id').maybeSingle();
    if (error) throw error;
    return updated?.id === userId;
  };

  const rememberSignupResendTime = (address: string, startedSignup = false) => {
    const key = address.toLowerCase();
    const resendAt = Date.now() + SIGNUP_RESEND_WAIT;
    signupWaits.current.set(key, { resendAt, startedSignup: startedSignup || signupWaits.current.get(key)?.startedSignup === true });
    return resendAt;
  };

  const savePendingSignup = (address: string, resendAt: number) => {
    const draft = { email: address, audience, resendAt, expiresAt: Date.now() + PENDING_SIGNUP_MAX_AGE };
    pendingSignup.current = draft;
    void AsyncStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(draft)).catch(() => undefined);
  };

  const clearPendingSignup = (address: string | undefined) => {
    if (!address || pendingSignup.current?.email.toLowerCase() !== address.toLowerCase()) return;
    pendingSignup.current = null;
    void AsyncStorage.removeItem(PENDING_SIGNUP_KEY).catch(() => undefined);
  };

  const signupResendAt = (address: string) => {
    const key = address.trim().toLowerCase();
    const draft = pendingSignup.current;
    return signupWaits.current.get(key)?.resendAt ?? (draft?.email.toLowerCase() === key ? draft.resendAt : 0);
  };

  const openVerification = (address: string, editableEmail = false) => {
    Keyboard.dismiss();
    resetPassword();
    setSignupIssue(null);
    setVerificationNotice('');
    const resendAt = signupResendAt(address);
    setVerification({ email: address, resendAt, editableEmail });
    scrollToStart();
    return resendAt;
  };

  const handleConfirmEmail = () => {
    if (authAttempt.current) return;
    openVerification(email.trim(), true);
  };

  const handleVerification = async (action: 'verify' | 'resend', code = '') => {
    if (!verification || authAttempt.current) return;
    const address = verification.email.trim();
    if (!validEmail(address)) return;
    if (action === 'resend' && Date.now() < verification.resendAt) return;
    if (action === 'verify' && (code.length !== SIGNUP_CODE_LENGTH || !/^\d+$/.test(code))) return;
    authAttempt.current = true;
    setLoading(true);
    setSignupIssue(null);
    setVerificationNotice('');
    try {
      assertSupabaseConfig();
      if (action === 'resend') {
        const { error } = await supabase.auth.resend({ type: 'signup', email: address });
        if (error) throw error;
        if (!mounted.current) return;
        const resendAt = rememberSignupResendTime(address);
        setVerification({ ...verification, email: address, resendAt });
        savePendingSignup(address, resendAt);
        setVerificationNotice('Si hay una confirmación pendiente, revisá tu correo y usá el código más reciente.');
      } else {
        const { data, error } = await credentialTransition(() =>
          supabase.auth.verifyOtp({ type: 'signup', email: address, token: code }), address);
        if (error) throw error;
        const user = confirmedAuthUser(data.session, address);
        signupWaits.current.delete(address.toLowerCase());
        clearPendingSignup(address);
        if (!isClientAudience) await uploadPendingTechnicianMedia(user);
        if (mounted.current) {
          setVerificationNotice('Correo confirmado. Ya podés continuar con tu cuenta.');
          setVerification(null);
          setIsLogin(true);
        }
      }
    } catch (error) {
      if (!mounted.current) return;
      const issue = signupFeedback(error, action);
      setSignupIssue(issue);
      if (action === 'resend' && issue.limited) {
        setVerification({ ...verification, resendAt: rememberSignupResendTime(address) });
      }
    } finally {
      authAttempt.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  const handleAuth = async () => {
    if (authAttempt.current) return;
    const safeEmail = email.trim();
    setSignupIssue(null);
    setVerificationNotice('');
    if (!isLogin) {
      // Account creation does not depend on an address, phone, or the location service.
      if (!fullName.trim()) {
        setSignupIssue({ field: 'fullName', message: 'Ingresá tu nombre y apellido.' });
        fullNameRef.current?.focus();
        return;
      }
      if (!validEmail(safeEmail)) {
        setSignupIssue({ field: 'email', message: 'Ingresá un correo válido. Ahí vas a recibir el código para confirmar la cuenta.' });
        emailRef.current?.focus();
        return;
      }
      const pending = signupWaits.current.get(safeEmail.toLowerCase());
      if (pending?.startedSignup && pending.resendAt > Date.now()) {
        openVerification(safeEmail);
        return;
      }
      if (!strongNewPassword(password)) {
        setSignupIssue({ field: 'password', message: SIGNUP_PASSWORD_HINT });
        passwordRef.current?.focus();
        return;
      }
    } else {
      if (!safeEmail || !password) { Alert.alert('Datos incompletos', 'Ingresá tu correo y contraseña.'); return; }
      if (!validEmail(safeEmail)) { Alert.alert('Revisá el correo', 'Ingresá una dirección de correo válida.'); return; }
    }

    authAttempt.current = true;
    setLoading(true);
    try {
      assertSupabaseConfig();
      if (isLogin) {
        const { data, error } = await credentialTransition(() =>
          supabase.auth.signInWithPassword({ email: safeEmail, password }), safeEmail);
        if (error?.code === 'email_not_confirmed') {
          if (mounted.current) savePendingSignup(safeEmail, openVerification(safeEmail));
          return;
        }
        if (error) throw error;
        const user = confirmedAuthUser(data.session, safeEmail);
        clearPendingSignup(safeEmail);
        if (!isClientAudience && !isIosAdminAccount(Platform.OS, user)) await uploadPendingTechnicianMedia(user);
        return;
      }

      const { data, error } = await credentialTransition(() => supabase.auth.signUp({
        email: safeEmail, password,
        options: {
          data: {
            full_name: fullName.trim(),
            ...(clientPhone.trim() ? { phone: clientPhone.trim() } : {}),
            ...(province.trim() ? { province: province.trim() } : {}),
            ...(clientCity.trim() ? { city: clientCity.trim() } : {}),
            ...(!isClientAudience && businessName.trim() ? { business_name: businessName.trim() } : {}),
            app_audience: audience,
            mobile_onboarding_version: FIRST_STEPS_VERSION,
          },
        },
      }), safeEmail);
      if (error) throw error;
      if (!data?.user?.id) throw new Error('El servidor no confirmó el registro.');

      if (!data.session && mounted.current) {
        rememberSignupResendTime(safeEmail, true);
        savePendingSignup(safeEmail, openVerification(safeEmail));
      }
      let mediaPending = false;
      if (!isClientAudience && hasRegistrationMedia(registerMedia)) {
        try { await registrationMedia.save(safeEmail, data.user.id, registerMedia); mediaPending = true; }
        catch { /* Optional images can still be added from Mi perfil. */ }
      }
      if (data.session) {
        const user = confirmedAuthUser(data.session, safeEmail);
        if (user.id !== data.user.id) throw new Error('El servidor no confirmó el registro.');
        clearPendingSignup(safeEmail);
        await upsertProfileIfPossible(safeEmail, user).catch(() => false);
        if (mediaPending) await uploadPendingTechnicianMedia(user);
      } else if (mounted.current && !isClientAudience && hasRegistrationMedia(registerMedia)) {
        setVerificationNotice(mediaPending ? 'Podés terminar de cargar las imágenes desde Mi perfil.'
          : 'Las imágenes quedaron sin guardar. Podés agregarlas desde Mi perfil.');
      }
    } catch (error) {
      if (!mounted.current) return;
      if (isLogin) Alert.alert('Error', authFeedback(error, 'No pudimos confirmar el ingreso. Volvé a intentar.'));
      else setSignupIssue(signupFeedback(error, 'signup'));
    } finally {
      authAttempt.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  const handlePasswordRecovery = () => {
    if (authAttempt.current) return;
    authAttempt.current = true;
    setRecovering(true);
  };

  const profileLabel = onboardingProfileLabels[audience];
  const googleActionText = isLogin
    ? isClientAudience
      ? 'Entrar con Google'
      : 'Acceder con Google'
    : isClientAudience
      ? 'Crear cuenta con Google'
      : 'Crear perfil con Google';
  const appleActionText = 'Iniciar sesión con Apple';
  const primaryCta = isLogin ? 'Ingresar' : 'Crear cuenta';
  const editVerificationEmail = () => {
    if (authAttempt.current) return;
    if (verification?.editableEmail) setEmail(verification.email.trim());
    setVerification(null);
    setSignupIssue(null);
    setVerificationNotice('');
    scrollToStart();
  };
  const changeVerificationEmail = (address: string) => {
    setVerification({ email: address, resendAt: signupResendAt(address), editableEmail: true });
    setSignupIssue(null);
    setVerificationNotice('');
  };
  const clearFieldIssue = (field: SignupIssue['field']) => {
    setSignupIssue(current => current?.field === field ? null : current);
  };
  const fieldIssue = (field: NonNullable<SignupIssue['field']>) => signupIssue && signupIssue.field === field && (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.signupError}>{signupIssue.message}</Text>
  );

  return (
    <LinearGradient colors={['#2A0338', '#23022F', '#0B0512']} style={styles.container}>
      <StatusBar barStyle="light-content" />
      {hasStartedAuth ? <SafeAreaView edges={['top']} pointerEvents="box-none" style={brandOverlay}>
        <BrandHeaderRow heading="UrbanFix" opacity={brandOpacity} onDark />
      </SafeAreaView> : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? 'height' : 'padding'} style={styles.container}>
        <BrandScrollView
          ref={scrollRef}
          belowControls
          contentContainerStyle={[
            styles.scrollContent,
            isCompactScreen && styles.scrollContentCompact,
            useCompactAuthLayout && styles.scrollContentTight,
            {
              paddingTop: (useCompactAuthLayout ? SPACING.sm : isCompactScreen ? SPACING.md : SPACING.lg) + insets.top + (hasStartedAuth ? BRAND_HEADER_HEIGHT : 0),
              paddingBottom: (useCompactAuthLayout ? SPACING.sm : isCompactScreen ? SPACING.md : SPACING.lg) + Math.max(0, insets.bottom),
            },
          ]}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode={isAndroid ? 'none' : 'on-drag'}
          removeClippedSubviews={isAndroid ? false : undefined}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.layout, isCompactScreen && styles.layoutCompact, useCompactAuthLayout && styles.layoutTight]}>
            {!hasStartedAuth ? (
              <OnboardingWelcome onRegister={handleStartRegister} onLogin={handleStartAuth} onVerify={handleStartVerification} />
            ) : !hasSelectedAudience ? (
              <OnboardingProfileChoice intent={welcomeIntent} onChoose={handleAudienceChoice}
                onBack={handleBackToWelcome} onCompany={handleCompanyInfo} />
            ) : (
              <View
                style={[
                  styles.card,
                  isCompactScreen && styles.cardCompact,
                  useCompactAuthLayout && styles.cardTight,
                  styles.cardMinimal,
                ]}
              >
              <View style={[styles.authSurface, useCompactAuthLayout && styles.authSurfaceCompact]}>
                <View style={styles.authInlineHeader}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cambiar perfil" style={styles.authInlineChange}
                    onPress={handleBackToAudienceChoice} disabled={loading || recovering} activeOpacity={0.85}>
                    <Ionicons name="arrow-back" size={14} color="#64748B" />
                    <Text style={styles.authInlineChangeText}>Cambiar perfil</Text>
                  </TouchableOpacity>
                  <Text style={styles.authAudiencePill}>{profileLabel}</Text>
                </View>
                {verification ? <SignupConfirmation
                  email={verification.email} resendAt={verification.resendAt} busy={loading} issue={signupIssue}
                  notice={verificationNotice}
                  onVerify={code => void handleVerification('verify', code)}
                  onResend={() => void handleVerification('resend')}
                  onEdit={editVerificationEmail}
                  onEmailChange={verification.editableEmail ? changeVerificationEmail : undefined}
                  onLogin={isRegister ? handleChangeIntent : verification.editableEmail ? editVerificationEmail : undefined}
                  onGoogle={isExpoGo ? undefined : handleGoogleAuth}
                /> : <>
                <Text accessibilityRole="header" style={styles.authHeading}>{isLogin ? 'Iniciá sesión' : 'Creá tu cuenta'}</Text>
                {isRegister ? <Text style={styles.sectionHint}>Usá Google o registrate con tu correo. Podés completar tu perfil después de confirmar la cuenta.</Text> : null}

                  <View style={[styles.socialStack, useCompactAuthLayout && styles.socialStackCompact]}>
                    {isLogin && showAppleButton && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={appleActionText}
                        style={[styles.appleLoginButton, useCompactAuthLayout && styles.appleLoginButtonCompact]}
                        onPress={handleAppleAuth}
                        disabled={loading}
                        activeOpacity={0.86}
                      >
                        <View style={[styles.appleButtonMark, useCompactAuthLayout && styles.appleButtonMarkCompact]}>
                          <Ionicons name="logo-apple" size={useCompactAuthLayout ? 18 : 20} color="#FFFFFF" />
                        </View>
                        <Text style={[styles.appleLoginButtonText, useCompactAuthLayout && styles.appleLoginButtonTextCompact]}>
                          {appleActionText}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={googleActionText}
                      style={[styles.googleButton, useCompactAuthLayout && styles.googleButtonCompact]}
                      onPress={handleGoogleAuth}
                      disabled={loading || isExpoGo}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.socialButtonMark, useCompactAuthLayout && styles.socialButtonMarkCompact]}>
                        <Ionicons
                          name="logo-google"
                          size={useCompactAuthLayout ? 16 : 18}
                          color={COLORS.primary}
                        />
                      </View>
                      <View style={styles.socialButtonCopy}>
                        <Text style={[styles.googleButtonText, useCompactAuthLayout && styles.googleButtonTextCompact]}>{googleActionText}</Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  {isExpoGo ? <Text style={styles.sectionHint}>En Expo Go usá correo y contraseña. Para ingresar con Google, abrí UrbanFix Prueba.</Text> : null}

                  <View style={[styles.dividerRow, useCompactAuthLayout && styles.dividerRowCompact]}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>o</Text>
                    <View style={styles.dividerLine} />
                  </View>

              {!!debugInfo && __DEV__ && <Text style={styles.debugText}>{debugInfo}</Text>}

              {isRegister && (
                <View style={[styles.sectionCard, useCompactRegister && styles.sectionCardCompact]}>
                  <Text style={styles.sectionLabel}>Tus datos</Text>

                  <TextInput
                    ref={fullNameRef}
                    style={[styles.input, useCompactRegister && styles.inputCompact, activeField === 'fullName' && styles.inputFocused, signupIssue?.field === 'fullName' && styles.signupInvalid]}
                    placeholder="Nombre completo"
                    accessibilityLabel="Nombre completo"
                    placeholderTextColor="#94A3B8"
                    value={fullName}
                    onChangeText={value => { setFullName(value); clearFieldIssue('fullName'); }}
                    editable={!loading}
                    autoCapitalize="words"
                    returnKeyType="next"
                    submitBehavior={isAndroid ? 'submit' : undefined}
                    onFocus={() => setActiveField('fullName')}
                    onBlur={() => setActiveField(null)}
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                  {fieldIssue('fullName')}
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: showRegistrationDetails }}
                    style={styles.registrationMediaToggle} disabled={loading}
                    onPress={() => setShowRegistrationDetails(value => !value)}>
                    <Text style={styles.signupLink}>Datos del perfil (opcional)</Text>
                    <Ionicons name={showRegistrationDetails ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.brand} />
                  </TouchableOpacity>

                  {showRegistrationDetails ? <>
                  <TextInput
                    ref={clientPhoneRef}
                    style={[styles.input, useCompactRegister && styles.inputCompact, activeField === 'clientPhone' && styles.inputFocused]}
                    placeholder="Teléfono / WhatsApp"
                    placeholderTextColor="#94A3B8"
                    value={clientPhone}
                    onChangeText={setClientPhone}
                    keyboardType="phone-pad"
                    returnKeyType="next"
                    onFocus={() => setActiveField('clientPhone')}
                    onBlur={() => setActiveField(null)}
                    onSubmitEditing={handleOpenProvincePicker}
                  />

                  <TouchableOpacity
                    style={[styles.selectorField, useCompactRegister && styles.selectorFieldCompact]}
                    activeOpacity={0.85}
                    onPress={handleOpenProvincePicker}
                  >
                    <Text style={[styles.selectorText, !province && styles.selectorPlaceholder]}>
                      {province || (provinceLoading ? 'Cargando provincias...' : 'Selecciona una provincia')}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color="#94A3B8" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.selectorField,
                      useCompactRegister && styles.selectorFieldCompact,
                      (!province || cityLoading) && styles.selectorFieldDisabled,
                    ]}
                    activeOpacity={0.85}
                    onPress={handleOpenCityPicker}
                    disabled={!province || cityLoading}
                  >
                    <Text style={[styles.selectorText, !clientCity && styles.selectorPlaceholder]}>
                      {clientCity ||
                        (cityLoading
                          ? 'Cargando ciudades...'
                          : province
                            ? 'Selecciona una ciudad'
                            : 'Selecciona primero una provincia')}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color="#94A3B8" />
                  </TouchableOpacity>

                  {!isClientAudience && (
                    <TextInput
                      ref={businessNameRef}
                      style={[styles.input, useCompactRegister && styles.inputCompact, activeField === 'businessName' && styles.inputFocused]}
                      placeholder="Nombre de tu negocio"
                      placeholderTextColor="#94A3B8"
                      value={businessName}
                      onChangeText={setBusinessName}
                      autoCapitalize="words"
                      returnKeyType="next"
                      onFocus={() => setActiveField('businessName')}
                      onBlur={() => setActiveField(null)}
                      onSubmitEditing={() => emailRef.current?.focus()}
                    />
                  )}
                  </> : null}
                </View>
              )}

              <View style={[styles.sectionCard, (isCompressedLogin || useCompactRegister) && styles.sectionCardCompact]}>
                <Text style={styles.sectionLabel}>Correo y contraseña</Text>
                <TextInput
                  ref={emailRef}
                  style={[styles.input, (isCompressedLogin || useCompactRegister) && styles.inputCompact, activeField === 'email' && styles.inputFocused, signupIssue?.field === 'email' && styles.signupInvalid]}
                  placeholder="Correo electrónico"
                  accessibilityLabel="Correo electrónico"
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={value => { setEmail(value); clearFieldIssue('email'); }}
                  editable={!loading}
                  onFocus={() => setActiveField('email')}
                  onBlur={() => {
                    setActiveField(null);
                    setEmail((prev) => prev.trim());
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  returnKeyType="next"
                  submitBehavior={isAndroid ? 'submit' : undefined}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                {fieldIssue('email')}

                <View
                  style={[
                    styles.passwordField,
                    (isCompressedLogin || useCompactRegister) && styles.passwordFieldCompact,
                    // Changing the Android wrapper's elevation can detach the focused input.
                    activeField === 'password' && (isAndroid ? styles.inputFocusBorder : styles.inputFocused),
                    signupIssue?.field === 'password' && styles.signupInvalid,
                  ]}
                >
                  <TextInput
                    ref={passwordRef}
                    style={styles.passwordInput}
                    placeholder="Contraseña"
                    placeholderTextColor="#94A3B8"
                    value={password}
                    onChangeText={value => { setPassword(value); clearFieldIssue('password'); }}
                    editable={!loading}
                    secureTextEntry={!showPassword}
                    onFocus={() => setActiveField('password')}
                    onBlur={() => setActiveField(null)}
                    autoCorrect={false}
                    autoCapitalize="none"
                    spellCheck={false}
                    accessibilityLabel="Contraseña"
                    textContentType={isLogin ? 'password' : 'newPassword'}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    returnKeyType="done"
                    onSubmitEditing={handleAuth}
                  />
                  <TouchableOpacity
                    style={styles.passwordVisibilityButton}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onPress={() => setShowPassword((current) => !current)}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#64748B"
                    />
                  </TouchableOpacity>
                </View>
                {fieldIssue('password')}
                {isRegister && signupIssue?.field !== 'password' ? <Text style={styles.sectionHint}>{SIGNUP_PASSWORD_HINT}</Text> : null}

                {isLogin && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[styles.recoveryBtn, isCompressedLogin && styles.recoveryBtnCompact]}
                    onPress={handlePasswordRecovery}
                    disabled={recovering || loading}
                  >
                    <Text style={styles.recoveryText}>{recovering ? 'Recuperación abierta' : '¿Olvidaste tu contraseña?'}</Text>
                  </TouchableOpacity>
                )}
              </View>

              {isRegister && showRegistrationDetails && !isClientAudience && (
                <View style={[styles.sectionCard, useCompactRegister && styles.sectionCardCompact]}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Imágenes del perfil, opcional"
                    accessibilityState={{ expanded: showRegistrationMedia }} aria-expanded={showRegistrationMedia} activeOpacity={0.8}
                    style={styles.registrationMediaToggle}
                    onPress={() => setShowRegistrationMedia(current => !current)}>
                    <Text style={[styles.sectionLabel, styles.registrationMediaLabel]}>Imágenes del perfil</Text>
                    <View style={styles.sectionMetaPill}>
                      <Text style={styles.sectionMetaPillText}>Opcional</Text>
                    </View>
                    <Ionicons name={showRegistrationMedia ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.brand} />
                  </TouchableOpacity>
                  {showRegistrationMedia ? <>
                    <Text style={styles.sectionHint}>También podés agregar estas imágenes más adelante desde Mi perfil.</Text>

                    <TouchableOpacity
                      style={[styles.registerBannerPicker, useCompactRegister && styles.registerBannerPickerCompact]}
                      activeOpacity={0.9}
                      onPress={() => handleRegisterMediaPick('banner')}
                      disabled={pickingMedia !== null}
                    >
                      {pickingMedia === 'banner' ? (
                        <ActivityIndicator color={COLORS.primary} />
                      ) : registerMedia.banner ? (
                        <Image source={{ uri: registerMedia.banner }} style={styles.registerBannerImage} resizeMode="cover" />
                      ) : (
                        <View style={styles.registerBannerPlaceholder}>
                          <Ionicons name="image-outline" size={30} color="#64748B" />
                          <Text style={styles.registerBannerTitle}>Subir banner</Text>
                        </View>
                      )}
                      {pickingMedia !== 'banner' && (
                        <View style={styles.registerMediaEditBadge}>
                          <Ionicons name="camera-outline" size={13} color="#FFF" />
                        </View>
                      )}
                    </TouchableOpacity>

                    <View style={styles.registerMediaRow}>
                      {(['avatar', 'logo'] as RegistrationMediaKind[]).map((kind) => {
                        const imageUri = registerMedia[kind];
                        const isUploading = pickingMedia === kind;

                        return (
                          <TouchableOpacity
                            key={kind}
                            style={styles.registerMediaCard}
                            activeOpacity={0.9}
                            onPress={() => handleRegisterMediaPick(kind)}
                            disabled={pickingMedia !== null}
                          >
                            <View style={styles.registerMediaPreview}>
                              {isUploading ? (
                                <ActivityIndicator color={COLORS.primary} />
                              ) : imageUri ? (
                                <Image
                                  source={{ uri: imageUri }}
                                  style={styles.registerMediaPreviewImage}
                                  resizeMode={kind === 'logo' ? 'cover' : 'cover'}
                                />
                              ) : (
                                <View style={styles.registerMediaPlaceholder}>
                                  <Ionicons
                                    name={kind === 'avatar' ? 'person-circle-outline' : 'business-outline'}
                                    size={28}
                                    color="#64748B"
                                  />
                                </View>
                              )}
                            </View>

                            <View style={styles.registerMediaCardCopy}>
                              <Text style={styles.registerMediaCardTitle}>{getRegistrationMediaTitle(kind)}</Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </> : null}
                </View>
              )}

              {signupIssue && !signupIssue.field ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.signupError}>{signupIssue.message}</Text> : null}
              {verificationNotice ? <Text accessibilityLiveRegion="polite" style={styles.sectionHint}>{verificationNotice}</Text> : null}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={primaryCta}
                onPress={handleAuth} disabled={loading || recovering} activeOpacity={0.9}>
                <LinearGradient
                  colors={['#FF8F1F', '#FFB45A']}
                  style={[styles.button, isCompactScreen && styles.buttonCompact, isCompressedLogin && styles.buttonTight]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={[styles.buttonText, isCompressedLogin && styles.buttonTextCompact]}>{primaryCta}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.authModeSwitch}
                onPress={handleChangeIntent} disabled={loading || recovering} activeOpacity={0.8}>
                <Text style={styles.authModeSwitchText}>{isLogin ? 'Quiero crear una cuenta' : 'Ya tengo cuenta. Iniciar sesión'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.authModeSwitch} disabled={loading || recovering}
                onPress={handleConfirmEmail}>
                <Text style={styles.signupLink}>Ya tengo un código de verificación</Text>
              </TouchableOpacity>
              </>}

              </View>
              </View>
            )}
          </View>
        </BrandScrollView>
      </KeyboardAvoidingView>

      <OptionSelectModal
        visible={pickerMode === 'province'}
        title="Selecciona una provincia"
        options={provinceOptions}
        loading={provinceLoading}
        searchPlaceholder="Buscar provincia..."
        emptyText="No encontramos provincias para mostrar."
        onClose={() => setPickerMode(null)}
        onSelect={handleProvinceSelect}
      />

      <OptionSelectModal
        visible={pickerMode === 'city'}
        title={province ? `Ciudades de ${province}` : 'Selecciona una ciudad'}
        options={cityOptions}
        loading={cityLoading}
        searchPlaceholder="Buscar ciudad..."
        emptyText={province ? 'No encontramos ciudades para esa provincia.' : 'Selecciona una provincia primero.'}
        onClose={() => setPickerMode(null)}
        onSelect={handleCitySelect}
      />
      {recovering ? <PasswordRecoveryDialog email={email} onClose={() => { authAttempt.current = false; setRecovering(false); setPassword(''); }} /> : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  scrollContentCompact: {
    paddingHorizontal: SPACING.md,
  },
  scrollContentTight: {
    paddingHorizontal: 14,
  },
  layout: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 18,
  },
  layoutCompact: {
    gap: 14,
  },
  layoutTight: {
    gap: 10,
  },
  hero: {
    gap: 18,
    backgroundColor: COLORS.secondary,
    borderRadius: 28,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8,
  },
  heroCompact: {
    gap: 14,
    padding: 18,
    borderRadius: 24,
  },
  heroTight: {
    gap: 10,
    padding: 16,
    borderRadius: 22,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroHeaderCompact: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 12,
  },
  logoWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 5,
  },
  logo: { width: 44, height: 44, resizeMode: 'contain' },
  logoWrapCompact: {
    width: 56,
    height: 56,
    borderRadius: 18,
  },
  logoCompact: { width: 34, height: 34 },
  miniBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniLogoWrap: {
    backgroundColor: COLORS.secondary,
  },
  miniBrandCopy: {
    flex: 1,
    gap: 2,
  },
  miniBrandTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DEE6',
    backgroundColor: '#F8FAFC',
  },
  inlineBadgeText: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.secondary,
    fontFamily: FONTS.subtitle,
  },
  authSurface: {
    gap: 14,
    padding: 16,
    borderRadius: 28,
    backgroundColor: '#FFFDF9',
    borderWidth: 1,
    borderColor: '#EADFCF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 28,
    elevation: 7,
  },
  authSurfaceCompact: {
    gap: 10,
    padding: 12,
    borderRadius: 22,
  },
  authInlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  authInlineChange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: LAYOUT.touchTarget,
    paddingVertical: 6,
    paddingRight: 8,
  },
  authInlineChangeText: {
    color: '#64748B',
    fontFamily: FONTS.subtitle,
    fontSize: 12,
  },
  authAudiencePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    color: COLORS.brand,
    fontFamily: FONTS.subtitle,
    fontSize: 11,
  },
  authHeading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 23, lineHeight: 29 },
  signupError: { color: '#8A241C', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 19 },
  signupInvalid: { borderColor: '#B42318' },
  signupLink: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, textDecorationLine: 'underline' },
  authModeSwitch: {
    minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', padding: 8,
  },
  authModeSwitchText: {
    color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 14, textAlign: 'center',
    textDecorationLine: 'underline',
  },
  heroCopy: {
    flex: 1,
    gap: 4,
  },
  brandLabel: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.65)',
    fontFamily: FONTS.subtitle,
  },
  badgeRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  badgeRowCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#F8FAFC',
    fontFamily: FONTS.subtitle,
  },
  heroTitle: {
    fontSize: 29,
    lineHeight: 35,
    fontFamily: FONTS.title,
    color: '#FFF',
  },
  heroTitleCompact: {
    fontSize: 25,
    lineHeight: 31,
  },
  heroTitleTight: {
    fontSize: 21,
    lineHeight: 26,
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.body,
    color: 'rgba(255,255,255,0.75)',
  },
  heroSubtitleCompact: {
    fontSize: 13,
    lineHeight: 18,
  },
  heroSubtitleTight: {
    fontSize: 12,
    lineHeight: 17,
  },
  heroFootnote: {
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.82)',
    fontFamily: FONTS.body,
  },
  heroFootnoteCompact: {
    fontSize: 12,
    lineHeight: 17,
  },
  highlightRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  highlightRowCompact: {
    gap: 8,
  },
  highlightChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  highlightChipCompact: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  highlightText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontFamily: FONTS.subtitle,
  },
  highlightTextCompact: {
    fontSize: 11,
  },
  card: {
    gap: 14,
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  cardMinimal: {
    gap: 10,
  },
  cardCompact: {
    gap: 12,
    padding: 0,
    borderRadius: 0,
  },
  cardTight: {
    gap: 10,
    padding: 0,
    borderRadius: 0,
  },
  cardHeader: {
    gap: 6,
  },
  cardHeaderCompact: {
    gap: 6,
  },
  cardSubtitleSimple: {
    marginTop: -2,
  },
  cardEyebrow: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#7F8792',
    fontFamily: FONTS.subtitle,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitleRowCompact: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  cardTitle: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    fontFamily: FONTS.title,
    color: '#F8FAFC',
  },
  cardTitleCompact: {
    fontSize: 22,
    lineHeight: 27,
  },
  cardTitleTight: {
    fontSize: 20,
    lineHeight: 24,
  },
  miniBrandTitle: {
    flex: 0,
  },
  miniBrandSubtitle: {
    maxWidth: '95%',
  },
  authMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardModeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(243,156,18,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(243,156,18,0.2)',
  },
  cardModeText: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#FFD08A',
    fontFamily: FONTS.subtitle,
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: FONTS.body,
    color: '#A0A8B3',
  },
  cardSubtitleCompact: {
    fontSize: 12,
    lineHeight: 17,
  },
  socialStack: {
    gap: 8,
  },
  socialStackCompact: {
    gap: 8,
  },
  sectionCard: {
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionCardCompact: {
    gap: 8,
    padding: 10,
    borderRadius: 14,
  },
  sectionLabel: {
    color: '#64748B',
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  registrationMediaToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: LAYOUT.touchTarget,
    gap: 10,
  },
  registrationMediaLabel: { flex: 1, color: COLORS.brand, fontSize: 13, textTransform: 'none', letterSpacing: 0 },
  sectionMetaPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionMetaPillText: {
    color: '#744609',
    fontFamily: FONTS.subtitle,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sectionHint: {
    marginTop: -4,
    color: '#64748B',
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 18,
  },
  registerBannerPicker: {
    minHeight: 132,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
  },
  registerBannerPickerCompact: {
    minHeight: 112,
    borderRadius: 14,
  },
  registerBannerImage: {
    width: '100%',
    height: '100%',
  },
  registerBannerPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  registerBannerTitle: {
    color: '#334155',
    fontFamily: FONTS.subtitle,
    fontSize: 14,
  },
  registerMediaEditBadge: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  registerMediaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  registerMediaCard: {
    flex: 1,
    gap: 8,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  registerMediaPreview: {
    height: 88,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  registerMediaPreviewImage: {
    width: '100%',
    height: '100%',
  },
  registerMediaPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerMediaCardCopy: {
    gap: 2,
    alignItems: 'center',
  },
  registerMediaCardTitle: {
    color: '#334155',
    fontFamily: FONTS.subtitle,
    fontSize: 12,
  },
  input: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 14,
    fontSize: 14,
    fontFamily: FONTS.body,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    color: '#0F172A',
  },
  selectorField: {
    minHeight: 54,
    paddingHorizontal: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  selectorFieldCompact: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  selectorFieldDisabled: {
    opacity: 0.6,
  },
  selectorText: {
    flex: 1,
    color: '#0F172A',
    fontFamily: FONTS.body,
    fontSize: 14,
  },
  selectorPlaceholder: {
    color: '#94A3B8',
  },
  inputCompact: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 11,
    fontSize: 13,
  },
  passwordField: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 15,
    paddingRight: 8,
  },
  passwordFieldCompact: {
    minHeight: 46,
    borderRadius: 11,
    paddingLeft: 12,
    paddingRight: 6,
  },
  passwordInput: {
    flex: 1,
    alignSelf: 'stretch',
    minHeight: 46,
    color: '#0F172A',
    fontFamily: FONTS.body,
    fontSize: 14,
    paddingVertical: 10,
  },
  passwordVisibilityButton: {
    width: 44,
    height: 44,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputFocusBorder: { borderColor: COLORS.primary },
  inputFocused: {
    borderColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 12,
  },
  googleButtonCompact: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 8,
  },
  socialButtonMark: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  socialButtonMarkCompact: {
    width: 30,
    height: 30,
    borderRadius: 9,
  },
  socialButtonMarkText: {
    color: COLORS.secondary,
    fontFamily: FONTS.title,
    fontSize: 18,
  },
  socialButtonMarkTextCompact: {
    fontSize: 16,
  },
  socialButtonCopy: {
    flex: 1,
    gap: 2,
  },
  socialButtonCaption: {
    fontSize: 10,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: '#7F8792',
    fontFamily: FONTS.subtitle,
  },
  socialButtonCaptionCompact: {
    fontSize: 9,
  },
  googleButtonText: {
    color: '#334155',
    fontFamily: FONTS.subtitle,
    fontSize: 14,
  },
  googleButtonTextCompact: {
    fontSize: 13,
  },
  appleLoginButton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: '#050507',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 5,
  },
  appleLoginButtonCompact: {
    minHeight: 42,
    borderRadius: 12,
    gap: 8,
    paddingHorizontal: 12,
  },
  appleButtonMark: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  appleButtonMarkCompact: {
    width: 28,
    height: 28,
  },
  appleLoginButtonText: {
    color: '#FFFFFF',
    fontFamily: FONTS.subtitle,
    fontSize: 14,
  },
  appleLoginButtonTextCompact: {
    fontSize: 13,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerRowCompact: { gap: 8 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E2E8F0' },
  dividerText: { color: '#94A3B8', fontFamily: FONTS.body, fontSize: 12 },
  debugText: { fontSize: 10, color: '#64748B', textAlign: 'center' },
  button: {
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 6,
  },
  buttonCompact: {
    paddingVertical: 12,
  },
  buttonTight: {
    paddingVertical: 11,
    borderRadius: 12,
  },
  buttonText: { color: '#2A0338', fontFamily: FONTS.subtitle, fontSize: 17, letterSpacing: 0.2 },
  buttonTextCompact: { fontSize: 15 },
  recoveryBtn: { alignSelf: 'flex-end', marginTop: -2 },
  recoveryBtnCompact: { marginTop: 0 },
  recoveryText: { color: '#8F4F08', fontFamily: FONTS.body, fontSize: 12 },
});
