import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { confirmAction } from '../../navigation/confirmAction';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import type { KnownTechnician } from '../../api/client';


import TechnicianLocationPicker, { type TechnicianLocationPickerResult } from '../../components/molecules/TechnicianLocationPicker';
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import { COLORS, FONTS, FORM } from '../../utils/theme';
import { useProjectOwner } from '../../projects/ProjectSession';
import { clientOperations, CLIENT_CATEGORIES, uploadClientRequestPhoto, type ClientRow } from '../../services/clientOperations';
import { clientReceipt } from '../../services/clientReceipts';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

const urgencyOptions = [
  { key: 'baja', label: 'Baja' },
  { key: 'media', label: 'Media' },
  { key: 'alta', label: 'Alta' },
] as const;

const modeOptions = [
  { key: 'marketplace', label: 'Marketplace' },
  { key: 'direct', label: 'Directa' },
] as const;

type PreferredWindowConfig = {
  weekdayEnabled: boolean;
  weekdayFrom: string;
  weekdayTo: string;
  saturdayEnabled: boolean;
  saturdayFrom: string;
  saturdayTo: string;
  sundayEnabled: boolean;
  sundayFrom: string;
  sundayTo: string;
};

type WorkPhotoDraft = {
  id: string;
  name: string;
  url?: string;
  localUri?: string;
  isUploading?: boolean;
  uploaded?: ClientRow;
};

const DEFAULT_PREFERRED_WINDOW: PreferredWindowConfig = {
  weekdayEnabled: true,
  weekdayFrom: '09:00',
  weekdayTo: '18:00',
  saturdayEnabled: false,
  saturdayFrom: '09:00',
  saturdayTo: '13:00',
  sundayEnabled: false,
  sundayFrom: '09:00',
  sundayTo: '13:00',
};

const ZERO_COORDINATE_EPSILON = 0.000001;
const WORK_PHOTO_MIN = 3;
const WORK_PHOTO_MAX = 8;

const hasValidCoordinates = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat)<=90 && Math.abs(lng)<=180 &&
  !(Math.abs(lat) <= ZERO_COORDINATE_EPSILON && Math.abs(lng) <= ZERO_COORDINATE_EPSILON);

const formatCoordinateValue = (value: number) => Number(value).toFixed(6);

const normalizeSearchValue = (value: string) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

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

const timeToMinutes = (time: string) => {
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return -1;
  const [hoursRaw, minutesRaw] = String(time || '').split(':');
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return -1;
  return hours * 60 + minutes;
};

const validatePreferredWindow = (config: PreferredWindowConfig) => {
  if (!config.weekdayEnabled && !config.saturdayEnabled && !config.sundayEnabled) {
    return 'Activa al menos un bloque horario disponible para la visita.';
  }
  if (config.weekdayEnabled) {
    const weekdayFrom = timeToMinutes(config.weekdayFrom);
    const weekdayTo = timeToMinutes(config.weekdayTo);
    if (weekdayFrom < 0 || weekdayTo < 0 || weekdayFrom >= weekdayTo) {
      return 'Revisa horario de Lunes a Viernes: Desde debe ser menor que Hasta.';
    }
  }
  if (config.saturdayEnabled) {
    const saturdayFrom = timeToMinutes(config.saturdayFrom);
    const saturdayTo = timeToMinutes(config.saturdayTo);
    if (saturdayFrom < 0 || saturdayTo < 0 || saturdayFrom >= saturdayTo) {
      return 'Revisa horario de Sabado: Desde debe ser menor que Hasta.';
    }
  }
  if (config.sundayEnabled) {
    const sundayFrom = timeToMinutes(config.sundayFrom);
    const sundayTo = timeToMinutes(config.sundayTo);
    if (sundayFrom < 0 || sundayTo < 0 || sundayFrom >= sundayTo) {
      return 'Revisa horario de Domingo: Desde debe ser menor que Hasta.';
    }
  }
  return '';
};

const formatPreferredWindow = (config: PreferredWindowConfig) => {
  const chunks: string[] = [];
  if (config.weekdayEnabled) chunks.push(`Lun a Vie ${config.weekdayFrom} - ${config.weekdayTo}`);
  if (config.saturdayEnabled) chunks.push(`Sab ${config.saturdayFrom} - ${config.saturdayTo}`);
  if (config.sundayEnabled) chunks.push(`Dom ${config.sundayFrom} - ${config.sundayTo}`);
  return chunks.length ? chunks.join(' | ') : 'Sin disponibilidad definida';
};

export default function ClientPublishScreen() {
  const { width } = useWindowDimensions();
  const navigation = useNavigation<any>();
  const [published, setPublished] = useState('');
  const owner=useProjectOwner(),alive=useRef(true),currentOwner=useRef(owner),busy=useRef(false),review=useRef(false),picking=useRef(false);
  currentOwner.current=owner;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const publication=clientReceipt(owner,'publish-request');
  const categoryCatalogLoading=false,categoryCatalogErrorRaw=null;
  const [knownTechnicians, setKnownTechnicians] = useState<KnownTechnician[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [address, setAddress] = useState('');
  const [workLocation, setWorkLocation] = useState<TechnicianLocationPickerResult | null>(null);
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [description, setDescription] = useState('');
  const [workPhotos, setWorkPhotos] = useState<WorkPhotoDraft[]>([]);
  const [preferredWindow, setPreferredWindow] = useState<PreferredWindowConfig>({ ...DEFAULT_PREFERRED_WINDOW });
  const [urgency, setUrgency] = useState<'baja' | 'media' | 'alta'>('media');
  const [mode, setMode] = useState<'marketplace' | 'direct'>('marketplace');
  const [selectedTechId, setSelectedTechId] = useState('');

  const [photoConsent,setPhotoConsent]=useState(false);
  const [formOwner,setFormOwner]=useState(owner);
  const locked=saving||Boolean(publication.get());
  const [warning, setWarning] = useState('');
  const [errorText, setErrorText] = useState('');
  const [categoryFocused, setCategoryFocused] = useState(false);
  const [locationResolving, setLocationResolving] = useState(false);
  const [lastConfirmedAddress, setLastConfirmedAddress] = useState('');
  const isCompactScreen = width < 390;

  const loadSupportData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setErrorText('');
    try {
      const payload = await clientOperations.requests(owner,'activas',1);
      if(!alive.current||currentOwner.current!==owner)return;
      setKnownTechnicians([]);
      setWarning('');
    } catch (error: any) {
      if(!alive.current||currentOwner.current!==owner)return;
      setErrorText(error?.message || 'No pudimos cargar datos de soporte.');
    } finally {
      if(alive.current&&currentOwner.current===owner){setLoading(false);setRefreshing(false)}
    }
  }, [owner]);

  useFocusEffect(
    useCallback(() => {
      loadSupportData();
    }, [loadSupportData])
  );

  const selectedTechnician =
    knownTechnicians.find((tech) => String(tech.id) === String(selectedTechId)) || null;
  const hasWorkCoordinates = Boolean(workLocation?.isValid && hasValidCoordinates(workLocation.lat, workLocation.lng));
  const hasPreciseWorkLocation = hasWorkCoordinates && workLocation?.precision === 'exact';
  const detectedCityFromAddress = useMemo(() => extractCityFromAddress(address), [address]);
  const mapReadiness = useMemo(() => {
    if (locationResolving) return 'Validando';
    if (hasPreciseWorkLocation) return 'Exacta';
    if (hasWorkCoordinates) return 'Aproximada';
    if (address.trim()) return 'Revisar';
    return 'Pendiente';
  }, [address, hasPreciseWorkLocation, hasWorkCoordinates, locationResolving]);
  const heroSubtitle = mode === 'direct'
    ? 'Prepara una solicitud directa con horario, direccion y tecnico objetivo.'
    : 'Completa los datos clave y deja que UrbanFix encuentre tecnicos para tu trabajo.';
  const publishHighlights = useMemo(
    () => [
      {
        key: 'mode',
        label: 'Modo',
        value: mode === 'direct' ? 'Directa' : 'Marketplace',
      },
      {
        key: 'urgency',
        label: 'Urgencia',
        value: urgency.charAt(0).toUpperCase() + urgency.slice(1),
      },
      {
        key: 'location',
        label: 'Ubicacion',
        value: mapReadiness,
      },
    ],
    [mapReadiness, mode, urgency]
  );
  const categoryOptions = useMemo(() => CLIENT_CATEGORIES, []);
  const normalizedCategorySearch = normalizeSearchValue(category);
  const filteredCategoryOptions = useMemo(() => {
    if (!categoryOptions.length) return [];
    if (!normalizedCategorySearch) return categoryOptions.slice(0, 8);
    return categoryOptions
      .filter((option) => normalizeSearchValue(option).includes(normalizedCategorySearch))
      .slice(0, 8);
  }, [categoryOptions, normalizedCategorySearch]);
  const hasExactCategoryMatch = useMemo(
    () => categoryOptions.some((option) => normalizeSearchValue(option) === normalizedCategorySearch),
    [categoryOptions, normalizedCategorySearch]
  );
  const categoryCatalogError = categoryOptions.length ? null : categoryCatalogErrorRaw;
  const showCategorySuggestions = categoryFocused && filteredCategoryOptions.length > 0;
  const showCategoryNoResults =
    categoryFocused && !!category.trim() && !filteredCategoryOptions.length && !categoryCatalogLoading && categoryOptions.length > 0;
  const uploadedWorkPhotoUrls = workPhotos.map(photo=>photo.uploaded?.file_uri).filter(Boolean);

  const handleWorkLocationQueryChange = (value: string) => {
    if(locked||!alive.current||currentOwner.current!==owner)return;
    const safeValue = String(value || '');
    setAddress(safeValue);

    if (!safeValue.trim()) {
      setWorkLocation(null);
      setLastConfirmedAddress('');
      return;
    }

    if (normalizeSearchValue(safeValue) !== normalizeSearchValue(lastConfirmedAddress)) {
      setWorkLocation(null);
    }
  };

  const handleWorkLocationSelect = (result: TechnicianLocationPickerResult | null) => {
    if(!result||locked||!alive.current||currentOwner.current!==owner)return;
    const safeAddress = result.displayName.trim();
    setAddress(safeAddress);
    setLastConfirmedAddress(safeAddress);
    setWorkLocation(result);
    if (result.city) setCity(result.city);
    if (result.province) setProvince(result.province);
  };

  const handleCityChange = (value: string) => {
    if (normalizeSearchValue(value) !== normalizeSearchValue(city)) setWorkLocation(null);
    setCity(value);
  };

  const handleProvinceChange = (value: string) => {
    if (normalizeSearchValue(value) !== normalizeSearchValue(province)) setWorkLocation(null);
    setProvince(value);
  };

  const handleSelectCategory = (option: string) => {
    if(locked)return;
    setCategory(option);
    setCategoryFocused(false);
  };

  const updateWorkPhoto = (id: string, patch: Partial<WorkPhotoDraft>) => {
    setWorkPhotos((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeWorkPhoto = (id: string) => {
    if(locked)return;
    setWorkPhotos((prev) => prev.filter((item) => item.id !== id));
  };

  const uploadPendingWorkPhotos = async () => {
    const photos:ClientRow[]=[];
    for(const photo of workPhotos){
      if(!alive.current||currentOwner.current!==owner)throw Error('La sesión cambió.');
      if(photo.uploaded){photos.push(photo.uploaded);continue}
      if(!photo.localUri)throw Error('Una foto no está disponible.');
      updateWorkPhoto(photo.id,{isUploading:true});
      try{const uploaded=await uploadClientRequestPhoto(owner,photo.localUri,photo.name);
        if(!alive.current||currentOwner.current!==owner)throw Error('La sesión cambió.');
        updateWorkPhoto(photo.id,{uploaded,isUploading:false});photos.push(uploaded);
      }catch(error){if(alive.current)updateWorkPhoto(photo.id,{isUploading:false});throw error}
    }
    return photos;
  };

  const handlePickWorkPhotos=async()=>{
    if(locked||picking.current)return;picking.current=true;
    try{const remaining=WORK_PHOTO_MAX-workPhotos.length;if(remaining<=0)throw Error('Podés agregar hasta 8 fotos.');
      const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();if(permission.status!=='granted')throw Error('Revisá el permiso de galería para adjuntar fotos.');
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:ImagePicker.MediaTypeOptions.Images,allowsMultipleSelection:true,quality:0.7,selectionLimit:remaining});
      if(result.canceled||!alive.current||currentOwner.current!==owner)return;
      const known=new Set(workPhotos.map(photo=>photo.localUri));const assets=(result.assets||[]).filter(asset=>!known.has(asset.uri)).slice(0,remaining);
      setWorkPhotos(previous=>[...previous,...assets.map((asset,index)=>({id:'photo-'+Date.now()+'-'+index,name:asset.fileName||'obra.jpg',localUri:asset.uri,isUploading:false}))].slice(0,WORK_PHOTO_MAX));
    }catch(error){if(alive.current&&currentOwner.current===owner)Alert.alert('Fotos del trabajo',error instanceof Error?error.message:'No pudimos abrir la galería.')}finally{picking.current=false}
  };

  const resetForm = () => {
    setTitle('');
    setCategory('');
    setCategoryFocused(false);
    setAddress('');
    setWorkLocation(null);
    setCity('');
    setProvince('');
    setDescription('');
    setWorkPhotos([]);
    setPreferredWindow({ ...DEFAULT_PREFERRED_WINDOW });
    setUrgency('media');
    setMode('marketplace');
    setSelectedTechId('');
    setLocationResolving(false);
    setLastConfirmedAddress('');
  };
  useEffect(()=>{if(formOwner!==owner){resetForm();setPhotoConsent(false);setErrorText('');setPublished('');setKnownTechnicians([]);setFormOwner(owner)}},[owner,formOwner]);

  const handlePreferredTimeChange = (
    key: 'weekdayFrom' | 'weekdayTo' | 'saturdayFrom' | 'saturdayTo' | 'sundayFrom' | 'sundayTo',
    rawValue: string
  ) => {
    const sanitized = String(rawValue || '')
      .replace(/[^\d:]/g, '')
      .slice(0, 5);
    setPreferredWindow((prev) => ({ ...prev, [key]: sanitized }));
  };

  const finalizePreferredTime = (
    key: 'weekdayFrom' | 'weekdayTo' | 'saturdayFrom' | 'saturdayTo' | 'sundayFrom' | 'sundayTo'
  ) => {
    setPreferredWindow((prev) => ({
      ...prev,
      [key]: normalizeTimeValue(prev[key], DEFAULT_PREFERRED_WINDOW[key]),
    }));
  };

  const performSubmit=async()=>{
    if(busy.current||!alive.current||currentOwner.current!==owner)return;busy.current=true;setSaving(true);setErrorText('');
    try{let data=publication.get()?.payload;
      if(!data){
        if(!title.trim()||!category.trim()||!address.trim()||!city.trim()||!province.trim()||!description.trim())throw Error('Completá título, oficio, dirección, localidad, provincia y descripción.');
        if(title.trim().length>120||description.trim().length>4000||address.trim().length>240||city.trim().length>120||province.trim().length>120)throw Error('Revisá la extensión de título, descripción y dirección.');
        if(workPhotos.length<3||workPhotos.length>8)throw Error('Adjuntá entre 3 y 8 fotos del trabajo.');
        if(!photoConsent)throw Error('Confirmá el permiso para compartir estas fotos con los profesionales del pedido.');
        if(!hasExactCategoryMatch)throw Error('Elegí un oficio de la lista.');
        if(locationResolving)throw Error('Esperá a que termine la consulta de dirección.');
        const scheduleError=validatePreferredWindow(preferredWindow);if(scheduleError)throw Error(scheduleError);
        const target=mode==='direct'?await clientOperations.resolve(owner,selectedTechId.trim()):null;
        await clientOperations.requests(owner,'activas',1);
        const photos=await uploadPendingWorkPhotos();
        data={title:title.trim(),category:category.trim(),address:address.trim(),city:city.trim(),province:province.trim(),description:description.trim(),urgency,preferred_window:formatPreferredWindow(preferredWindow),mode,radius_km:20,photo_consent:true,photos,...(workLocation && hasPreciseWorkLocation?{location_lat:workLocation.lat,location_lng:workLocation.lng}:{}),...(mode==='direct'?{target_technician:target?.selector||selectedTechId.trim()}:{})};
      }
      if(!alive.current||currentOwner.current!==owner)return;
      const result=await publication.send(data,(id,saved)=>clientOperations.create(owner,{...saved,creation_id:id}));
      if(!alive.current||currentOwner.current!==owner)return;resetForm();setPhotoConsent(false);
      setPublished(result.matching_pending ? 'Solicitud registrada. La búsqueda de profesionales sigue pendiente.' : 'Solicitud registrada.');
    }catch(error){if(alive.current&&currentOwner.current===owner)setErrorText(error instanceof Error?error.message:'No pudimos confirmar la publicación. Reintentá los mismos datos.')}
    finally{busy.current=false;if(alive.current)setSaving(false)}
  };
  const handleSubmit=()=>{
    if(busy.current||review.current)return;review.current=true;setPublished('');
    confirmAction('Revisar solicitud',String(publication.get()?.payload.title||title||'Nuevo pedido')+'\n'+String(publication.get()?.payload.city||city)+'\nLas fotos se comparten de forma privada con los profesionales habilitados.',
      ()=>{review.current=false;return performSubmit()}, { label:publication.get()?'Reintentar publicación':'Confirmar publicación', cancel:()=>{review.current=false} });
  };

  return (
    <View style={styles.container}>
      <ScreenHeader />
      {loading || formOwner !== owner ? <ScreenTitle title="Publicar solicitud" subtitle="Cliente UrbanFix" inset /> : null}

      {loading || formOwner!==owner ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando formulario...</Text>
        </View>
      ) : (
        <BrandScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadSupportData(true)} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <ScreenTitle title="Publicar solicitud" subtitle="Cliente UrbanFix" />
          <View pointerEvents={locked?'none':'auto'}>
          <View style={styles.heroCard}>
            <View style={styles.heroGlowPrimary} />
            <View style={styles.heroGlowSecondary} />

            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>Nueva solicitud</Text>
              <Text style={styles.heroTitle}>Publica tu trabajo con mas contexto</Text>
              <Text style={styles.heroText}>{heroSubtitle}</Text>
            </View>

            <View style={[styles.heroHighlights, isCompactScreen && styles.heroHighlightsCompact]}>
              {publishHighlights.map((item) => (
                <View key={item.key} style={styles.heroHighlightCard}>
                  <Text style={styles.heroHighlightLabel}>{item.label}</Text>
                  <Text style={styles.heroHighlightValue}>{item.value}</Text>
                </View>
              ))}
            </View>
          </View>

          {!!warning && (
            <View style={styles.noticeCard}>
              <Ionicons name="alert-circle-outline" size={16} color="#92400E" />
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          )}
          {!!errorText && (
            <View style={[styles.noticeCard, styles.noticeCardError]}>
              <Ionicons name="warning-outline" size={16} color="#991B1B" />
              <Text style={styles.errorText}>{errorText}</Text>
            </View>
          )}

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionEyebrow}>Paso 1</Text>
                <Text style={styles.cardTitle}>Datos del trabajo</Text>
              </View>
              <View style={styles.sectionPill}>
                <Text style={styles.sectionPillText}>Base</Text>
              </View>
            </View>
            <TextInput editable={!locked}
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Titulo (ej: Perdida en bano)"
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.categoryFieldWrap}>
              <TextInput editable={!locked}
                style={styles.input}
                value={category}
                onChangeText={setCategory}
                onFocus={() => setCategoryFocused(true)}
                onBlur={() => setTimeout(() => setCategoryFocused(false), 120)}
                placeholder="Rubro"
                placeholderTextColor="#94A3B8"
              />
              <View style={styles.categoryHintRow}>
                <Ionicons
                  name={categoryCatalogError ? 'warning-outline' : 'search-outline'}
                  size={14}
                  color={categoryCatalogError ? '#991B1B' : '#64748B'}
                />
                <Text style={[styles.categoryHintText, categoryCatalogError && styles.categoryHintTextError]}>
                  {categoryCatalogError
                    ? 'No pudimos cargar rubros disponibles. Actualiza para reintentar.'
                    : categoryCatalogLoading
                      ? 'Cargando rubros disponibles...'
                      : 'Escribe para buscar y selecciona un rubro existente.'}
                </Text>
              </View>
              {showCategorySuggestions && (
                <View style={styles.categorySuggestionsCard}>
                  <ScrollView nestedScrollEnabled style={styles.categorySuggestionsScroll}>
                    {filteredCategoryOptions.map((option) => {
                      const selected = normalizeSearchValue(option) === normalizedCategorySearch;
                      return (
                        <TouchableOpacity
                          key={option}
                          activeOpacity={0.9}
                          onPress={() => handleSelectCategory(option)}
                          style={[styles.categoryOptionRow, selected && styles.categoryOptionRowActive]}
                        >
                          <Text style={[styles.categoryOptionText, selected && styles.categoryOptionTextActive]}>{option}</Text>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'chevron-forward'}
                            size={16}
                            color={selected ? '#EA580C' : '#94A3B8'}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
              {showCategoryNoResults && (
                <View style={styles.categoryEmptyState}>
                  <Ionicons name="information-circle-outline" size={14} color="#92400E" />
                  <Text style={styles.categoryEmptyText}>No encontramos ese rubro. Elige una opcion existente.</Text>
                </View>
              )}
            </View>
            <Text style={styles.fieldLabel}>Ciudad y provincia de la obra</Text>
            <TextInput editable={!locked}
              style={styles.input}
              value={city}
              onChangeText={handleCityChange}
              placeholder="Ciudad de la obra"
              placeholderTextColor="#94A3B8"
            />
            <TextInput editable={!locked} accessibilityLabel="Provincia de la obra" value={province} onChangeText={handleProvinceChange} style={styles.input} placeholder="Provincia" maxLength={120}/>
            <Text style={styles.fieldHelper}>La localidad y la provincia ayudan a distinguir calles con el mismo nombre.</Text>
            <View style={styles.locationFieldWrap}>
              <Text style={styles.fieldLabel}>Dirección de la obra</Text>
              <TechnicianLocationPicker
                key={owner}
                value={workLocation}
                query={address}
                onChange={handleWorkLocationSelect}
                onQueryChange={handleWorkLocationQueryChange}
                onLoadingChange={setLocationResolving}
                locality={city}
                province={province}
                purpose="work"
                disabled={locked}
                placeholder="Calle y altura de la obra"
              />
            </View>
            <View
              style={[
                styles.locationHintCard,
                hasPreciseWorkLocation && styles.locationHintCardOk,
                locationResolving && styles.locationHintCardPending,
              ]}
            >
              <Ionicons
                name={
                  locationResolving
                    ? 'sync-outline'
                    : hasPreciseWorkLocation
                      ? 'checkmark-circle-outline'
                      : 'information-circle-outline'
                }
                size={15}
                color={locationResolving ? '#1D4ED8' : hasPreciseWorkLocation ? '#166534' : '#64748B'}
              />
              <Text style={[styles.locationHint, hasPreciseWorkLocation && styles.locationHintOk]}>
                {locationResolving
                  ? 'Validando coordenadas de la direccion para el mapa operativo.'
                  : hasPreciseWorkLocation
                    ? 'Ubicacion exacta confirmada y lista para matching en mapa tecnico.'
                    : hasWorkCoordinates
                      ? 'Abrí el mapa para confirmar el punto sugerido.'
                      : 'Podés elegir el punto en el mapa o usar el GPS si estás en la obra.'}
              </Text>
            </View>
            <View style={styles.mapAuditCard}>
              <View style={styles.mapAuditHeader}>
                <View style={styles.mapAuditTitleRow}>
                  <Ionicons name="map-outline" size={16} color="#0F172A" />
                  <Text style={styles.mapAuditTitle}>Mapa operativo</Text>
                </View>
                <View
                  style={[
                    styles.mapAuditBadge,
                    hasPreciseWorkLocation && styles.mapAuditBadgeOk,
                    locationResolving && styles.mapAuditBadgePending,
                  ]}
                >
                  <Text
                    style={[
                      styles.mapAuditBadgeText,
                      hasPreciseWorkLocation && styles.mapAuditBadgeTextOk,
                      locationResolving && styles.mapAuditBadgeTextPending,
                    ]}
                  >
                    {mapReadiness}
                  </Text>
                </View>
              </View>
              <View style={styles.mapAuditGrid}>
                <View style={styles.mapAuditItem}>
                  <Text style={styles.mapAuditLabel}>Direccion</Text>
                  <Text style={styles.mapAuditValue}>{address.trim() || 'Pendiente de confirmar'}</Text>
                </View>
                <View style={styles.mapAuditItem}>
                  <Text style={styles.mapAuditLabel}>Ciudad operativa</Text>
                  <Text style={styles.mapAuditValue}>{city.trim() || detectedCityFromAddress || 'Pendiente de definir'}</Text>
                </View>
                <View style={styles.mapAuditItem}>
                  <Text style={styles.mapAuditLabel}>Coordenadas</Text>
                  <Text style={styles.mapAuditValue}>
                    {hasWorkCoordinates && workLocation
                      ? `${formatCoordinateValue(workLocation.lat)}, ${formatCoordinateValue(workLocation.lng)}`
                      : 'Se resolveran con la direccion'}
                  </Text>
                </View>
              </View>
              <Text style={styles.mapAuditHint}>
                Los tecnicos veran esta ubicacion en su mapa operativo. Cuanto mas exacta sea la direccion, mejor sera el matching.
              </Text>
            </View>
            <TextInput editable={!locked}
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Describe el trabajo a resolver"
              placeholderTextColor="#94A3B8"
              multiline
            />
            <View style={styles.photoCard}>
              <View style={styles.photoHeader}>
                <View style={styles.photoTitleWrap}>
                  <Text style={styles.photoTitle}>Fotos del trabajo</Text>
                  <Text style={styles.photoHint}>
                    Minimo {WORK_PHOTO_MIN}. Estas imagenes las veran los tecnicos antes de postularse o cotizar.
                  </Text>
                </View>
                <View style={styles.photoCounterPill}>
                  <Text style={styles.photoCounterText}>
                    {workPhotos.length}/{WORK_PHOTO_MAX}
                  </Text>
                </View>
              </View>

              <View style={styles.photoGrid}>
                <TouchableOpacity style={styles.addPhotoCard} onPress={handlePickWorkPhotos} activeOpacity={0.9}>
                  <Ionicons name="images-outline" size={22} color="#EA580C" />
                  <Text style={styles.addPhotoTitle}>Agregar fotos</Text>
                  <Text style={styles.addPhotoText}>Sube imagenes claras de la obra</Text>
                </TouchableOpacity>

                {workPhotos.map((photo) => (
                  <View key={photo.id} style={styles.photoPreviewCard}>
                    <Image source={{ uri: photo.url || photo.localUri }} style={styles.photoPreviewImage} />
                    <TouchableOpacity
                      style={styles.photoRemoveBtn}
                      onPress={() => removeWorkPhoto(photo.id)}
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                    </TouchableOpacity>
                    {!!photo.isUploading && (
                      <View style={styles.photoUploadingMask}>
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      </View>
                    )}
                  </View>
                ))}
              </View>

              <Text style={styles.photoFooter}>
                {workPhotos.length >= WORK_PHOTO_MIN
                  ? 'Cobertura visual suficiente para publicar la solicitud.'
                  : `Faltan ${WORK_PHOTO_MIN - workPhotos.length} foto(s) para habilitar la publicacion.`}
              </Text>
              <Text style={styles.fieldHelper}>Autorizo compartir estas fotos de forma privada con los profesionales habilitados para responder este pedido. Tengo permiso para usarlas y no incluyen documentos ni datos personales de terceros.</Text>
              <Switch disabled={locked} accessibilityLabel="Autorizo las fotos del pedido" value={photoConsent} onValueChange={setPhotoConsent}/>
            </View>
            <View style={styles.scheduleCard}>
              <View style={styles.scheduleHeader}>
                <Text style={styles.scheduleTitle}>Horario preferido</Text>
                <Text style={styles.scheduleSummaryTag}>Flexible</Text>
              </View>
              <View style={styles.weekendCard}>
                <View style={styles.weekendHeader}>
                  <Text style={styles.weekendTitle}>Lun a Vie</Text>
                  <Switch disabled={locked}
                    value={preferredWindow.weekdayEnabled}
                    onValueChange={(value) => setPreferredWindow((prev) => ({ ...prev, weekdayEnabled: value }))}
                    trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                    thumbColor={preferredWindow.weekdayEnabled ? '#EA580C' : '#F8FAFC'}
                  />
                </View>
                {preferredWindow.weekdayEnabled && (
                  <View style={styles.scheduleRow}>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Desde</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.weekdayFrom}
                        onChangeText={(value) => handlePreferredTimeChange('weekdayFrom', value)}
                        onBlur={() => finalizePreferredTime('weekdayFrom')}
                        placeholder="09:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Hasta</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.weekdayTo}
                        onChangeText={(value) => handlePreferredTimeChange('weekdayTo', value)}
                        onBlur={() => finalizePreferredTime('weekdayTo')}
                        placeholder="18:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.weekendCard}>
                <View style={styles.weekendHeader}>
                  <Text style={styles.weekendTitle}>Sabado (opcional)</Text>
                  <Switch disabled={locked}
                    value={preferredWindow.saturdayEnabled}
                    onValueChange={(value) => setPreferredWindow((prev) => ({ ...prev, saturdayEnabled: value }))}
                    trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                    thumbColor={preferredWindow.saturdayEnabled ? '#EA580C' : '#F8FAFC'}
                  />
                </View>
                {preferredWindow.saturdayEnabled && (
                  <View style={styles.scheduleRow}>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Desde</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.saturdayFrom}
                        onChangeText={(value) => handlePreferredTimeChange('saturdayFrom', value)}
                        onBlur={() => finalizePreferredTime('saturdayFrom')}
                        placeholder="09:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Hasta</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.saturdayTo}
                        onChangeText={(value) => handlePreferredTimeChange('saturdayTo', value)}
                        onBlur={() => finalizePreferredTime('saturdayTo')}
                        placeholder="13:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.weekendCard}>
                <View style={styles.weekendHeader}>
                  <Text style={styles.weekendTitle}>Domingo (opcional)</Text>
                  <Switch disabled={locked}
                    value={preferredWindow.sundayEnabled}
                    onValueChange={(value) => setPreferredWindow((prev) => ({ ...prev, sundayEnabled: value }))}
                    trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                    thumbColor={preferredWindow.sundayEnabled ? '#EA580C' : '#F8FAFC'}
                  />
                </View>
                {preferredWindow.sundayEnabled && (
                  <View style={styles.scheduleRow}>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Desde</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.sundayFrom}
                        onChangeText={(value) => handlePreferredTimeChange('sundayFrom', value)}
                        onBlur={() => finalizePreferredTime('sundayFrom')}
                        placeholder="09:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.scheduleField}>
                      <Text style={styles.scheduleFieldLabel}>Hasta</Text>
                      <TextInput editable={!locked}
                        style={styles.input}
                        value={preferredWindow.sundayTo}
                        onChangeText={(value) => handlePreferredTimeChange('sundayTo', value)}
                        onBlur={() => finalizePreferredTime('sundayTo')}
                        placeholder="13:00"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>
                )}
              </View>

              <Text style={styles.scheduleSummary}>Resumen: {formatPreferredWindow(preferredWindow)}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionEyebrow}>Paso 2</Text>
                <Text style={styles.cardTitle}>Urgencia</Text>
              </View>
            </View>
            <View style={styles.chipRow}>
              {urgencyOptions.map((option) => {
                const selected = urgency === option.key;
                return (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => setUrgency(option.key)}
                    style={[styles.chip, selected && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextActive]}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionEyebrow}>Paso 3</Text>
                <Text style={styles.cardTitle}>Modo de asignacion</Text>
              </View>
            </View>
            <View style={styles.chipRow}>
              {modeOptions.map((option) => {
                const selected = mode === option.key;
                return (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => setMode(option.key)}
                    style={[styles.chip, selected && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextActive]}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.modeHint}>
              {mode === 'marketplace'
                ? 'UrbanFix buscara tecnicos cercanos para tu solicitud usando la ubicacion de la obra.'
                : 'La solicitud ira primero al tecnico seleccionado.'}
            </Text>

            {mode === 'direct' && (
              <View style={styles.techList}>
                <Text style={styles.techTitle}>Profesional destino</Text>
                <TextInput editable={!locked} accessibilityLabel="Identificador del profesional" value={selectedTechId} onChangeText={setSelectedTechId} style={styles.input} placeholder="Identificador o enlace corto del profesional" autoCapitalize="none"/>
                {knownTechnicians.length === 0 && (
                  <Text style={styles.techEmpty}>
                    El profesional se valida con el servicio antes de enviar el pedido directo.
                  </Text>
                )}
                {knownTechnicians.map((tech) => {
                  const selected = selectedTechId === tech.id;
                  return (
                    <TouchableOpacity
                      key={tech.id}
                      onPress={() => setSelectedTechId(tech.id)}
                      style={[styles.techItem, selected && styles.techItemActive]}
                    >
                      <Text style={[styles.techName, selected && styles.techNameActive]}>{tech.name}</Text>
                      <Text style={[styles.techInfo, selected && styles.techInfoActive]}>
                        {tech.phone}
                        {tech.specialty ? ` - ${tech.specialty}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          </View>
          {published && formOwner === owner ? <View>
            <Text accessibilityLiveRegion="polite" style={styles.fieldHelper}>{published}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver mis pedidos" style={styles.publishBtn}
              onPress={()=>navigation.navigate('Solicitudes')}><Text style={styles.publishBtnText}>Ver mis pedidos</Text></TouchableOpacity>
          </View> : null}
          {!!publication.get()&&<Text accessibilityRole="alert" style={styles.fieldHelper}>Hay una publicación pendiente de confirmación: {publication.get()?.payload.title}. Reintentá los mismos datos o consultá Mis pedidos; no se crea un identificador nuevo.</Text>}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={publication.get()?'Reintentar publicación':'Revisar y publicar solicitud'} style={styles.publishBtn} disabled={saving} onPress={handleSubmit}>
            {saving ? (
              <ActivityIndicator color={COLORS.text} />
            ) : (
              <Text style={styles.publishBtnText}>Publicar solicitud</Text>
            )}
          </TouchableOpacity>
        </BrandScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: FONTS.body, color: COLORS.textSecondary },
  content: { padding: 16, gap: 14, paddingBottom: 30 },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 18,
    gap: 14,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  heroGlowPrimary: {
    position: 'absolute',
    top: -42,
    right: -24,
    width: 164,
    height: 164,
    borderRadius: 82,
    backgroundColor: 'rgba(249, 115, 22, 0.18)',
  },
  heroGlowSecondary: {
    position: 'absolute',
    bottom: -56,
    left: -28,
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: 'rgba(250, 204, 21, 0.12)',
  },
  heroCopy: { gap: 8 },
  heroEyebrow: { fontFamily: FONTS.subtitle, color: '#FCD34D', fontSize: 10, letterSpacing: 1.3 },
  heroTitle: { fontFamily: FONTS.title, color: '#FFFFFF', fontSize: 22, lineHeight: 28 },
  heroText: { fontFamily: FONTS.body, color: '#CBD5E1', fontSize: 13, lineHeight: 20, maxWidth: '92%' },
  heroHighlights: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  heroHighlightsCompact: {
    flexDirection: 'column',
  },
  heroHighlightCard: {
    flexGrow: 1,
    minWidth: 96,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    gap: 4,
  },
  heroHighlightLabel: {
    fontFamily: FONTS.body,
    color: '#94A3B8',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroHighlightValue: {
    fontFamily: FONTS.subtitle,
    color: '#F8FAFC',
    fontSize: 13,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noticeCardError: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  warningText: {
    color: '#92400E',
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  errorText: {
    color: '#991B1B',
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionCopy: { flex: 1, gap: 3 },
  sectionEyebrow: {
    fontFamily: FONTS.subtitle,
    color: '#EA580C',
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  sectionPillText: {
    fontFamily: FONTS.subtitle,
    color: '#C2410C',
    fontSize: 11,
  },
  cardTitle: { fontFamily: FONTS.subtitle, color: COLORS.text, fontSize: 18, marginBottom: 2 },
  fieldLabel: {
    fontFamily: FONTS.subtitle,
    fontSize: 12,
    color: '#334155',
    marginBottom: 2,
  },
  fieldHelper: {
    marginTop: -4,
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  input: FORM.input,
  categoryFieldWrap: {
    zIndex: 80,
    gap: 8,
    overflow: 'visible',
  },
  categoryHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -2,
    paddingHorizontal: 2,
  },
  categoryHintText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#64748B',
    flex: 1,
    lineHeight: 18,
  },
  categoryHintTextError: {
    color: '#991B1B',
  },
  categorySuggestionsCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
    maxHeight: 220,
  },
  categorySuggestionsScroll: {
    maxHeight: 220,
  },
  categoryOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  categoryOptionRowActive: {
    backgroundColor: '#FFF7ED',
  },
  categoryOptionText: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.text,
    flex: 1,
  },
  categoryOptionTextActive: {
    color: '#9A3412',
    fontFamily: FONTS.subtitle,
  },
  categoryEmptyState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  categoryEmptyText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 18,
    flex: 1,
  },
  locationFieldWrap: {
    zIndex: 50,
    overflow: 'visible',
  },
  locationHintCard: {
    marginTop: -4,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationHintCardOk: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  locationHintCardPending: {
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  locationHint: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#64748B',
    flex: 1,
    lineHeight: 18,
  },
  locationHintOk: { color: '#166534' },
  mapAuditCard: {
    borderWidth: 1,
    borderColor: '#DCE7F5',
    borderRadius: 16,
    backgroundColor: '#F8FBFF',
    padding: 14,
    gap: 12,
  },
  mapAuditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mapAuditTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  mapAuditTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 14,
    color: '#0F172A',
  },
  mapAuditBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  mapAuditBadgeOk: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  mapAuditBadgePending: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  mapAuditBadgeText: {
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#C2410C',
  },
  mapAuditBadgeTextOk: {
    color: '#166534',
  },
  mapAuditBadgeTextPending: {
    color: '#1D4ED8',
  },
  mapAuditGrid: {
    gap: 10,
  },
  mapAuditItem: {
    gap: 4,
  },
  mapAuditLabel: {
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  mapAuditValue: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 19,
  },
  mapAuditHint: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  photoCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#FFFDF8',
    padding: 12,
    gap: 10,
  },
  photoHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  photoTitleWrap: {
    flex: 1,
    gap: 4,
  },
  photoTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 14,
    color: '#0F172A',
  },
  photoHint: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  photoCounterPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  photoCounterText: {
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#C2410C',
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  addPhotoCard: {
    width: 104,
    height: 104,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  addPhotoTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 12,
    color: '#9A3412',
    textAlign: 'center',
  },
  addPhotoText: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: '#C2410C',
    textAlign: 'center',
    lineHeight: 15,
  },
  photoPreviewCard: {
    width: 104,
    height: 104,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  photoPreviewImage: {
    width: '100%',
    height: '100%',
  },
  photoRemoveBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoUploadingMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFooter: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  scheduleCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    padding: 12,
    gap: 10,
  },
  scheduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  scheduleTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 14,
    color: COLORS.text,
  },
  scheduleSummaryTag: {
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#475569',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#FFFFFF',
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
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#64748B',
  },
  weekendCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    padding: 10,
    gap: 8,
  },
  weekendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekendTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 12,
    color: COLORS.text,
  },
  scheduleSummary: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: '#475569',
  },
  textArea: { minHeight: 90, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFF7ED',
  },
  chipText: { fontFamily: FONTS.subtitle, fontSize: 12, color: '#475569' },
  chipTextActive: { color: '#9A3412' },
  modeHint: {
    marginTop: -2,
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 18,
    color: '#64748B',
  },
  techList: { gap: 8, marginTop: 4 },
  techTitle: { fontFamily: FONTS.subtitle, color: COLORS.text, fontSize: 13 },
  techEmpty: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  techItem: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  techItemActive: {
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  techName: { fontFamily: FONTS.subtitle, color: COLORS.text, fontSize: 13 },
  techNameActive: { color: '#1D4ED8' },
  techInfo: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  techInfoActive: { color: '#1E3A8A' },
  publishBtn: FORM.button,
  publishBtnText: FORM.buttonText,
});
