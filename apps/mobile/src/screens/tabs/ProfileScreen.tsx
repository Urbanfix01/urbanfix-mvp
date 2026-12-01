import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, Image, Platform, RefreshControl, TextInput, KeyboardAvoidingView, Switch
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';

// --- IMPORTS DEL PROYECTO ---
import { supabase } from '../../lib/supabase';
import { COLORS, FONTS, FORM } from '../../utils/theme';
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import { uploadImageToSupabase } from '../../services/StorageService';
import AccountAccess from '../settings/AccountAccess';
import ProfileOverview from '../settings/ProfileOverview';
import ProfileImagesEditor from '../settings/ProfileImagesEditor';
import { ProfileEditorFooter, ProfileEditorTabs, type ProfileEditorSection } from '../settings/ProfileEditorControls';
import { useProjectOwner } from '../../projects/ProjectSession';
import { runAuthTransition } from '../../lib/authTransitions';
import { isLocalProfileImage, publicProfileImage, professionalIdentityError, professionalPercent,
  professionalSocialUrl as normalizeSocialUrl, professionalSpecialties } from '../../services/professionalProfile';

// --- COMPONENTES DE MAPAS ---
import TechnicianLocationPicker, {
  type TechnicianLocationPickerResult,
} from '../../components/molecules/TechnicianLocationPicker';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { ProfileSetupNote } from '../../components/organisms/FirstStepsCard';

// --- DEFINICIÓN DE TIPOS CORREGIDA ---
// Ahora permitimos '| null' en los campos opcionales para evitar el error de TypeScript
interface Profile {
  id: string;
  access_granted?: boolean | null;
  full_name: string | null;
  business_name: string | null;
  company_logo_url: string | null;
  avatar_url: string | null;
  banner_url?: string | null;
  profile_published?: boolean | null;
  verified?: boolean | null;
  profile_published_at?: string | null;
  email?: string | null;
  phone?: string | null;
  company_address?: string | null;
  working_hours?: string | null;
  default_discount?: number | null;
  location_lat?: number | null;
  location_lng?: number | null;
  service_lat?: number | null;
  service_lng?: number | null;
  service_location_name?: string | null;
  service_location_precision?: 'exact' | 'approx' | null;
  city?: string | null;
  service_city?: string | null;
  service_province?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  instagram_profile_url?: string | null;
  facebook_profile_url?: string | null;
  instagram_post_url?: string | null;
  facebook_post_url?: string | null;
  work_photo_urls?: string[] | null;
  specialties?: string | string[] | null;
  coverage_area?: string | null;
  service_radius_km?: number | null;
}

const hasProfileField = (profile: Profile | null, field: keyof Profile) =>
  Boolean(profile && Object.prototype.hasOwnProperty.call(profile, field));

// The hosted schema uses *_url; older mobile schemas used *_profile_url.
const socialProfileField = (profile: Profile | null, network: 'instagram' | 'facebook') => {
  const field = `${network}_url` as const;
  const legacyField = `${network}_profile_url` as const;
  return hasProfileField(profile, field) || !hasProfileField(profile, legacyField) ? field : legacyField;
};

type WorkingHoursConfig = {
  weekdayFrom: string;
  weekdayTo: string;
  saturdayEnabled: boolean;
  saturdayFrom: string;
  saturdayTo: string;
  sundayEnabled: boolean;
  sundayFrom: string;
  sundayTo: string;
};

const DEFAULT_WORKING_HOURS_CONFIG: WorkingHoursConfig = {
  weekdayFrom: '09:00',
  weekdayTo: '18:00',
  saturdayEnabled: false,
  saturdayFrom: '09:00',
  saturdayTo: '13:00',
  sundayEnabled: false,
  sundayFrom: '09:00',
  sundayTo: '13:00',
};

const MAX_WORK_PHOTOS = 6;
const ZERO_COORDINATE_EPSILON = 0.000001;

const hasValidCoordinates = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  !(Math.abs(lat) <= ZERO_COORDINATE_EPSILON && Math.abs(lng) <= ZERO_COORDINATE_EPSILON);

const extractCityFromAddress = (value: string) => {
  const parts = String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return '';
  const lastPart = parts[parts.length - 1];
  const candidate = lastPart.toLowerCase() === 'argentina' ? parts[parts.length - 2] : lastPart;
  if (!candidate || /\d/.test(candidate)) {
    return '';
  }
  return candidate;
};

const normalizeTimeValue = (value: string | null | undefined, fallback: string) => {
  const match = String(value || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return fallback;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const normalizeTextForHours = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const extractTimeRange = (value: string, pattern: RegExp): [string, string] | null => {
  const match = value.match(pattern);
  if (!match) return null;
  return [match[1], match[2]];
};

const parseWorkingHoursConfig = (rawValue: string | null | undefined): WorkingHoursConfig => {
  const safe = String(rawValue || '').trim();
  const base: WorkingHoursConfig = { ...DEFAULT_WORKING_HOURS_CONFIG };
  if (!safe) return base;

  try {
    const parsed = JSON.parse(safe);
    if (parsed && typeof parsed === 'object') {
      const weekday = (parsed as any).weekday || {};
      const saturday = (parsed as any).saturday || {};
      const sunday = (parsed as any).sunday || {};
      return {
        weekdayFrom: normalizeTimeValue(weekday.from, base.weekdayFrom),
        weekdayTo: normalizeTimeValue(weekday.to, base.weekdayTo),
        saturdayEnabled: Boolean(saturday.enabled),
        saturdayFrom: normalizeTimeValue(saturday.from, base.saturdayFrom),
        saturdayTo: normalizeTimeValue(saturday.to, base.saturdayTo),
        sundayEnabled: Boolean(sunday.enabled),
        sundayFrom: normalizeTimeValue(sunday.from, base.sundayFrom),
        sundayTo: normalizeTimeValue(sunday.to, base.sundayTo),
      };
    }
  } catch {
    // Legacy text payload.
  }

  const normalized = normalizeTextForHours(safe);
  const weekdayRange =
    extractTimeRange(
      normalized,
      /lun(?:es)?\s*(?:a|-|al)\s*vie(?:rnes)?[^0-9]*(\d{1,2}:\d{2})\s*(?:-|a|hasta)\s*(\d{1,2}:\d{2})/
    ) || extractTimeRange(normalized, /(\d{1,2}:\d{2})\s*(?:-|a|hasta)\s*(\d{1,2}:\d{2})/);
  const saturdayRange = extractTimeRange(
    normalized,
    /sab(?:ado)?[^0-9]*(\d{1,2}:\d{2})\s*(?:-|a|hasta)\s*(\d{1,2}:\d{2})/
  );
  const sundayRange = extractTimeRange(
    normalized,
    /dom(?:ingo)?[^0-9]*(\d{1,2}:\d{2})\s*(?:-|a|hasta)\s*(\d{1,2}:\d{2})/
  );

  if (weekdayRange) {
    base.weekdayFrom = normalizeTimeValue(weekdayRange[0], base.weekdayFrom);
    base.weekdayTo = normalizeTimeValue(weekdayRange[1], base.weekdayTo);
  }
  if (saturdayRange) {
    base.saturdayEnabled = true;
    base.saturdayFrom = normalizeTimeValue(saturdayRange[0], base.saturdayFrom);
    base.saturdayTo = normalizeTimeValue(saturdayRange[1], base.saturdayTo);
  }
  if (sundayRange) {
    base.sundayEnabled = true;
    base.sundayFrom = normalizeTimeValue(sundayRange[0], base.sundayFrom);
    base.sundayTo = normalizeTimeValue(sundayRange[1], base.sundayTo);
  }

  return base;
};

const timeToMinutes = (time: string) => {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return -1;
  const [hoursRaw, minutesRaw] = String(time || '').split(':');
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return -1;
  return hours * 60 + minutes;
};

const validateWorkingHoursConfig = (config: WorkingHoursConfig) => {
  const weekdayFrom = timeToMinutes(config.weekdayFrom);
  const weekdayTo = timeToMinutes(config.weekdayTo);
  if (weekdayFrom < 0 || weekdayTo < 0 || weekdayFrom >= weekdayTo) {
    return 'Revisá el horario de lunes a viernes. Usá HH:MM y elegí una hora de inicio anterior a la de cierre.';
  }
  if (config.saturdayEnabled) {
    const saturdayFrom = timeToMinutes(config.saturdayFrom);
    const saturdayTo = timeToMinutes(config.saturdayTo);
    if (saturdayFrom < 0 || saturdayTo < 0 || saturdayFrom >= saturdayTo) {
      return 'Revisá el horario del sábado. Usá HH:MM y elegí una hora de inicio anterior a la de cierre.';
    }
  }
  if (config.sundayEnabled) {
    const sundayFrom = timeToMinutes(config.sundayFrom);
    const sundayTo = timeToMinutes(config.sundayTo);
    if (sundayFrom < 0 || sundayTo < 0 || sundayFrom >= sundayTo) {
      return 'Revisá el horario del domingo. Usá HH:MM y elegí una hora de inicio anterior a la de cierre.';
    }
  }
  return '';
};

const stringifyWorkingHoursConfig = (config: WorkingHoursConfig) =>
  JSON.stringify({
    label: formatWorkingHoursSummary(config),
    weekday: {
      from: normalizeTimeValue(config.weekdayFrom, DEFAULT_WORKING_HOURS_CONFIG.weekdayFrom),
      to: normalizeTimeValue(config.weekdayTo, DEFAULT_WORKING_HOURS_CONFIG.weekdayTo),
    },
    saturday: {
      enabled: Boolean(config.saturdayEnabled),
      from: normalizeTimeValue(config.saturdayFrom, DEFAULT_WORKING_HOURS_CONFIG.saturdayFrom),
      to: normalizeTimeValue(config.saturdayTo, DEFAULT_WORKING_HOURS_CONFIG.saturdayTo),
    },
    sunday: {
      enabled: Boolean(config.sundayEnabled),
      from: normalizeTimeValue(config.sundayFrom, DEFAULT_WORKING_HOURS_CONFIG.sundayFrom),
      to: normalizeTimeValue(config.sundayTo, DEFAULT_WORKING_HOURS_CONFIG.sundayTo),
    },
  });

const formatWorkingHoursSummary = (config: WorkingHoursConfig) => {
  const chunks = [`Lun a Vie ${config.weekdayFrom} - ${config.weekdayTo}`];
  if (config.saturdayEnabled) chunks.push(`Sab ${config.saturdayFrom} - ${config.saturdayTo}`);
  if (config.sundayEnabled) chunks.push(`Dom ${config.sundayFrom} - ${config.sundayTo}`);
  return chunks.join(' | ');
};

const normalizeStringArray = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => String(item || '').trim()).filter(Boolean) : [];

type ProfileScreenProps = {
  requiredCompletion?: boolean;
  onProfileUpdated?: () => void;
};

export default function ProfileScreen({
  requiredCompletion = false,
  onProfileUpdated,
}: ProfileScreenProps) {
  const scroll = useRef<ScrollView>(null);
  const owner = useProjectOwner(), alive = useRef(true), mediaPending = useRef(false), savePending = useRef(false);
  const activeOwner = useRef(owner); activeOwner.current = owner;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const currentUser = async () => {
    const { data: { user }, error } = await runAuthTransition(() => supabase.auth.getUser());
    if (!alive.current || activeOwner.current !== owner || error || user?.id !== owner) throw new Error('La sesión cambió o no está disponible. Volvé a abrir tu perfil.');
    return user;
  };
  const isWeb = Platform.OS === 'web';
  // Estados de UI
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<'logo' | 'avatar' | 'banner' | null>(null);
  const [uploadingWorkPhoto, setUploadingWorkPhoto] = useState(false);
  const [isEditing, setIsEditing] = useState(requiredCompletion);
  const [editorSection, setEditorSection] = useState<ProfileEditorSection>('identity');
  const [saveError, setSaveError] = useState('');
  const [showSetupExtras, setShowSetupExtras] = useState(false);
  const sectionedEditor = isEditing && !requiredCompletion;
  const showExtras = !requiredCompletion || showSetupExtras;

  // Estados de Datos (Formulario)
  const [profile, setProfile] = useState<Profile | null>(null);
  const profileRef = useRef(profile), editingRef = useRef(isEditing), editEpoch = useRef(0), loadVersion = useRef(0);
  profileRef.current = profile; editingRef.current = isEditing;
  const [loadError, setLoadError] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [coverageArea, setCoverageArea] = useState('');
  const [coverageRadius, setCoverageRadius] = useState('');
  const [brandImages, setBrandImages] = useState<Record<'avatar_url' | 'company_logo_url' | 'banner_url', string | null>>({ avatar_url: null, company_logo_url: null, banner_url: null });
  const [imageConsent, setImageConsent] = useState(false);
  const preparedImages = useRef(new Map<string, string>());
  const supportsInstagramPost = hasProfileField(profile, 'instagram_post_url');
  const supportsFacebookPost = hasProfileField(profile, 'facebook_post_url');
  const supportsWorkPhotos = hasProfileField(profile, 'work_photo_urls');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [instagramProfileUrl, setInstagramProfileUrl] = useState('');
  const [facebookProfileUrl, setFacebookProfileUrl] = useState('');
  const [instagramPostUrl, setInstagramPostUrl] = useState('');
  const [facebookPostUrl, setFacebookPostUrl] = useState('');
  const [showFeaturedPostsEditor, setShowFeaturedPostsEditor] = useState(false);
  const [workPhotoUrls, setWorkPhotoUrls] = useState<string[]>([]);
  const [defaultDiscount, setDefaultDiscount] = useState('');
  const [location, setLocation] = useState({ lat: 0, lng: 0 });
  const [technicianLocationResult, setTechnicianLocationResult] = useState<TechnicianLocationPickerResult | null>(null);
  const [serviceCity, setServiceCity] = useState('');
  const [serviceProvince, setServiceProvince] = useState('');
  const [locationResolving, setLocationResolving] = useState(false);
  const locationEditorEpoch = useRef(0);
  const [lastConfirmedAddress, setLastConfirmedAddress] = useState('');
  const [workingHours, setWorkingHours] = useState<WorkingHoursConfig>({ ...DEFAULT_WORKING_HOURS_CONFIG });
  const hasPreciseOperationalBase = useMemo(
    () => Boolean(technicianLocationResult?.isValid && technicianLocationResult.precision === 'exact' &&
      hasValidCoordinates(technicianLocationResult.lat, technicianLocationResult.lng)),
    [technicianLocationResult]
  );
  const baseReadiness = useMemo(() => {
    if (locationResolving) return 'Validando';
    if (hasPreciseOperationalBase) return 'Exacta';
    if (technicianLocationResult?.isValid) return 'Aproximada';
    if (address.trim()) return 'Solo dirección';
    return 'Sin definir';
  }, [address, hasPreciseOperationalBase, locationResolving, technicianLocationResult]);

  useEffect(() => {
    if (requiredCompletion) {
      setIsEditing(true);
    }
  }, [requiredCompletion]);

  const fillForm = (userProfile: Profile) => {
      setLoadError('');
      setFullName(userProfile.full_name || '');
      setBusinessName(userProfile.business_name || '');
      setPhone(userProfile.phone || '');
      const nextAddress = userProfile.company_address || userProfile.service_location_name || '';
      setAddress(nextAddress);
      setLastConfirmedAddress(String(userProfile.service_location_name || nextAddress).trim());
      setInstagramProfileUrl(userProfile[socialProfileField(userProfile, 'instagram')] || '');
      setFacebookProfileUrl(userProfile[socialProfileField(userProfile, 'facebook')] || '');
      setInstagramPostUrl(userProfile.instagram_post_url || '');
      setFacebookPostUrl(userProfile.facebook_post_url || '');
      setShowFeaturedPostsEditor(Boolean(userProfile.instagram_post_url || userProfile.facebook_post_url));
      setWorkPhotoUrls(normalizeStringArray(userProfile.work_photo_urls).slice(0, MAX_WORK_PHOTOS));
      setDefaultDiscount(userProfile.default_discount !== null && userProfile.default_discount !== undefined ? String(userProfile.default_discount) : '');
      setWorkingHours(parseWorkingHoursConfig(userProfile.working_hours));
      setServiceCity(userProfile.service_city || userProfile.city || extractCityFromAddress(nextAddress));
      setServiceProvince(userProfile.service_province || '');
      const resolvedLat = Number(userProfile.service_lat ?? userProfile.location_lat ?? 0);
      const resolvedLng = Number(userProfile.service_lng ?? userProfile.location_lng ?? 0);
      if (hasValidCoordinates(resolvedLat, resolvedLng)) {
        setLocation({ lat: resolvedLat, lng: resolvedLng });
        setTechnicianLocationResult({
          lat: resolvedLat,
          lng: resolvedLng,
          displayName: String(userProfile.service_location_name || nextAddress).trim() || nextAddress,
          isValid: true,
          precision: userProfile.service_location_precision === 'approx' ? 'approx' : 'exact',
          city: userProfile.service_city || userProfile.city || extractCityFromAddress(nextAddress),
          province: userProfile.service_province || '',
        });
      } else {
        setLocation({ lat: 0, lng: 0 });
        setTechnicianLocationResult(null);
      }
      setSpecialties(professionalSpecialties(userProfile.specialties).join(', '));
      setCoverageArea(userProfile.coverage_area || '');
      setCoverageRadius(userProfile.service_radius_km == null ? '' : String(userProfile.service_radius_km));
      setBrandImages({ avatar_url: publicProfileImage(userProfile.avatar_url), company_logo_url: publicProfileImage(userProfile.company_logo_url), banner_url: publicProfileImage(userProfile.banner_url) });
      setImageConsent(false);
  };

  // --- 1. LÓGICA DE CARGA DE DATOS ---
  const getProfile = async (isSilent = false) => {
    if (editingRef.current && profileRef.current?.id === owner) {
      setRefreshing(false);
      setLoadError('Estás editando. Guardá o cancelá antes de actualizar para conservar tus cambios.');
      return;
    }
    const version = ++loadVersion.current;
    try {
      setLoadError('');
      if (!isSilent) setLoading(true);

      const user = await currentUser();

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      if (!alive.current || version !== loadVersion.current) return;
      await currentUser();
      if (editingRef.current && profileRef.current?.id === owner) {
        setLoadError('Conservamos tu formulario abierto. Guardá o cancelá antes de actualizar.');
        return;
      }
      if (!data || data.id !== owner) throw new Error('El perfil de esta cuenta no está disponible.');

      const userProfile: Profile = { ...data, email: user.email };
      setProfile(userProfile);

      fillForm(userProfile);

    } catch {
      if (alive.current && version === loadVersion.current) setLoadError('No pudimos cargar tu perfil. Revisá la conexión y volvé a intentar.');
    } finally {
      if (alive.current && version === loadVersion.current) { setLoading(false); setRefreshing(false); }
    }
  };

  useFocusEffect(
    useCallback(() => {
        getProfile(!!profile);
    }, [owner])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    getProfile(true);
  }, [owner]);

  // --- 2. LÓGICA DE SUBIDA DE IMÁGENES ---
  const handleImagePick = async (type: 'logo' | 'avatar' | 'banner') => {
    if (!isEditing || profile?.id !== owner || mediaPending.current || savePending.current) return;
    mediaPending.current = true;
    const epoch = editEpoch.current;
    setUploadingImage(type);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: type === 'avatar' ? [1, 1] : type === 'logo' ? [4, 3] : [16, 9],
        quality: 0.7,
      });

      if (result.canceled || !alive.current || epoch !== editEpoch.current || !editingRef.current) return;
      await currentUser();
      if (!alive.current || epoch !== editEpoch.current) return;
      const localUri = result.assets?.[0]?.uri;
      if (!localUri || !isLocalProfileImage(localUri)) throw new Error('Imagen no disponible.');
      const column = type === 'avatar' ? 'avatar_url' : type === 'logo' ? 'company_logo_url' : 'banner_url';
      setBrandImages(prev => ({ ...prev, [column]: localUri }));

    } catch (error) {
      if (alive.current) Alert.alert("Error", "No pudimos elegir la imagen. Revisá el permiso de galería y volvé a intentar.");
    } finally {
      mediaPending.current = false;
      if (alive.current) setUploadingImage(null);
    }
  };

  const handleWorkPhotoPick = async () => {
    if (!isEditing || profile?.id !== owner || !supportsWorkPhotos || mediaPending.current || savePending.current) return;
    mediaPending.current = true;
    const epoch = editEpoch.current;
    setUploadingWorkPhoto(true);
    try {
      if (workPhotoUrls.length >= MAX_WORK_PHOTOS) {
        throw new Error(`Puedes mostrar hasta ${MAX_WORK_PHOTOS} fotos de trabajos.`);
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.72,
      });

      if (result.canceled || !alive.current || epoch !== editEpoch.current || !editingRef.current) return;
      await currentUser();
      if (!alive.current || epoch !== editEpoch.current) return;
      const localUri = result.assets?.[0]?.uri;
      if (!localUri || !isLocalProfileImage(localUri)) throw new Error('No pudimos leer la imagen seleccionada.');
      setWorkPhotoUrls((prev) => [...prev, localUri].slice(0, MAX_WORK_PHOTOS));
    } catch (error: any) {
      const msg = 'No pudimos elegir la foto del trabajo. Revisá el permiso de galería y volvé a intentar.';
      if (alive.current) isWeb ? alert(msg) : Alert.alert('Error', msg);
    } finally {
      mediaPending.current = false;
      if (alive.current) setUploadingWorkPhoto(false);
    }
  };

  // --- 3. LÓGICA DE GUARDADO DE DATOS Y MAPA ---
  const locationEpoch = locationEditorEpoch.current;
  const canApplyLocation = () => alive.current && editingRef.current && !savePending.current &&
    activeOwner.current === owner && locationEditorEpoch.current === locationEpoch;

  const handleLocationQueryChange = (value: string) => {
    if (!canApplyLocation()) return;
    const safeValue = String(value || '');
    setAddress(safeValue);

    if (!safeValue.trim()) {
      setLocation({ lat: 0, lng: 0 });
      setTechnicianLocationResult(null);
      setLastConfirmedAddress('');
      return;
    }

    if (safeValue.trim().toLowerCase() !== lastConfirmedAddress.trim().toLowerCase()) {
      setLocation({ lat: 0, lng: 0 });
      setTechnicianLocationResult(null);
    }
  };

  const handleTechnicianLocationChange = (result: TechnicianLocationPickerResult | null) => {
    if (!canApplyLocation()) return;
    if (!result) {
      setTechnicianLocationResult(null);
      setLocation({ lat: 0, lng: 0 });
      return;
    }

    const safeAddress = String(result.displayName || '').trim();
    const safeCity = String(result.city || '').trim();
    const safeProvince = String(result.province || '').trim();

    setAddress(safeAddress);
    setLastConfirmedAddress(safeAddress);
    setTechnicianLocationResult(result);
    setLocation({
      lat: Number.isFinite(result.lat) ? result.lat : 0,
      lng: Number.isFinite(result.lng) ? result.lng : 0,
    });
    if (safeCity) setServiceCity(safeCity);
    if (safeProvince) setServiceProvince(safeProvince);
  };

  const selectEditorSection = (section: ProfileEditorSection) => {
    if (section !== editorSection) {
      locationEditorEpoch.current++;
      setLocationResolving(false);
    }
    setEditorSection(section);
    setSaveError('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const saveProfileData = async () => {
    if (savePending.current || mediaPending.current || !isEditing || profile?.id !== owner) return;
    savePending.current = true;
    let invalidSection: ProfileEditorSection | undefined;
    try {
      setSaving(true);
      setSaveError('');
      const user = await currentUser();
      invalidSection = 'identity';
      const identityError = professionalIdentityError(fullName, businessName, phone);
      if (identityError) throw new Error(identityError);
      const nextSpecialties = professionalSpecialties(specialties);
      if (hasProfileField(profile, 'specialties') && (!nextSpecialties.length || nextSpecialties.length > 20 || nextSpecialties.some(item => item.length > 100))) throw new Error('Indicá entre 1 y 20 especialidades, de hasta 100 caracteres cada una.');
      invalidSection = 'area';
      if (coverageArea.trim().length > 300 || serviceCity.trim().length > 120 || serviceProvince.trim().length > 120) throw new Error('Revisá la cobertura: zona hasta 300 caracteres y localidad/provincia hasta 120.');
      const radius = coverageRadius.trim() ? Number(coverageRadius) : null;
      if (radius !== null && (!/^\d+$/.test(coverageRadius.trim()) || !Number.isInteger(radius) || radius < 1 || radius > 500)) throw new Error('El radio de cobertura debe estar entre 1 y 500 km.');
      invalidSection = undefined;
      const discount = professionalPercent(defaultDiscount);
      invalidSection = 'hours';
      const workingHoursError = validateWorkingHoursConfig(workingHours);
      if (workingHoursError) throw new Error(workingHoursError);
      invalidSection = 'media';
      const normalizedInstagramProfileUrl = normalizeSocialUrl(
        instagramProfileUrl,
        ['instagram.com'],
        'Perfil de Instagram'
      );
      const normalizedFacebookProfileUrl = normalizeSocialUrl(
        facebookProfileUrl,
        ['facebook.com'],
        'Perfil de Facebook'
      );
      const normalizedInstagramPostUrl = normalizeSocialUrl(
        instagramPostUrl,
        ['instagram.com'],
        'Publicacion de Instagram'
      );
      const normalizedFacebookPostUrl = normalizeSocialUrl(
        facebookPostUrl,
        ['facebook.com', 'fb.watch'],
        'Publicacion de Facebook'
      );
      if ((!supportsInstagramPost && normalizedInstagramPostUrl) ||
          (!supportsFacebookPost && normalizedFacebookPostUrl) ||
          (!supportsWorkPhotos && workPhotoUrls.length > 0)) {
        throw new Error('Las publicaciones o fotos cargadas no se pueden guardar en esta version del perfil. Quitalas para continuar; las redes son opcionales.');
      }

      const savedLocation = technicianLocationResult?.isValid &&
        hasValidCoordinates(technicianLocationResult.lat, technicianLocationResult.lng)
        ? technicianLocationResult : null;
      const safeAddress = String(savedLocation?.displayName || address || '').trim();
      const safeServiceCity =
        String(savedLocation?.city || serviceCity || '').trim() || extractCityFromAddress(safeAddress);
      const safeServiceProvince = String(savedLocation?.province || serviceProvince || '').trim();
      const savedLat = savedLocation ? Number(savedLocation.lat.toFixed(6)) : null;
      const savedLng = savedLocation ? Number(savedLocation.lng.toFixed(6)) : null;

      if ([...Object.values(brandImages), ...workPhotoUrls].some(uri => uri && isLocalProfileImage(uri)) && !imageConsent) throw new Error('Confirmá que tenés autorización para compartir las imágenes elegidas.');
      invalidSection = undefined;
      const prepareImage = async (uri: string | null, label: string): Promise<string | null> => {
        if (!uri) return null;
        if (!isLocalProfileImage(uri)) {
          const url = publicProfileImage(uri);
          if (!url) throw new Error('Una imagen no tiene un enlace público válido. Quitala o elegí otra.');
          return url;
        }
        await currentUser();
        const cacheKey = `${user.id}:${uri}`;
        const cached = preparedImages.current.get(cacheKey);
        if (cached) return cached;
        const url = await uploadImageToSupabase(uri, user.id, `${label}_${Date.now()}.png`);
        await currentUser();
        preparedImages.current.set(cacheKey, url);
        return url;
      };
      const nextBrand = { ...brandImages };
      for (const key of Object.keys(nextBrand) as Array<keyof typeof nextBrand>) nextBrand[key] = await prepareImage(nextBrand[key], key);
      const nextPhotos: string[] = [];
      for (const uri of workPhotoUrls) { const url = await prepareImage(uri, 'work'); if (url) nextPhotos.push(url); }
      await currentUser();

      const updates: Record<string, unknown> = {
        email: user.email || null,
        full_name: fullName.trim(),
        business_name: businessName.trim(),
        phone: phone.trim(),
        city: safeServiceCity || null,
        company_address: safeAddress,
        service_city: safeServiceCity || null,
        service_province: safeServiceProvince || null,
        service_location_name: safeAddress,
        service_location_precision: savedLocation?.precision || null,
        [socialProfileField(profile, 'instagram')]: normalizedInstagramProfileUrl,
        [socialProfileField(profile, 'facebook')]: normalizedFacebookProfileUrl,
        ...(supportsInstagramPost ? { instagram_post_url: normalizedInstagramPostUrl } : {}),
        ...(supportsFacebookPost ? { facebook_post_url: normalizedFacebookPostUrl } : {}),
        ...(supportsWorkPhotos ? { work_photo_urls: nextPhotos.slice(0, MAX_WORK_PHOTOS) } : {}),
        ...(hasProfileField(profile, 'specialties') ? { specialties: Array.isArray(profile.specialties) ? nextSpecialties : nextSpecialties.join(', ') } : {}),
        ...(hasProfileField(profile, 'coverage_area') ? { coverage_area: coverageArea.trim() || null } : {}),
        ...(hasProfileField(profile, 'service_radius_km') ? { service_radius_km: radius } : {}),
        default_discount: discount,
        ...Object.fromEntries(Object.entries(nextBrand).filter(([key, value]) => value !== publicProfileImage(profile[key as keyof Profile]))),
        working_hours: stringifyWorkingHoursConfig(workingHours),
        ...(hasProfileField(profile, 'location_lat') ? { location_lat: savedLat } : {}),
        ...(hasProfileField(profile, 'location_lng') ? { location_lng: savedLng } : {}),
        service_lat: savedLat,
        service_lng: savedLng,
        updated_at: new Date().toISOString(),
      };

      // The auth trigger creates the row. Only update owner-editable columns;
      // upsert also attempts to update id, which is deliberately protected.
      const { data: savedProfile, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select('*')
        .maybeSingle();

      if (!alive.current) return;
      if (error) throw error;
      if (!savedProfile || savedProfile.id !== user.id) {
        throw new Error('No se pudo confirmar el guardado de tu perfil. Tus cambios siguen en el formulario; vuelve a intentarlo.');
      }
      await currentUser();

      // Actualizar estado local del perfil
      // TypeScript ahora estará feliz porque Profile acepta null en lat/lng
      const confirmedProfile = { ...profile, ...updates, ...savedProfile, email: user.email } as Profile;
      setProfile(confirmedProfile);
      fillForm(confirmedProfile);
      preparedImages.current.clear();
      editEpoch.current++;
      locationEditorEpoch.current++;
      setLocationResolving(false);
      setIsEditing(false);
      scroll.current?.scrollTo({ y: 0, animated: false });
      onProfileUpdated?.();

      const msg =
        confirmedProfile.access_granted === true
          ? 'Perfil actualizado.'
          : 'Perfil guardado. Queda pendiente la revision admin.';
      isWeb ? alert(msg) : Alert.alert("Éxito", msg);

    } catch (error: any) {
      const msg = error?.message || 'No pudimos guardar el perfil. Volvé a intentar.';
      if (alive.current && activeOwner.current === owner) {
        if (requiredCompletion) {
          isWeb ? alert(msg) : Alert.alert("Error", msg);
        } else {
          selectEditorSection(invalidSection ?? editorSection);
          setSaveError(msg);
        }
      }
    } finally {
      savePending.current = false;
      if (alive.current) setSaving(false);
    }
  };

  const handleWorkingTimeChange = (
    key: 'weekdayFrom' | 'weekdayTo' | 'saturdayFrom' | 'saturdayTo' | 'sundayFrom' | 'sundayTo',
    rawValue: string
  ) => {
    const sanitized = String(rawValue || '')
      .replace(/[^\d:]/g, '')
      .slice(0, 5);
    setWorkingHours((prev) => ({ ...prev, [key]: sanitized }));
  };

  const finalizeWorkingTime = (
    key: 'weekdayFrom' | 'weekdayTo' | 'saturdayFrom' | 'saturdayTo' | 'sundayFrom' | 'sundayTo'
  ) => {
    setWorkingHours((prev) => ({
      ...prev,
      [key]: normalizeTimeValue(prev[key], prev[key]),
    }));
  };

  const handleRemoveWorkPhoto = (photoUrl: string) => {
    if (!isEditing || savePending.current) return;
    setWorkPhotoUrls((prev) => prev.filter((item) => item !== photoUrl));
  };

  const handleCancelEdit = () => {
    if (savePending.current) return;
    editEpoch.current++;
    locationEditorEpoch.current++;
    if (profile) fillForm(profile);
    preparedImages.current.clear();
    setLocationResolving(false);
    setSaveError('');
    setIsEditing(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  // --- RENDER ---
  if (loading && !profile) return <View style={[styles.container, styles.center]}><ActivityIndicator color={COLORS.primary} /></View>;
  if (!profile || profile.id !== owner) return <View style={[styles.container, styles.center]}>
    <Text accessibilityRole="alert" style={styles.fieldHint}>{loadError || 'El perfil todavía no está disponible.'}</Text>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver a cargar mi perfil" style={styles.editProfileBtn} onPress={() => getProfile()}><Text>Volver a intentar</Text></TouchableOpacity>
    <AccountAccess owner={owner} showDeletion={false} />
  </View>;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScreenHeader
        showBack={!requiredCompletion}
      />

      {sectionedEditor ? <ProfileEditorTabs section={editorSection}
        disabled={saving} onSelect={selectEditorSection} /> : null}
      <BrandScrollView
        ref={scroll}
        belowControls={sectionedEditor}
        contentContainerStyle={[styles.content, sectionedEditor && styles.editorContent]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
        keyboardShouldPersistTaps="always"
      >
        {!sectionedEditor ? <ScreenTitle title={requiredCompletion ? 'Completá tu perfil' : 'Mi perfil'} /> : null}
        {requiredCompletion && (
          <View style={styles.setupNote}>
            <ProfileSetupNote audience="tecnico" />
          </View>
        )}

        {!!loadError && <Text accessibilityRole="alert" style={styles.fieldHint}>{loadError}</Text>}
        {sectionedEditor && saveError ? <Text accessibilityRole="alert" style={styles.saveError}>{saveError}</Text> : null}
        {!isEditing && !requiredCompletion ? <ProfileOverview
          name={fullName}
          business={businessName}
          avatar={brandImages.avatar_url}
          specialties={professionalSpecialties(specialties)}
          area={coverageArea || [serviceCity, serviceProvince].filter(Boolean).join(', ')}
          phone={phone}
          visibility={profile.access_granted === true && profile.profile_published === true ? 'visible'
            : typeof profile.profile_published === 'boolean' ? 'private' : 'unknown'}
          verified={profile.verified === true}
          onEdit={() => {
            setIsEditing(true);
            selectEditorSection('identity');
          }}
        /> : <>
          {(!sectionedEditor || editorSection === 'identity') && <View style={styles.formContainer}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Datos profesionales</Text>
            <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>NOMBRE Y APELLIDO</Text>
                  <TextInput
                      accessibilityLabel="Nombre real"
                      style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Ej: Juan Perez"
                      editable={isEditing && !saving}
                      selectTextOnFocus={isEditing}
                  />
              </View>

            {/* Input Nombre Empresa */}
            <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>NOMBRE COMERCIAL</Text>
                <TextInput
                    accessibilityLabel="Nombre comercial"
                    style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                    value={businessName}
                    onChangeText={setBusinessName}
                    placeholder="Ej: FixIt Soluciones"
                    editable={isEditing && !saving}
                    selectTextOnFocus={isEditing}
                />
            </View>

            {/* Input Teléfono */}
            <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>TELÉFONO / WHATSAPP</Text>
                <TextInput
                    accessibilityLabel="Teléfono de contacto"
                    style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+54 9 11..."
                    keyboardType="phone-pad"
                    editable={isEditing && !saving}
                    selectTextOnFocus={isEditing}
                />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ESPECIALIDADES</Text>
              <TextInput accessibilityLabel="Especialidades" style={styles.inputField} value={specialties} onChangeText={setSpecialties} editable={isEditing && !saving && hasProfileField(profile, 'specialties')} placeholder="Ej: Plomería, Electricidad" multiline maxLength={2100} />
              <Text style={styles.fieldHint}>{hasProfileField(profile, 'specialties') ? 'Separá tus especialidades con comas (hasta 20).' : 'Las especialidades no están disponibles en esta versión del perfil.'}</Text>
            </View>
          </View>}
          {requiredCompletion ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Datos opcionales"
            accessibilityState={{ expanded: showSetupExtras }} style={styles.setupExtras}
            onPress={() => setShowSetupExtras(open => !open)}>
            <View style={styles.setupExtrasCopy}>
              <Text style={styles.setupExtrasTitle}>Datos opcionales</Text>
              <Text style={styles.fieldHint}>Zona de trabajo, horarios, imágenes y redes</Text>
            </View>
            <Ionicons name={showSetupExtras ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.brand} />
          </TouchableOpacity> : null}
          {showExtras && (!sectionedEditor || editorSection === 'area') && <View style={styles.formContainer}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Zona de trabajo</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ZONA DE COBERTURA</Text>
              <TextInput accessibilityLabel="Zona de cobertura" style={styles.inputField} value={coverageArea} onChangeText={setCoverageArea} editable={isEditing && !saving && hasProfileField(profile, 'coverage_area')} placeholder="Ej: Salta capital y alrededores" maxLength={300} />
              <Text style={styles.fieldHint}>Podés indicar dónde trabajás sin activar GPS ni compartir una dirección exacta.</Text>
              <TextInput accessibilityLabel="Localidad de cobertura" style={styles.inputField} value={serviceCity} onChangeText={setServiceCity} editable={isEditing && !saving} placeholder="Localidad" maxLength={120} />
              <TextInput accessibilityLabel="Provincia de cobertura" style={styles.inputField} value={serviceProvince} onChangeText={setServiceProvince} editable={isEditing && !saving} placeholder="Provincia" maxLength={120} />
              {hasProfileField(profile, 'service_radius_km') && <TextInput accessibilityLabel="Radio de cobertura en kilómetros" style={styles.inputField} value={coverageRadius} onChangeText={setCoverageRadius} editable={isEditing && !saving} keyboardType="number-pad" placeholder="Radio opcional: de 1 a 500 km" maxLength={3} />}
            </View>

            {/* Selector de Mapa (Base Operativa) */}
            <View style={[styles.inputGroup, styles.operationalBaseGroup]}>
                <Text style={styles.inputLabel}>BASE OPERATIVA (OPCIONAL)</Text>
                <View style={styles.operationalBaseFieldWrap}>
                    {isEditing ? (
                    <TechnicianLocationPicker
                      key={owner}
                      value={technicianLocationResult}
                      onChange={handleTechnicianLocationChange}
                      query={address}
                      onQueryChange={handleLocationQueryChange}
                      onLoadingChange={value => { if (canApplyLocation()) setLocationResolving(value); }}
                      disabled={saving}
                      coverageRadiusKm={Number(coverageRadius) || 20}
                      locality={serviceCity}
                      province={serviceProvince}
                      placeholder="Calle, altura, localidad y provincia"
                        />
                    ) : (
                        <View style={styles.readonlyField}>
                          <Ionicons name="location-outline" size={16} color="#94A3B8" />
                          <Text style={styles.readonlyText}>{address || 'Sin dirección'}</Text>
                        </View>
                    )}
                </View>
                <View
                  style={[
                    styles.operationalBaseStatusCard,
                    hasPreciseOperationalBase && styles.operationalBaseStatusCardOk,
                    locationResolving && styles.operationalBaseStatusCardPending,
                  ]}
                >
                  <View style={styles.operationalBaseStatusHeader}>
                    <View style={styles.operationalBaseStatusTitleWrap}>
                      <Ionicons
                        name={
                          locationResolving
                            ? 'sync-outline'
                            : hasPreciseOperationalBase
                              ? 'checkmark-circle-outline'
                              : 'information-circle-outline'
                        }
                        size={16}
                        color={locationResolving ? '#1D4ED8' : hasPreciseOperationalBase ? '#166534' : '#64748B'}
                      />
                      <Text style={styles.operationalBaseStatusTitle}>Ubicación en el mapa</Text>
                    </View>
                    <View
                      style={[
                        styles.operationalBaseBadge,
                        hasPreciseOperationalBase && styles.operationalBaseBadgeOk,
                        locationResolving && styles.operationalBaseBadgePending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.operationalBaseBadgeText,
                          hasPreciseOperationalBase && styles.operationalBaseBadgeTextOk,
                          locationResolving && styles.operationalBaseBadgeTextPending,
                        ]}
                      >
                        {baseReadiness}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.operationalBaseStatusText, hasPreciseOperationalBase && styles.operationalBaseStatusTextOk]}>
                    {locationResolving
                      ? 'Validando coordenadas para abrir tu punto en el mapa.'
                      : hasPreciseOperationalBase
                        ? 'Punto confirmado y listo para mapa operativo y matching por radio.'
                        : technicianLocationResult?.isValid
                          ? 'Ubicación aproximada. El punto exacto queda pendiente.'
                          : 'Sin punto confirmado. No impide guardar el perfil ni acceder a la app.'}
                  </Text>
                  <View style={styles.operationalBaseMetaGrid}>
                    <View style={styles.operationalBaseMetaItem}>
                      <Text style={styles.operationalBaseMetaLabel}>Ciudad</Text>
                      <Text style={styles.operationalBaseMetaValue}>{serviceCity || 'Pendiente'}</Text>
                    </View>
                    <View style={styles.operationalBaseMetaItem}>
                      <Text style={styles.operationalBaseMetaLabel}>Provincia</Text>
                      <Text style={styles.operationalBaseMetaValue}>{serviceProvince || 'Pendiente'}</Text>
                    </View>
                    <View style={styles.operationalBaseMetaItem}>
                      <Text style={styles.operationalBaseMetaLabel}>Latitud</Text>
                      <Text style={styles.operationalBaseMetaValue}>
                        {technicianLocationResult?.isValid ? location.lat.toFixed(6) : 'Pendiente'}
                      </Text>
                    </View>
                    <View style={styles.operationalBaseMetaItem}>
                      <Text style={styles.operationalBaseMetaLabel}>Longitud</Text>
                      <Text style={styles.operationalBaseMetaValue}>
                        {technicianLocationResult?.isValid ? location.lng.toFixed(6) : 'Pendiente'}
                      </Text>
                    </View>
                  </View>
                </View>
            </View>

          </View>}
          {showExtras && (!sectionedEditor || editorSection === 'hours') && <View style={styles.formContainer}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Disponibilidad</Text>
            <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>HORARIOS DE ATENCIÓN</Text>
                <View style={styles.scheduleCard}>
                  <View style={styles.scheduleRow}>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Lun a Vie desde</Text>
                      <TextInput
                        style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                        value={workingHours.weekdayFrom}
                        accessibilityLabel="Lunes a viernes desde"
                        onChangeText={(value) => handleWorkingTimeChange('weekdayFrom', value)}
                        onBlur={() => finalizeWorkingTime('weekdayFrom')}
                        placeholder="09:00"
                        editable={isEditing && !saving}
                        selectTextOnFocus={isEditing}
                      />
                    </View>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Lun a Vie hasta</Text>
                      <TextInput
                        style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                        value={workingHours.weekdayTo}
                        accessibilityLabel="Lunes a viernes hasta"
                        onChangeText={(value) => handleWorkingTimeChange('weekdayTo', value)}
                        onBlur={() => finalizeWorkingTime('weekdayTo')}
                        placeholder="18:00"
                        editable={isEditing && !saving}
                        selectTextOnFocus={isEditing}
                      />
                    </View>
                  </View>

                  <View style={styles.weekendCard}>
                    <View style={styles.weekendHeader}>
                      <Text style={styles.weekendTitle}>Sábado (opcional)</Text>
                      <Switch
                        accessibilityLabel="Atender los sábados"
                        value={workingHours.saturdayEnabled}
                        disabled={!isEditing || saving}
                        onValueChange={(value) => setWorkingHours((prev) => ({ ...prev, saturdayEnabled: value }))}
                        trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                        thumbColor={workingHours.saturdayEnabled ? '#EA580C' : '#F8FAFC'}
                      />
                    </View>
                    {workingHours.saturdayEnabled && (
                      <View style={styles.scheduleRow}>
                        <View style={styles.scheduleField}>
                          <Text style={styles.scheduleFieldLabel}>Desde</Text>
                          <TextInput
                            style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                            value={workingHours.saturdayFrom}
                            accessibilityLabel="Sábado desde"
                            onChangeText={(value) => handleWorkingTimeChange('saturdayFrom', value)}
                            onBlur={() => finalizeWorkingTime('saturdayFrom')}
                            placeholder="09:00"
                            editable={isEditing && !saving}
                            selectTextOnFocus={isEditing}
                          />
                        </View>
                        <View style={styles.scheduleField}>
                          <Text style={styles.scheduleFieldLabel}>Hasta</Text>
                          <TextInput
                            style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                            value={workingHours.saturdayTo}
                            accessibilityLabel="Sábado hasta"
                            onChangeText={(value) => handleWorkingTimeChange('saturdayTo', value)}
                            onBlur={() => finalizeWorkingTime('saturdayTo')}
                            placeholder="13:00"
                            editable={isEditing && !saving}
                            selectTextOnFocus={isEditing}
                          />
                        </View>
                      </View>
                    )}
                  </View>

                  <View style={styles.weekendCard}>
                    <View style={styles.weekendHeader}>
                      <Text style={styles.weekendTitle}>Domingo (opcional)</Text>
                      <Switch
                        accessibilityLabel="Atender los domingos"
                        value={workingHours.sundayEnabled}
                        disabled={!isEditing || saving}
                        onValueChange={(value) => setWorkingHours((prev) => ({ ...prev, sundayEnabled: value }))}
                        trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                        thumbColor={workingHours.sundayEnabled ? '#EA580C' : '#F8FAFC'}
                      />
                    </View>
                    {workingHours.sundayEnabled && (
                      <View style={styles.scheduleRow}>
                        <View style={styles.scheduleField}>
                          <Text style={styles.scheduleFieldLabel}>Desde</Text>
                          <TextInput
                            style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                            value={workingHours.sundayFrom}
                            accessibilityLabel="Domingo desde"
                            onChangeText={(value) => handleWorkingTimeChange('sundayFrom', value)}
                            onBlur={() => finalizeWorkingTime('sundayFrom')}
                            placeholder="09:00"
                            editable={isEditing && !saving}
                            selectTextOnFocus={isEditing}
                          />
                        </View>
                        <View style={styles.scheduleField}>
                          <Text style={styles.scheduleFieldLabel}>Hasta</Text>
                          <TextInput
                            style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                            value={workingHours.sundayTo}
                            accessibilityLabel="Domingo hasta"
                            onChangeText={(value) => handleWorkingTimeChange('sundayTo', value)}
                            onBlur={() => finalizeWorkingTime('sundayTo')}
                            placeholder="13:00"
                            editable={isEditing && !saving}
                            selectTextOnFocus={isEditing}
                          />
                        </View>
                      </View>
                    )}
                  </View>

                  {!validateWorkingHoursConfig(workingHours) ? (
                    <Text style={styles.scheduleSummary}>Vista previa · {formatWorkingHoursSummary(workingHours)}</Text>
                  ) : null}
                </View>
            </View>

          </View>}
          {showExtras && (!sectionedEditor || editorSection === 'media') && <>
            <Text accessibilityRole="header" style={styles.imageSectionTitle}>Imagen y redes</Text>
            <View style={styles.profileImages}>
              <ProfileImagesEditor images={brandImages} picking={uploadingImage}
                disabled={!isEditing || saving || uploadingWorkPhoto} onPick={handleImagePick}
                onRemove={key => setBrandImages(previous => ({ ...previous, [key]: null }))} />
              <Text style={styles.fieldHint}>Compartí imágenes propias o con autorización.</Text>
              {isEditing && [...Object.values(brandImages), ...workPhotoUrls].some(uri => uri && isLocalProfileImage(uri)) ? (
                <View style={styles.imageConsent}>
                  <Text style={styles.imageConsentLabel}>Tengo autorización para compartir estas imágenes</Text>
                  <Switch accessibilityLabel="Tengo autorización para compartir estas imágenes"
                    value={imageConsent} onValueChange={setImageConsent} disabled={saving} />
                </View>
              ) : null}
            </View>
          <View style={styles.formContainer}>
            <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>PERFIL DE INSTAGRAM (OPCIONAL)</Text>
                <TextInput
                    style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                    value={instagramProfileUrl}
                    onChangeText={setInstagramProfileUrl}
                    placeholder="https://www.instagram.com/tu_cuenta/"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={isEditing && !saving}
                    selectTextOnFocus={isEditing}
                />
                <Text style={styles.fieldHint}>Este boton aparece en tu perfil publico para abrir tu cuenta de Instagram.</Text>
            </View>

            <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>PERFIL DE FACEBOOK (OPCIONAL)</Text>
                <TextInput
                    style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                    value={facebookProfileUrl}
                    onChangeText={setFacebookProfileUrl}
                    placeholder="https://www.facebook.com/tu.pagina"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={isEditing && !saving}
                    selectTextOnFocus={isEditing}
                />
                <Text style={styles.fieldHint}>Este boton aparece en tu perfil publico para abrir tu pagina o perfil comercial.</Text>
            </View>

            <View style={styles.secondaryBlock}>
              <View style={styles.inlineHeader}>
                <View style={styles.inlineHeaderCopy}>
                  <Text style={styles.secondaryBlockTitle}>PUBLICACIONES DESTACADAS (OPCIONAL)</Text>
                  <Text style={styles.fieldHint}>
                    {supportsInstagramPost || supportsFacebookPost
                      ? 'Post o reel publico para tu perfil.'
                      : 'No disponibles en esta version del perfil. No impiden guardar tus datos.'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.inlineActionBtn, (!isEditing || (!supportsInstagramPost && !supportsFacebookPost)) && styles.inlineActionBtnDisabled]}
                  onPress={() => setShowFeaturedPostsEditor((current) => !current)}
                  disabled={!isEditing || (!supportsInstagramPost && !supportsFacebookPost)}
                >
                  <Ionicons
                    name={showFeaturedPostsEditor ? 'chevron-up-outline' : 'chevron-down-outline'}
                    size={14}
                    color="#FFFFFF"
                  />
                  <Text style={styles.inlineActionText}>{showFeaturedPostsEditor ? 'Ocultar' : 'Editar'}</Text>
                </TouchableOpacity>
              </View>

              {showFeaturedPostsEditor ? (
                <>
                  {(supportsInstagramPost || instagramPostUrl) && <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>PUBLICACION DE INSTAGRAM</Text>
                      <TextInput
                          style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                          value={instagramPostUrl}
                          onChangeText={setInstagramPostUrl}
                          placeholder="https://www.instagram.com/p/..."
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={isEditing && !saving}
                          selectTextOnFocus={isEditing}
                      />
                      <Text style={styles.fieldHint}>Post o reel publico para mostrar embebido en tu perfil.</Text>
                  </View>}

                  {(supportsFacebookPost || facebookPostUrl) && <View style={[styles.inputGroup, styles.secondaryBlockLastField]}>
                      <Text style={styles.inputLabel}>PUBLICACION DE FACEBOOK</Text>
                      <TextInput
                          style={[styles.inputField, !isEditing && styles.inputFieldDisabled]}
                          value={facebookPostUrl}
                          onChangeText={setFacebookPostUrl}
                          placeholder="https://www.facebook.com/..."
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={isEditing && !saving}
                          selectTextOnFocus={isEditing}
                      />
                      <Text style={styles.fieldHint}>Publicacion destacada de Facebook para sumar prueba social.</Text>
                  </View>}
                </>
              ) : (
                <Text style={styles.secondaryBlockSummary}>
                  {instagramPostUrl || facebookPostUrl
                    ? 'Hay publicaciones destacadas cargadas, pero quedan plegadas para que el formulario no se vea repetido.'
                    : 'No hay publicaciones destacadas cargadas.'}
                </Text>
              )}
            </View>

            <View style={styles.inputGroup}>
                <View style={styles.inlineHeader}>
                  <View style={styles.inlineHeaderCopy}>
                    <Text style={styles.inputLabel}>FOTOS DE TRABAJOS</Text>
                    <Text style={styles.fieldHint}>{supportsWorkPhotos
                      ? 'Estas fotos aparecen en tu perfil publico como galeria comercial.'
                      : 'Galeria no disponible en esta version del perfil.'}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.inlineActionBtn, (!isEditing || uploadingWorkPhoto || !supportsWorkPhotos) && styles.inlineActionBtnDisabled]}
                    onPress={handleWorkPhotoPick}
                    disabled={!isEditing || saving || uploadingWorkPhoto || !supportsWorkPhotos}
                  >
                    {uploadingWorkPhoto ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="images-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.inlineActionText}>Agregar</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {workPhotoUrls.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.workPhotoStrip}
                  >
                    {workPhotoUrls.map((photoUrl, index) => (
                      <View key={`${photoUrl}-${index}`} style={styles.workPhotoCard}>
                        <Image source={{ uri: photoUrl }} style={styles.workPhotoImage} />
                        {isEditing && (
                          <TouchableOpacity
                            style={styles.workPhotoRemoveBtn}
                            accessibilityRole="button" accessibilityLabel={`Quitar foto de trabajo ${index + 1}`} disabled={saving}
                            onPress={() => handleRemoveWorkPhoto(photoUrl)}
                          >
                            <Ionicons name="close" size={14} color="#FFFFFF" />
                          </TouchableOpacity>
                        )}
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <View style={styles.workPhotoEmptyCard}>
                    <Ionicons name="image-outline" size={22} color="#94A3B8" />
                    <Text style={styles.workPhotoEmptyText}>Todavia no cargaste fotos de obras terminadas.</Text>
                  </View>
                )}
            </View>

          </View>
          </>}
          {requiredCompletion ? <>
            <TouchableOpacity
              accessibilityRole="button" accessibilityLabel="Guardar y continuar"
              style={[styles.saveButton, (saving || uploadingWorkPhoto || uploadingImage !== null) && { opacity: 0.7 }]}
              onPress={saveProfileData}
              disabled={saving || uploadingWorkPhoto || uploadingImage !== null}
            >
              {saving ? <ActivityIndicator color={COLORS.text} /> : <Text style={styles.saveButtonText}>Guardar y continuar</Text>}
            </TouchableOpacity>
            <AccountAccess owner={owner} />
          </> : null}
        </>}
      </BrandScrollView>
      {sectionedEditor ? <ProfileEditorFooter saving={saving}
        preparing={uploadingWorkPhoto || uploadingImage !== null} onCancel={handleCancelEdit} onSave={saveProfileData} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: Platform.select({
    web: { padding: 16, paddingBottom: 32, maxWidth: 820, width: '100%', alignSelf: 'center' },
    default: { padding: 16, paddingBottom: 32 },
  }),
  setupNote: { marginBottom: 12 },
  setupExtras: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 12,
    backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, marginBottom: 8,
  },
  setupExtrasCopy: { flex: 1 },
  setupExtrasTitle: { fontFamily: FONTS.title, color: COLORS.brand, fontSize: 14 },

  profileImages: { gap: 4, marginBottom: 16 },
  imageConsent: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: 12, backgroundColor: COLORS.accentSoft },
  imageConsentLabel: { flex: 1, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 18, color: COLORS.brand },

  // --- FORMULARIO ---
  formContainer: Platform.select({
    web: {
      backgroundColor: '#FFF',
      borderRadius: 16,
      padding: 18,
      marginBottom: 24,
      borderWidth: 1,
      borderColor: '#EFE6D8',
      boxShadow: '0 12px 26px rgba(15, 23, 42, 0.06)',
    },
    default: {
      backgroundColor: '#FFF',
      borderRadius: 16,
      padding: 18,
      marginBottom: 24,
      borderWidth: 1,
      borderColor: '#EFE6D8',
      shadowColor: '#1F2937',
      shadowOpacity: 0.06,
      shadowOffset: { width: 0, height: 6 },
      shadowRadius: 12,
      elevation: 3,
    },
  }),
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 11, fontFamily: FONTS.subtitle, color: COLORS.textSecondary, marginBottom: 6, letterSpacing: 0.65, textTransform: 'uppercase' },
  inputField: FORM.input,
  inputFieldDisabled: { backgroundColor: '#F8FAFC', color: '#94A3B8' },
  fieldHint: { marginTop: 6, fontSize: 11, lineHeight: 17, fontFamily: FONTS.body, color: '#64748B' },
  secondaryBlock: {
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
  },
  secondaryBlockTitle: {
    fontSize: 10,
    fontFamily: FONTS.subtitle,
    color: '#8B93A1',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  secondaryBlockSummary: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: FONTS.body,
    color: '#64748B',
  },
  secondaryBlockLastField: {
    marginBottom: 0,
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  inlineHeaderCopy: {
    flex: 1,
  },
  inlineActionBtn: {
    minWidth: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
  },
  inlineActionBtnDisabled: {
    opacity: 0.55,
  },
  inlineActionText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontFamily: FONTS.subtitle,
  },
  workPhotoStrip: {
    gap: 12,
    paddingVertical: 2,
    paddingRight: 2,
  },
  workPhotoCard: {
    width: 154,
    height: 118,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    position: 'relative',
  },
  workPhotoImage: {
    width: '100%',
    height: '100%',
  },
  workPhotoRemoveBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
  workPhotoEmptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  workPhotoEmptyText: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    fontFamily: FONTS.body,
    color: '#64748B',
  },
  readonlyField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  readonlyText: { fontSize: 13, fontFamily: FONTS.body, color: '#64748B' },
  operationalBaseGroup: {
    zIndex: 100,
  },
  operationalBaseFieldWrap: {
    marginTop: 5,
    zIndex: 100,
  },
  operationalBaseStatusCard: {
    marginTop: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    padding: 12,
  },
  operationalBaseStatusCardOk: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  operationalBaseStatusCardPending: {
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  operationalBaseStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  operationalBaseStatusTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  operationalBaseStatusTitle: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: FONTS.subtitle,
    color: '#0F172A',
  },
  operationalBaseBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#E2E8F0',
  },
  operationalBaseBadgeOk: {
    backgroundColor: '#DCFCE7',
  },
  operationalBaseBadgePending: {
    backgroundColor: '#DBEAFE',
  },
  operationalBaseBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.subtitle,
    color: '#475569',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  operationalBaseBadgeTextOk: {
    color: '#166534',
  },
  operationalBaseBadgeTextPending: {
    color: '#1D4ED8',
  },
  operationalBaseStatusText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: FONTS.body,
    color: '#64748B',
  },
  operationalBaseStatusTextOk: {
    color: '#166534',
  },
  operationalBaseMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  operationalBaseMetaItem: {
    flexGrow: 1,
    minWidth: '45%',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  operationalBaseMetaLabel: {
    fontSize: 10,
    fontFamily: FONTS.subtitle,
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  operationalBaseMetaValue: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: FONTS.body,
    color: '#0F172A',
  },
  scheduleCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 10,
  },
  scheduleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  scheduleField: {
    flex: 1,
    gap: 6,
  },
  scheduleFieldLabel: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: FONTS.subtitle,
  },
  weekendCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  weekendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekendTitle: {
    fontSize: 12,
    fontFamily: FONTS.subtitle,
    color: COLORS.text,
  },
  scheduleSummary: {
    fontSize: 11,
    color: '#475569',
    fontFamily: FONTS.body,
  },
  saveButton: { ...FORM.button, marginTop: 8 },
  saveButtonText: FORM.buttonText,

  sectionTitle: { fontFamily: FONTS.title, fontSize: 16, color: COLORS.brand, marginBottom: 14 },
  imageSectionTitle: { fontFamily: FONTS.title, fontSize: 16, color: COLORS.brand, marginBottom: 10 },
  editorContent: { paddingBottom: 12 },
  saveError: { backgroundColor: '#FFF0E6', color: '#9A3412', borderColor: '#FED7AA', borderWidth: 1,
    borderRadius: 12, padding: 12, marginBottom: 12, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 19 },
  editProfileBtn: { ...FORM.button, marginVertical: 10 },
});
