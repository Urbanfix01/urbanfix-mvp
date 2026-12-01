import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MapView, { Circle, Marker, type Region } from 'react-native-maps';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LocationAutocomplete, type LocationData } from './LocationAutocomplete';
import { isExpoGoRuntime } from '../../utils/runtime';
import { HeaderIconButton, ScreenHeader } from './ScreenHeader';
import { ScreenTitle } from './ScreenTitle';
import { BrandScreenScrollProvider } from '../../navigation/BrandScreenScroll';
import { locateProject } from '../../projects/projectLocation';
import { mapCoordinate, DEFAULT_MAP_REGION } from '../../utils/mapGeometry';
import type { TechnicianLocationPickerProps } from './TechnicianLocationPicker';

export type { TechnicianLocationPickerResult } from './TechnicianLocationPicker';

const ARGENTINA_BOUNDS = { minLat: -55.2, maxLat: -21.7, minLng: -73.7, maxLng: -53.6 };
type Point = { lat: number; lng: number };

function validPoint(lat: number, lng: number, country: string): Point | null {
  const point = mapCoordinate(lat, lng);
  if (!point) return null;
  if (country.trim().toLowerCase() !== 'argentina') return point;
  return lat >= ARGENTINA_BOUNDS.minLat && lat <= ARGENTINA_BOUNDS.maxLat &&
    lng >= ARGENTINA_BOUNDS.minLng && lng <= ARGENTINA_BOUNDS.maxLng ? point : null;
}

const regionFor = ({ lat, lng }: Point): Region => ({
  latitude: lat, longitude: lng, latitudeDelta: 0.045, longitudeDelta: 0.045,
});

export default function TechnicianLocationPicker({
  value, onChange, query, onQueryChange, onLoadingChange,
  placeholder = 'Calle, altura, localidad y provincia',
  coverageRadiusKm = 20, countryHint = 'Argentina', disabled = false,
  locality, province, purpose = 'coverage',
}: TechnicianLocationPickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Point | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const map = useRef<MapView>(null);
  const locationEpoch = useRef(0);
  const gpsPending = useRef(false);

  const config = Constants.expoConfig;
  const hasAndroidKey = Boolean(config?.extra?.hasGoogleMapsAndroidKey ||
    config?.android?.config?.googleMaps?.apiKey ||
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ||
    (Constants as any)?.manifest2?.extra?.expoClient?.android?.config?.googleMaps?.apiKey);
  const canRenderMap = Platform.OS !== 'android' || isExpoGoRuntime() || hasAndroidKey;
  const currentPoint = value?.isValid ? validPoint(value.lat, value.lng, countryHint) : null;
  const confirmed = Boolean(currentPoint && value?.precision === 'exact');
  const isWork = purpose === 'work';

  const cancelGps = () => {
    locationEpoch.current++;
    gpsPending.current = false;
    setLocating(false);
  };

  useEffect(() => () => { locationEpoch.current++; }, []);
  useEffect(() => {
    if (!disabled) return;
    cancelGps();
    setOpen(false);
  }, [disabled]);

  const openPicker = () => {
    if (disabled) return;
    setDraft(currentPoint);
    setMapReady(false);
    setError('');
    setOpen(true);
  };

  const closePicker = () => {
    cancelGps();
    setOpen(false);
  };

  const choosePoint = (lat: number, lng: number) => {
    if (disabled) return;
    cancelGps();
    const point = validPoint(lat, lng, countryHint);
    if (!point) {
      setError(`Elegí un punto válido dentro de ${countryHint}.`);
      return;
    }
    setDraft(point);
    setError('');
  };

  const useGps = async () => {
    if (disabled || gpsPending.current) return;
    const attempt = ++locationEpoch.current;
    gpsPending.current = true;
    setLocating(true);
    setError('');
    try {
      const location = await locateProject(() => locationEpoch.current === attempt);
      if (locationEpoch.current !== attempt) return;
      const point = validPoint(location.lat, location.lng, countryHint);
      if (!point) {
        setError(`Tu ubicación actual está fuera del área de trabajo de ${countryHint}.`);
        return;
      }
      setDraft(point);
      map.current?.animateToRegion?.(regionFor(point), 250);
    } catch (failure) {
      if (locationEpoch.current === attempt) setError(failure instanceof Error ? failure.message : 'No pudimos obtener tu ubicación.');
    } finally {
      if (locationEpoch.current === attempt) cancelGps();
    }
  };

  const confirm = () => {
    if (!draft || disabled || gpsPending.current || !validPoint(draft.lat, draft.lng, countryHint)) return;
    onChange({
      ...draft, displayName: (query || value?.displayName || '').trim(),
      isValid: true, precision: 'exact',
      city: value?.city || locality,
      province: value?.province || province,
    });
    closePicker();
  };

  const selectAddress = (data: LocationData) => {
    const point = validPoint(data.lat, data.lng, countryHint);
    onQueryChange?.(data.address);
    onChange({
      lat: point?.lat ?? 0, lng: point?.lng ?? 0, isValid: Boolean(point),
      displayName: data.address, precision: data.precision ?? 'approx',
      city: data.city || locality, province: data.province || province,
    });
  };

  return (
    <View style={styles.container}>
      <LocationAutocomplete
        initialValue={query}
        onLocationSelect={selectAddress}
        onQueryChange={onQueryChange}
        onLoadingChange={onLoadingChange}
        placeholder={placeholder}
        locality={locality}
        province={province}
        disabled={disabled}
      />
      <View style={styles.card}>
        <View style={styles.heading}>
          <Ionicons name="map-outline" size={18} color="#21002f" />
          <Text style={styles.title}>Ubicación en el mapa</Text>
          <Text style={styles.badge}>{confirmed ? 'Confirmada' : currentPoint ? 'Aproximada' : 'Pendiente'}</Text>
        </View>
        <Text style={styles.hint}>{isWork
          ? 'Confirmá el punto de la obra para ubicar la solicitud.'
          : `Confirmá tu base de trabajo y tu cobertura de ${coverageRadiusKm} km. Tu zona pública es aproximada.`}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={openPicker}
          disabled={disabled || !canRenderMap}
          style={[styles.openMap, (disabled || !canRenderMap) && styles.disabled]}
        >
          <Ionicons name="pin-outline" size={18} color="#fff" />
          <Text style={styles.openText}>{confirmed ? 'Volver a abrir mapa' : 'Elegir punto en el mapa'}</Text>
        </TouchableOpacity>
        {!canRenderMap && (
          <TouchableOpacity accessibilityRole="button" style={styles.secondary} onPress={openPicker} disabled={disabled}>
            <Text style={styles.secondaryText}>Continuar con GPS</Text>
          </TouchableOpacity>
        )}
      </View>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={closePicker}>
        <BrandScreenScrollProvider>
          <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.modal} accessibilityViewIsModal>
            <ScreenHeader onDark rightAction={<HeaderIconButton name="close" label="Cerrar mapa" onPress={closePicker} />} />
            <ScreenTitle title="Confirmá tu punto exacto" subtitle={isWork ? 'Elegí la ubicación de la obra.' : 'Elegí tu base de trabajo.'} inset onDark />
            <View style={styles.modalBody}>
              {open && canRenderMap ? (
                <View style={styles.mapWrap}>
                  <MapView
                    ref={map}
                    style={StyleSheet.absoluteFill}
                    initialRegion={draft ? regionFor(draft) : DEFAULT_MAP_REGION}
                    onPress={({ nativeEvent }) => choosePoint(nativeEvent.coordinate.latitude, nativeEvent.coordinate.longitude)}
                    onMapReady={() => setMapReady(true)}
                    rotateEnabled={false}
                    pitchEnabled={false}
                  >
                    {draft && (
                      <>
                        <Marker
                          coordinate={{ latitude: draft.lat, longitude: draft.lng }}
                          draggable={!disabled}
                          title={isWork ? 'Punto de la obra' : 'Base operativa'}
                          onDragEnd={({ nativeEvent }) => choosePoint(nativeEvent.coordinate.latitude, nativeEvent.coordinate.longitude)}
                        />
                        {!isWork && <Circle center={{ latitude: draft.lat, longitude: draft.lng }} radius={Math.max(1, coverageRadiusKm) * 1000} strokeColor="rgba(37,99,235,0.75)" fillColor="rgba(96,165,250,0.18)" />}
                      </>
                    )}
                  </MapView>
                  {!mapReady && <View pointerEvents="none" style={styles.loadingMap}><ActivityIndicator color="#21002f" /></View>}
                </View>
              ) : open && <Text style={styles.mapNotice}>Mapa no disponible en esta versión. Podés elegir el punto con el GPS.</Text>}
              {!!error && <Text accessibilityLiveRegion="polite" style={styles.mapNotice}>{error}</Text>}
              <TouchableOpacity accessibilityRole="button" style={styles.secondary} onPress={() => void useGps()} disabled={locating || disabled}>
                {locating ? <ActivityIndicator color="#087c73" /> : <Ionicons name="locate-outline" size={18} color="#087c73" />}
                <Text style={styles.secondaryText}>{locating ? 'Buscando ubicación…' : 'Usar mi ubicación actual'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[styles.confirm, (!draft || locating || disabled) && styles.disabled]} disabled={!draft || locating || disabled} onPress={confirm}>
                <Text style={styles.confirmText}>Usar este punto</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </BrandScreenScrollProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: '#e6dbcf', backgroundColor: '#faf6ef', padding: 12, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: '#21002f', fontSize: 13, fontWeight: '700' },
  badge: { color: '#087c73', backgroundColor: '#e9fffc', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 4, fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 18, color: '#60596a' },
  openMap: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#21002f' },
  openText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.45 },
  modal: { flex: 1, backgroundColor: '#0f172a' },
  modalBody: { flex: 1, paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  mapWrap: { flex: 1, minHeight: 100, borderRadius: 14, overflow: 'hidden', backgroundColor: '#f4f0ea' },
  loadingMap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  mapNotice: { padding: 10, borderRadius: 10, color: '#8b3d23', backgroundColor: '#fff3e5', fontSize: 12 },
  secondary: { minHeight: 44, borderRadius: 10, backgroundColor: '#e9fffc', paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  secondaryText: { color: '#087c73', fontSize: 13, fontWeight: '700' },
  confirm: { minHeight: 48, borderRadius: 10, backgroundColor: '#ff8f1f', alignItems: 'center', justifyContent: 'center' },
  confirmText: { color: '#21002f', fontWeight: '800' },
});
