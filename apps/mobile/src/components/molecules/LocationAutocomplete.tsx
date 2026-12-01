import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { searchArgentineAddresses, type GeorefAddress } from '../../services/georefAddresses';
import { COLORS } from '../../utils/theme';

export interface LocationData {
  address: string;
  lat: number;
  lng: number;
  placeId: string;
  precision?: 'exact' | 'approx';
  city?: string;
  province?: string;
  source?: 'georef' | 'manual' | 'gps';
}

interface Props {
  onLocationSelect: (data: LocationData) => void;
  initialValue?: string;
  showLabel?: boolean;
  onQueryChange?: (query: string) => void;
  onLoadingChange?: (isLoading: boolean) => void;
  placeholder?: string;
  locality?: string;
  province?: string;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function LocationAutocomplete({
  initialValue = '', showLabel = false, onLocationSelect, onQueryChange, onLoadingChange,
  placeholder = 'Calle y altura', locality, province, disabled = false, containerStyle,
}: Props) {
  const [query, setQuery] = useState(initialValue);
  const [results, setResults] = useState<GeorefAddress[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(Boolean(initialValue.trim()));
  const [fromGeoref, setFromGeoref] = useState(false);
  const currentQuery = useRef(initialValue);
  const request = useRef<AbortController | null>(null);
  const loadingCallback = useRef(onLoadingChange);
  loadingCallback.current = onLoadingChange;

  const clearSearch = () => {
    request.current?.abort();
    request.current = null;
    setLoading(false);
    setResults([]);
    setMessage('');
  };

  useEffect(() => {
    if (initialValue === currentQuery.current) return;
    currentQuery.current = initialValue;
    setQuery(initialValue);
    setSelected(Boolean(initialValue.trim()));
    setFromGeoref(false);
    clearSearch();
  }, [initialValue]);

  useEffect(() => {
    clearSearch();
    return () => request.current?.abort();
  }, [locality, province, disabled]);

  useEffect(() => { loadingCallback.current?.(loading); }, [loading]);
  useEffect(() => () => { loadingCallback.current?.(false); }, []);

  const edit = (value: string) => {
    currentQuery.current = value;
    setQuery(value);
    setSelected(false);
    setFromGeoref(false);
    clearSearch();
    onQueryChange?.(value);
  };

  const search = async () => {
    const address = currentQuery.current.trim();
    if (disabled || address.length < 3 || request.current) return;
    const active = new AbortController();
    request.current = active;
    setLoading(true);
    setSelected(false);
    setMessage('');
    setResults([]);
    try {
      const matches = await searchArgentineAddresses(address, { locality, province }, active.signal);
      if (request.current !== active || active.signal.aborted) return;
      setResults(matches);
      if (!matches.length) setMessage('No encontramos esa dirección. Podés revisar la calle y la localidad o usar la dirección escrita.');
    } catch {
      if (request.current === active && !active.signal.aborted) setMessage('La búsqueda no está disponible. Podés conservar la dirección escrita.');
    } finally {
      if (request.current === active) {
        request.current = null;
        setLoading(false);
      }
    }
  };

  const select = (match?: GeorefAddress) => {
    const address = match?.address || currentQuery.current.trim();
    if (disabled || !address) return;
    clearSearch();
    currentQuery.current = address;
    setQuery(address);
    setSelected(true);
    setFromGeoref(Boolean(match));
    onLocationSelect({
      address, placeId: match?.id || '', lat: match?.point?.lat ?? 0, lng: match?.point?.lng ?? 0,
      precision: 'approx', city: match?.city, province: match?.province,
      source: match ? 'georef' : 'manual',
    });
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {showLabel && <Text style={styles.label}>Dirección de la obra</Text>}
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="Dirección"
          style={styles.input}
          value={query}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textLight}
          onChangeText={edit}
          onSubmitEditing={() => void search()}
          returnKeyType="search"
          maxLength={250}
          autoCorrect={false}
          textContentType="fullStreetAddress"
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Buscar dirección"
          disabled={disabled || loading || query.trim().length < 3}
          onPress={() => void search()}
          style={[styles.search, (disabled || loading || query.trim().length < 3) && styles.disabled]}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name="search-outline" size={20} color="#fff" />}
        </TouchableOpacity>
      </View>
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.hint}>{message}</Text>}
      {results.map(match => (
        <TouchableOpacity
          accessibilityRole="button"
          key={match.id}
          onPress={() => select(match)}
          disabled={disabled}
          style={styles.option}
        >
          <Ionicons name="location-outline" size={18} color={COLORS.brand} />
          <View style={styles.optionCopy}>
            <Text style={styles.optionTitle}>{match.address}</Text>
            <Text style={styles.hint}>{match.point ? 'Ubicación aproximada' : 'Dirección sin punto en el mapa'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textLight} />
        </TouchableOpacity>
      ))}
      {!selected && !loading && !!query.trim() && (
        <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={() => select()} style={styles.manual}>
          <Text style={styles.manualText}>Usar dirección escrita</Text>
        </TouchableOpacity>
      )}
      {(!!results.length || fromGeoref) && <Text style={styles.hint}>Servicio Georef – argentina.gob.ar/georef</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#ddd5cd', backgroundColor: '#fff', color: '#21002f', fontSize: 15 },
  search: { minHeight: 48, width: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#21002f' },
  disabled: { opacity: 0.45 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 52, padding: 10, borderWidth: 1, borderColor: '#ddd5cd', borderRadius: 10, backgroundColor: '#fff' },
  optionCopy: { flex: 1, minWidth: 0, gap: 3 },
  optionTitle: { color: '#21002f', fontWeight: '700', fontSize: 13 },
  hint: { color: '#60596a', lineHeight: 17, fontSize: 12 },
  manual: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  manualText: { color: '#087c73', fontWeight: '700', fontSize: 13 },
});
