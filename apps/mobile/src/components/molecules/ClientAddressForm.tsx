import React from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocationAutocomplete } from './LocationAutocomplete';
import { COLORS, FONTS, FORM } from '../../utils/theme';

interface Props {
  initialName: string;
  initialAddress: string;
  initialLocation: { lat: number; lng: number };
  onClientNameChange: (text: string) => void;
  onAddressInput?: (text: string) => void;
  onLocationChange: (address: string, lat: number, lng: number) => void;
  variant?: 'card' | 'inline';
}

export const ClientAddressForm = ({ 
  initialName, 
  initialAddress, 
  onClientNameChange, 
  onLocationChange,
  onAddressInput,
  variant = 'card'
}: Props) => {
  const isInline = variant === 'inline';
  return (
      <View style={[styles.card, isInline && styles.cardInline]}>
      {!isInline && <Text style={styles.cardHeader}>DATOS DEL CLIENTE</Text>}

      {/* Input de Nombre (Simple) */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Nombre del cliente</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="person-outline" size={18} color={COLORS.textLight} style={styles.icon} />
          <TextInput
            style={styles.input}
            accessibilityLabel="Nombre del cliente"
            placeholder="Ej. Juan Pérez"
            placeholderTextColor={COLORS.textLight}
            value={initialName}
            onChangeText={onClientNameChange}
          />
        </View>
      </View>

      {/* Input de Dirección (Híbrido: Web vs Móvil) */}
      <View style={[styles.inputGroup, styles.addressGroup, isInline && styles.inlineAddress]}>
        <Text style={styles.label}>Dirección de la obra</Text>
        <LocationAutocomplete
          placeholder="Buscá la dirección de la obra"
          containerStyle={isInline && styles.inlineAddress}
          initialValue={initialAddress}
          onQueryChange={onAddressInput}
          onLocationSelect={({ address, lat, lng }) => onLocationChange(address, lat, lng)}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    zIndex: 2,
    position: 'relative',
    overflow: 'visible',
  },
  cardInline: {
    backgroundColor: 'transparent',
    padding: 0,
    borderWidth: 0,
    shadowOpacity: 0,
    elevation: 0,
    marginBottom: 0,
  },
  cardHeader: {
    fontSize: 12,
    fontFamily: FONTS.title || 'System',
    color: '#94A3B8',
    letterSpacing: 1,
    marginBottom: 16,
    fontWeight: '700',
  },
  inputGroup: {
    marginBottom: 14,
  },
  addressGroup: {
    zIndex: 9999,
    position: 'relative',
    overflow: 'visible',
  },
  inlineAddress: { marginBottom: 0 },
  label: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 8,
    fontFamily: FONTS.subtitle,
  },
  inputContainer: {
    ...FORM.input,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 0,
  },
  icon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    fontSize: 16,
    color: COLORS.text,
    fontFamily: FONTS.body,
  }
});
