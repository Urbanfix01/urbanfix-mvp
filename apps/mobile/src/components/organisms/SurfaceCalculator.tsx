import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MasterItem } from '../../types/database';
import type { CalculatorUnit } from '../../utils/masterItems';
import { parseDecimalInput, parsePriceInput } from '../../utils/number';
import { createSurfaceMeasurement, summarizeSurfaceMeasurements, type SurfaceMeasurement } from '../../utils/surfaceMeasurements';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import { operationMoney } from '../../services/professionalOperationFields';
import ItemSelector from './ItemSelector';
import { ItemSpecifications } from '../molecules/ItemSpecifications';
import { SurfaceMeasurements } from './SurfaceMeasurements';
import type { ProjectQuoteContext } from '../../projects/projectQuote';

const units = [
  { key: 'm2', label: 'Superficie · m²' },
  { key: 'm3', label: 'Volumen · m³' },
] as const;

const fields = [
  { key: 'length', label: 'Largo (m)' },
  { key: 'width', label: 'Ancho (m)' },
  { key: 'depth', label: 'Altura o espesor (m)' },
] as const;
const emptyDimensions = { length: '', width: '', depth: '' };

type Props = {
  visible: boolean;
  initialUnit?: CalculatorUnit;
  projectCatalog?: Pick<ProjectQuoteContext, 'owner' | 'trade'>;
  onAdd: (item: MasterItem, quantity: number, price: number, measurements?: SurfaceMeasurement[]) => void;
};

export function SurfaceCalculator({ visible, onAdd, initialUnit, projectCatalog }: Props) {
  const [expanded, setExpanded] = useState(Boolean(initialUnit));
  const [unit, setUnit] = useState<CalculatorUnit>(initialUnit ?? 'm2');
  const [measurements, setMeasurements] = useState(() => [createSurfaceMeasurement(0)]);
  const [direct, setDirect] = useState(false);
  const [dimensions, setDimensions] = useState(emptyDimensions);
  const [directQuantity, setDirectQuantity] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [reference, setReference] = useState<MasterItem>();
  const [rate, setRate] = useState('');
  const [showValidation, setShowValidation] = useState(false);
  const [added, setAdded] = useState(false);
  const isVolume = unit === 'm3';
  const symbol = isVolume ? 'm³' : 'm²';
  const measureAction = direct ? 'Calcular por dimensiones' : 'Ingresar m³ directo';
  const areaSummary = summarizeSurfaceMeasurements(measurements);
  const parts = direct ? [directQuantity] : fields.map(field => dimensions[field.key]);
  const lengths = parts.map(parseDecimalInput);
  const volume = lengths.every(length => Number.isFinite(length) && length > 0)
    ? Number(lengths.reduce((product, length) => product * length, 1).toPrecision(15))
    : NaN;
  const quantity = isVolume ? volume : areaSummary.net ?? NaN;
  const price = parsePriceInput(rate);
  const total = quantity * price;
  const validQuantity = Number.isFinite(quantity) && quantity > 0;
  const validPrice = Number.isFinite(price) && price > 0;
  const validTotal = Number.isFinite(total) && total > 0;
  const error = !validQuantity ? (isVolume ? 'Ingresá medidas mayores a cero.' : areaSummary.error)
    : !reference ? 'Elegí una partida del catálogo.'
      : !validPrice ? 'Ingresá un precio unitario mayor a cero.'
        : !validTotal ? 'Revisá la medida y el precio unitario.'
          : '';

  const changeUnit = (nextUnit: CalculatorUnit) => {
    if (nextUnit === unit) return;
    setUnit(nextUnit);
    setReference(undefined);
    setRate('');
    setShowValidation(false);
    setAdded(false);
  };

  const chooseReference = (item: MasterItem) => {
    if (item.id !== reference?.id) {
      const price = Number(item.suggested_price);
      setRate(price > 0 && Number.isFinite(price)
        ? price.toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 20 }) : '');
    }
    setReference(item);
    setChoosing(false);
    setAdded(false);
  };

  const addMeasurement = () => {
    if (!reference || error) {
      setShowValidation(true);
      return;
    }
    Keyboard.dismiss();
    onAdd(reference, quantity, price, isVolume ? undefined : measurements);
    if (isVolume) {
      setDimensions(emptyDimensions);
      setDirectQuantity('');
    } else {
      setMeasurements([createSurfaceMeasurement(0)]);
    }
    setShowValidation(false);
    setAdded(true);
  };

  return (
    <View style={[styles.container, !visible && styles.hidden]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Calculadora de superficies"
        accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setExpanded(value => !value)}
        style={styles.header}>
        <View style={styles.icon}><Ionicons name="calculator-outline" size={20} color={COLORS.brand} /></View>
        <View style={styles.copy}>
          <Text style={styles.heading}>Calculadora de superficies</Text>
          <Text style={styles.secondary}>Mano de obra por m² y m³</Text>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.brand} />
      </Pressable>
      {expanded && (
        <View style={styles.body}>
          <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Unidad de cálculo">
            {units.map(option => {
              const checked = unit === option.key;
              return <Pressable key={option.key} accessibilityRole="radio" accessibilityLabel={option.label}
                accessibilityState={{ checked }} aria-checked={checked} onPress={() => changeUnit(option.key)}
                style={[styles.option, checked && styles.optionActive]}>
                <Text style={[styles.optionText, checked && styles.optionTextActive]}>{option.label}</Text>
              </Pressable>;
            })}
          </View>
          {isVolume ? <View style={styles.measureSection}>
            <View style={styles.row}>
              <Text style={styles.label}>{direct ? 'Medida directa' : 'Dimensiones'}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={measureAction}
                onPress={() => { setDirect(value => !value); setShowValidation(false); setAdded(false); }}
                style={styles.link}>
                <Text style={styles.linkText}>{measureAction}</Text>
              </Pressable>
            </View>
            {direct ? (
              <TextInput accessibilityLabel="Volumen en m³" placeholder="Medida en m³"
                placeholderTextColor={COLORS.textLight} inputMode="decimal" keyboardType="decimal-pad"
                style={styles.input} value={directQuantity} onChangeText={text => { setDirectQuantity(text); setAdded(false); }} />
            ) : (
              <View style={styles.fields}>
                {fields.map(field => (
                  <View key={field.key} style={[styles.field, field.key === 'depth' && styles.fullWidth]}>
                    <Text style={styles.fieldLabel}>{field.label}</Text>
                    <TextInput accessibilityLabel={field.label} inputMode="decimal" keyboardType="decimal-pad"
                      placeholder="0,00" placeholderTextColor={COLORS.textLight}
                      style={styles.input} value={dimensions[field.key]}
                      onChangeText={text => { setDimensions(current => ({ ...current, [field.key]: text })); setAdded(false); }} />
                  </View>
                ))}
              </View>
            )}
            <View style={[styles.row, styles.measurement]}>
              <Text style={styles.fieldLabel}>{direct ? 'Volumen ingresado' : 'Volumen calculado'}</Text>
              <Text accessibilityLiveRegion="polite" style={styles.measureValue}>
                {validQuantity ? `${quantity.toLocaleString('es-AR', { maximumFractionDigits: 20 })} ${symbol}` : `— ${symbol}`}
              </Text>
            </View>
          </View> : (
            <SurfaceMeasurements summary={areaSummary} onChange={update => {
              setMeasurements(update);
              setAdded(false);
            }} />
          )}
          <View style={styles.part}>
            <Text style={styles.label}>Partida de mano de obra</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={reference ? 'Cambiar partida del catálogo' : 'Elegir partida del catálogo'}
              onPress={() => { Keyboard.dismiss(); setChoosing(true); }} style={styles.picker}>
              <Ionicons name="book-outline" size={19} color={COLORS.brand} />
              <Text style={[styles.label, styles.copy]}>{reference?.name || 'Elegir del catálogo'}</Text>
              <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
            </Pressable>
            {reference && (
              <>
                <ItemSpecifications key={reference.id} itemName={reference.name} notes={reference.technical_notes} collapsible />
                <View style={styles.price}>
                  <Text style={styles.fieldLabel}>Precio por {symbol}</Text>
                  <TextInput accessibilityLabel={`Precio por ${symbol}`} placeholder="Ingresá el importe"
                    inputMode="decimal" keyboardType="decimal-pad" selectTextOnFocus placeholderTextColor={COLORS.textLight}
                    style={styles.input} value={rate} onChangeText={text => { setRate(text); setAdded(false); }} />
                </View>
              </>
            )}
          </View>
          <View style={styles.summary}>
            <Text style={styles.label}>Subtotal de la partida</Text>
            <Text accessibilityLiveRegion="polite" style={styles.total}>{validTotal ? operationMoney(total) : '—'}</Text>
          </View>
          {showValidation && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {added ? <Text accessibilityLiveRegion="polite" style={styles.secondary}>Partida agregada a Mano de obra.</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Agregar a Mano de obra" onPress={addMeasurement} style={styles.add}>
            <Ionicons name="add-circle-outline" size={20} color={COLORS.brand} />
            <Text style={styles.addText}>Agregar a Mano de obra</Text>
          </Pressable>
          {choosing && visible ? <ItemSelector visible measurementUnit={unit} projectCatalog={projectCatalog}
            onClose={() => setChoosing(false)} onPickReference={chooseReference} /> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border },
  hidden: { display: 'none' },
  header: { padding: 12, gap: 9, flexDirection: 'row', alignItems: 'center', minHeight: LAYOUT.controlHeight },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 19 },
  secondary: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  body: { paddingHorizontal: 12, paddingBottom: 12, gap: 13 },
  options: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: COLORS.surfaceMuted, borderRadius: 12 },
  option: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, padding: 7, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  optionActive: { backgroundColor: COLORS.brand },
  optionText: { textAlign: 'center', color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12, lineHeight: 16 },
  optionTextActive: { color: COLORS.white },
  measureSection: { gap: 7 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  label: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18 },
  link: { minHeight: LAYOUT.touchTarget, justifyContent: 'center' },
  linkText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17, textDecorationLine: 'underline' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flexBasis: '44%', flexGrow: 1, minWidth: 0, gap: 5 },
  fullWidth: { flexBasis: '100%' },
  fieldLabel: { color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
  input: { ...FORM.input, backgroundColor: COLORS.background },
  measurement: { borderRadius: 10, backgroundColor: COLORS.surfaceMuted, padding: 10, rowGap: 4 },
  measureValue: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16, lineHeight: 21 },
  part: { gap: 7 },
  picker: { minHeight: LAYOUT.controlHeight, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 11, borderWidth: 1, borderColor: COLORS.border, padding: 10 },
  price: { gap: 5 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, borderRadius: 11, padding: 10, backgroundColor: COLORS.accentSoft },
  total: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17, lineHeight: 22 },
  error: { color: '#8E2833', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  add: { ...FORM.button, flexDirection: 'row', gap: 7 },
  addText: { ...FORM.buttonText, fontFamily: FONTS.title, flexShrink: 1, textAlign: 'center' },
});
