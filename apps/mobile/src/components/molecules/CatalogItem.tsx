import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isMaterialReference, type CatalogEntry } from '../../materials/materialReferences';
import { FONTS } from '../../utils/theme';
import { formatMasterItemTechnicalNotes, formatMasterItemUnitLabel } from '../../utils/masterItems';
import MaterialRenderImage from '../../materials/MaterialRenderImage';
import type { CatalogRenderPreview } from '../../materials/useCatalogRenders';
import { CAGP_PERIOD, isCagpLaborItem } from '../../services/cagpLaborReference';
import { operationMoney } from '../../services/professionalOperationFields';

interface CatalogItemProps {
  item: CatalogEntry;
  onPress: (item: CatalogEntry) => void;
  preview?: CatalogRenderPreview;
}

const formatPrice = (value?: number | null) => {
  if (!value || value < 0) return 'Pendiente';
  return `$${value.toLocaleString('es-AR')}`;
};

export const CatalogItem = ({ item, onPress, preview }: CatalogItemProps) => {
  const isLabor = item.type === 'labor';
  const isConsumable = item.type === 'consumable';
  const isReference = isMaterialReference(item);
  const typeLabel = isReference ? 'FICHA' : isLabor ? 'MANO DE OBRA' : isConsumable ? 'INSUMO' : 'MATERIAL';
  const unit = formatMasterItemUnitLabel(item.unit);
  const specifications = formatMasterItemTechnicalNotes(item.technical_notes);
  const isCagp = isCagpLaborItem(item);

  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Ver ${isReference ? 'ficha' : 'detalle'} de ${item.name}`} style={styles.card} onPress={() => onPress(item)} activeOpacity={0.82}>
      <View style={styles.accentBar} />

      {preview?.source ? <MaterialRenderImage preview={preview} name={item.name} style={styles.render} /> : <View style={styles.iconContainer}>
        <Ionicons name={isLabor ? 'construct-outline' : 'cube-outline'} size={19} color="#FF8F1F" />
      </View>}

      <View style={styles.cardContent}>
        <View style={styles.metaRow}>
          <Text style={styles.typePill} numberOfLines={1}>{typeLabel}</Text>
          {unit ? <Text style={styles.unitPill} numberOfLines={1}>{unit}</Text> : null}
        </View>
        <Text style={styles.itemName} numberOfLines={3}>
          {item.name}
        </Text>
        {isCagp ? <Text style={styles.specPreview}>CAGP · {CAGP_PERIOD}</Text>
          : specifications ? <Text style={styles.specPreview} numberOfLines={2}>{specifications}</Text> : null}
      </View>

      <View style={styles.actionColumn}>
        <Text style={styles.price}>{isCagp ? operationMoney(item.suggested_price) : formatPrice(item.suggested_price)}</Text>
        <View style={styles.chevronWrap}>
          <Ionicons name="chevron-forward" size={17} color="#FFFFFF" />
        </View>
      </View>
    </TouchableOpacity>
  );
};

const cardShadow = Platform.select({
  web: {
    boxShadow: '0 10px 18px rgba(20, 0, 30, 0.12)',
  },
  default: {
    shadowColor: '#17001F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 86,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E9DCD1',
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 12,
    marginBottom: 10,
    overflow: 'hidden',
    ...cardShadow,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    backgroundColor: '#FF8F1F',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    backgroundColor: '#2D0438',
    borderWidth: 1,
    borderColor: 'rgba(255,143,31,0.42)',
  },
  render: { width: 64, height: 64, borderRadius: 12, marginRight: 12, backgroundColor: '#F4F6F8' },
  cardContent: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 7,
  },
  typePill: {
    flexShrink: 0,
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#FFF2DE',
    color: '#9A4C00',
    fontFamily: FONTS.title,
    fontSize: 8,
    letterSpacing: 0,
  },
  specPreview: { fontFamily: FONTS.body, color: '#6B6170', fontSize: 11, lineHeight: 15, marginTop: 4 },
  unitPill: {
    flexShrink: 1,
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#F5F0F5',
    color: '#786C7D',
    fontFamily: FONTS.subtitle,
    fontSize: 9,
  },
  itemName: {
    color: '#17001F',
    fontFamily: FONTS.title,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0,
  },
  actionColumn: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 78,
  },
  price: {
    color: '#2D0438',
    fontFamily: FONTS.title,
    fontSize: 15,
    marginBottom: 8,
  },
  chevronWrap: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2D0438',
  },
});
