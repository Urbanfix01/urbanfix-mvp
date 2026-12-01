import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocationAutocomplete, type LocationData } from './LocationAutocomplete';
import { mapCoordinate } from '../../utils/mapGeometry';

export interface TechnicianLocationPickerResult {
  lat: number;
  lng: number;
  displayName: string;
  isValid: boolean;
  precision: 'exact' | 'approx';
  city?: string;
  province?: string;
}

export interface TechnicianLocationPickerProps {
  value: TechnicianLocationPickerResult | null;
  onChange: (result: TechnicianLocationPickerResult | null) => void;
  query?: string;
  onQueryChange?: (query: string) => void;
  onLoadingChange?: (isLoading: boolean) => void;
  placeholder?: string;
  coverageRadiusKm?: number;
  disabled?: boolean;
  locality?: string;
  province?: string;
  countryHint?: string;
  purpose?: 'coverage' | 'work';
}

export default function TechnicianLocationPicker({
  value,
  onChange,
  query,
  onQueryChange,
  onLoadingChange,
  placeholder = 'Calle, altura, localidad y provincia',
  disabled = false,
  locality,
  province,
}: TechnicianLocationPickerProps) {
  const handleSelect = (data: LocationData) => {
    const point = mapCoordinate(data.lat, data.lng);
    // Invalidate the old query before confirming the newly selected point.
    onQueryChange?.(String(data.address || '').trim());
    onChange({
      lat: point?.lat ?? 0,
      lng: point?.lng ?? 0,
      displayName: String(data.address || '').trim(),
      isValid: Boolean(point),
      precision: data.precision === 'exact' ? 'exact' : 'approx',
      city: data.city || locality,
      province: data.province || province,
    });
  };

  return (
    <View style={styles.container} pointerEvents={disabled ? 'none' : 'auto'}>
      <LocationAutocomplete
        initialValue={query}
        onLocationSelect={handleSelect}
        onQueryChange={onQueryChange}
        onLoadingChange={onLoadingChange}
        placeholder={placeholder}
        locality={locality}
        province={province}
        disabled={disabled}
      />
      <View style={styles.noticeCard}>
        <Ionicons name="information-circle-outline" size={15} color="#92400E" />
        <Text style={styles.noticeText}>
          {value?.precision === 'exact'
            ? 'Ubicación exacta cargada.'
            : 'En Android o iPhone podrás confirmar el punto exacto en el mapa.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: '#9A3412',
  },
});
