import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { HeaderIconButton, ScreenHeader } from '../molecules/ScreenHeader';
import { ItemSpecifications } from '../molecules/ItemSpecifications';
import { CatalogFilterButton, CatalogFilterChips, CatalogSearchBar } from '../molecules/CatalogControls';
import { CagpCatalogFilter } from '../molecules/CagpCatalogFilter';
import { ALL_CATALOG_FILTERS, CatalogFilterSheet } from './CatalogFilterSheet';
import { PipeMeasurePicker } from '../molecules/PipeMeasurePicker';
import { BrandScreenScrollProvider, BrandScrollView, useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import type { JobItem } from '../../hooks/useJobCalculator';
import { catalogQuoteDraft, previewCatalogBatch, type CatalogQuoteDraft, type QuoteItemSelection } from '../../utils/quoteCatalogBatch';
import type { JobItemInput } from '../../utils/jobItems';
import { QuoteCatalogReview } from './QuoteCatalogReview';
import { useMasterItems } from '../../hooks/useCatalog';
import type { MasterItem } from '../../types/database';
import { isMaterialReference, matchesCatalogRubro, matchesPipeType, withMaterialReferences, type CatalogEntry } from '../../materials/materialReferences';
import MaterialRenderImage from '../../materials/MaterialRenderImage';
import { useCatalogRenders } from '../../materials/useCatalogRenders';
import { canFilterPipeType, formatPipeMeasure, pipeMeasureFields, pipeTypeOptions } from '../../materials/plumbingMaterials';
import {
  canonicalizeMasterItemUnit,
  createMasterItemSearch,
  formatMasterItemUnitLabel,
  inferCalculatorUnit,
  type CalculatorUnit,
} from '../../utils/masterItems';
import { parseDecimalInput, parsePriceInput } from '../../utils/number';
import { ScreenTitle } from '../molecules/ScreenTitle';
import { operationMoney } from '../../services/professionalOperationFields';
import { buildMasterRubroOptions } from '../../utils/rubros';
import { matchesProjectTrade } from '../../projects/projectWorkType';
import type { ProjectQuoteContext } from '../../projects/projectQuote';
import { CAGP_LABOR_ITEMS, CAGP_PERIOD, isCagpLaborItem } from '../../services/cagpLaborReference';

const MODES = [
  { key: 'catalog', label: 'Del catálogo', icon: 'book-outline' },
  { key: 'manual', label: 'Carga manual', icon: 'create-outline' },
] as const;
const EMPTY_MANUAL = { name: '', quantity: '1', price: '', variant: '', measures: [] as string[] };
const NO_MATERIALS: CatalogEntry[] = [];
const EMPTY_QUOTE: JobItem[] = [];

type Props = {
  visible: boolean;
  onClose: () => void;
  projectCatalog?: Pick<ProjectQuoteContext, 'owner' | 'trade'> & Partial<Pick<ProjectQuoteContext, 'countryCode'>>;
  initialItemId?: string;
} & ({
  onSelect: (selection: QuoteItemSelection) => void;
  onAddBatch?: (items: readonly JobItemInput[]) => void;
  draftItems?: JobItem[];
  filterType: 'labor' | 'material';
  measurementUnit?: never;
  onPickReference?: never;
} | {
  measurementUnit: CalculatorUnit;
  onPickReference: (item: MasterItem) => void;
  onSelect?: never;
  onAddBatch?: never;
  draftItems?: never;
  filterType?: never;
});


export default function ItemSelector(props: Props) {
  return <BrandScreenScrollProvider><ItemSelectorContent {...props} /></BrandScreenScrollProvider>;
}

function ItemSelectorContent({ visible, onClose, onSelect, filterType, measurementUnit, onPickReference, projectCatalog, initialItemId, onAddBatch, draftItems = EMPTY_QUOTE }: Props) {
  const brandScroll = useBrandScrollProps();
  const list = useRef<FlatList<CatalogEntry>>(null);
  const { data: items, isLoading, isError, refetch } = useMasterItems({
    scope: projectCatalog ? { owner: projectCatalog.owner, countryCode: 'AR' } : undefined,
    enabled: visible,
  });
  const [search, setSearch] = useState('');
  const [focusedItemId, setFocusedItemId] = useState(initialItemId);
  const [filters, setFilters] = useState(ALL_CATALOG_FILTERS);
  const [cagpGroup, setCagpGroup] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mode, setMode] = useState<'catalog' | 'manual' | 'review'>('catalog');
  const [selected, setSelected] = useState<CatalogQuoteDraft[]>([]);
  const manualSerial = useRef(0);
  const added = useRef(false);
  const batch = useMemo(() => previewCatalogBatch(selected, draftItems), [selected, draftItems]);
  const [manual, setManual] = useState(EMPTY_MANUAL);
  const [reference, setReference] = useState<CatalogEntry>();
  const [showRequired, setShowRequired] = useState(false);
  const materialForm = reference && isMaterialReference(reference) ? reference.materialReference : undefined;
  const pipeFields = useMemo(() => materialForm?.pipeType && reference
    ? pipeMeasureFields(materialForm.pipeType, reference.name, materialForm.variants) : [], [materialForm, reference]);
  const pipeMeasure = formatPipeMeasure(pipeFields, manual.measures);
  const referenceUnit = formatMasterItemUnitLabel(reference?.unit);
  const quantity = parseDecimalInput(manual.quantity);
  const price = parsePriceInput(manual.price);
  const total = quantity * price;
  const canCalculate = quantity > 0 && (materialForm ? price > 0 : price >= 0) && Number.isFinite(total);
  const manualError = !manual.name.trim() ? 'Ingresá una descripción.'
    : !Number.isFinite(quantity) || quantity <= 0 ? 'Ingresá una cantidad mayor a cero.'
    : !canCalculate ? (materialForm ? 'Ingresá un precio unitario mayor a cero.' : 'Ingresá un precio unitario válido.')
    : pipeFields.length && !pipeMeasure ? 'Completá la medida de cada conexión con su unidad.'
    : '';

  const trade = projectCatalog?.trade;
  const country = projectCatalog?.countryCode ?? 'AR';
  const cagpItems = useMemo(() => filterType === 'labor' && !measurementUnit && country === 'AR'
    ? CAGP_LABOR_ITEMS.filter(item => !trade || matchesProjectTrade(item, trade.key)) : [],
  [filterType, measurementUnit, country, trade]);
  const showCagp = cagpItems.length > 0;
  const caption = measurementUnit ? `${trade?.label ?? 'Mano de obra por'} ${measurementUnit === 'm2' ? 'm²' : 'm³'}`
    : trade?.label ?? (filterType === 'labor' ? 'Mano de obra' : 'Materiales');
  const catalogItems = useMemo(() => {
    if (filterType === 'material') return withMaterialReferences(items).filter(item => item.type !== 'labor');
    const regular = (items || []).filter(item => item.type === 'labor' && (!trade || matchesProjectTrade(item, trade.key))
      && (!measurementUnit || canonicalizeMasterItemUnit(item.unit) === measurementUnit));
    return [...regular, ...cagpItems];
  }, [items, filterType, measurementUnit, trade, cagpItems]);
  const findItems = useMemo(() => createMasterItemSearch(catalogItems), [catalogItems]);
  const categories = useMemo(() => buildMasterRubroOptions(catalogItems), [catalogItems]);
  const rubro = categories.find(category => category.key === filters.rubro);
  const selectedCategory = rubro?.key ?? 'all';
  const pipeType = filterType === 'material' && !trade && canFilterPipeType(selectedCategory) ? filters.pipeType : 'all';
  const pipe = pipeTypeOptions.find(option => option.key === pipeType);
  const appliedFilters = [
    ...(rubro ? [{ key: 'rubro', label: rubro.label, onClear: () => setFilters(current => ({ ...current, rubro: 'all' })) }] : []),
    ...(pipe ? [{ key: 'pipe', label: pipe.label, onClear: () => setFilters(current => ({ ...current, pipeType: 'all' })) }] : []),
  ];
  const closeFilters = () => setFiltersOpen(false);
  const filterButton = !trade && categories.length > 0 && mode === 'catalog'
    ? <CatalogFilterButton active={appliedFilters.length > 0} expanded={filtersOpen}
      onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }} /> : null;
  const filteredItems = useMemo(() => findItems(search).filter(item =>
    (!focusedItemId || item.id === focusedItemId) && matchesCatalogRubro(item, selectedCategory)
      && (!cagpGroup || isCagpLaborItem(item) && item.cagpReference.group === cagpGroup)
      && matchesPipeType(item, pipeType)),
  [findItems, search, selectedCategory, focusedItemId, pipeType, cagpGroup]);
  const { previews } = useCatalogRenders(visible && mode === 'catalog' && filterType === 'material' ? filteredItems : NO_MATERIALS, false);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search, selectedCategory, pipeType, focusedItemId, cagpGroup]);

  useEffect(() => {
    if (visible) return;
    setFocusedItemId(initialItemId);
    setSearch('');
    setFilters(ALL_CATALOG_FILTERS);
    setCagpGroup(null);
    setFiltersOpen(false);
    setMode('catalog');
    setManual(EMPTY_MANUAL);
    setReference(undefined);
    setShowRequired(false);
    setSelected([]);
    added.current = false;
  }, [visible, initialItemId]);

  const removeSelected = (key: string) => setSelected(current => current.filter(entry => entry.key !== key));
  const updateSelected = (key: string, field: 'quantityText' | 'priceText', value: string) => {
    setSelected(current => current.map(entry => entry.key === key ? { ...entry, [field]: value } : entry));
  };
  const backToCatalog = () => {
    Keyboard.dismiss();
    setReference(undefined);
    setManual(EMPTY_MANUAL);
    setShowRequired(false);
    setMode('catalog');
  };
  const addBatch = () => {
    if (!onAddBatch || added.current || batch.totalCents === null) return;
    added.current = true;
    Keyboard.dismiss();
    onAddBatch(batch.lines);
  };
  const queueManual = !!onAddBatch && Boolean(reference || selected.length);
  const manualAction = queueManual ? 'Sumar a la selección' : 'Agregar al presupuesto';

  const handleManualAdd = () => {
    if (manualError) {
      setShowRequired(true);
      return;
    }
    Keyboard.dismiss();
    const variant = materialForm ? manual.variant.trim() : '';
    const name = [manual.name.trim(), pipeMeasure, variant].filter(Boolean).join(' · ');
    const choice = { source: 'manual', name, quantity, price, reference } as const;
    if (queueManual && filterType) {
      const entry = catalogQuoteDraft(choice, filterType, reference?.id ?? 'manual-' + ++manualSerial.current);
      setSelected(current => [...current.filter(row => row.key !== entry.key), entry]);
      backToCatalog();
      return;
    }
    onSelect?.(choice);
  };

  const selectCatalogItem = (item: CatalogEntry) => {
    Keyboard.dismiss();
    if (onAddBatch && filterType) {
      if (selected.some(entry => entry.key === item.id)) {
        removeSelected(item.id);
        return;
      }
      if (isCagpLaborItem(item) || (!isMaterialReference(item) && item.suggested_price > 0)) {
        const choice = isCagpLaborItem(item) ? { source: 'cagp', item } as const : { source: 'catalog', item } as const;
        const entry = catalogQuoteDraft(choice, filterType, item.id);
        setSelected(current => current.some(row => row.key === item.id) ? current : [...current, entry]);
        return;
      }
    }
    if (isCagpLaborItem(item)) {
      onSelect?.({ source: 'cagp', item });
      return;
    }
    if (!isMaterialReference(item)) {
      if (onPickReference) {
        onPickReference(item);
        return;
      }
      if (item.suggested_price > 0) {
        onSelect?.({ source: 'catalog', item });
        return;
      }
    }
    setReference(item);
    setManual({ ...EMPTY_MANUAL, name: item.name });
    setShowRequired(false);
    setMode('manual');
  };

  const renderItem = ({ item }: { item: CatalogEntry }) => {
    const isLabor = item.type === 'labor';
    const isCagp = isCagpLaborItem(item);
    const unit = formatMasterItemUnitLabel(item.unit) || (isCagp ? 'servicio' : inferCalculatorUnit(item)) || '';
    const priceLabel = item.suggested_price !== null && item.suggested_price > 0
      ? operationMoney(item.suggested_price) : 'Precio a definir';
    const checked = selected.some(entry => entry.key === item.id);
    const selectable = !!onAddBatch && (checked || isCagp || !isMaterialReference(item) && item.suggested_price > 0);
    const action = onPickReference || selectable ? 'Elegir' : onAddBatch ? 'Completar datos de'
      : isMaterialReference(item) ? 'Agregar ficha de' : 'Agregar';
    return (
      <View style={[styles.itemCard, checked && styles.selectedCard]}>
        <TouchableOpacity accessibilityRole={selectable ? 'checkbox' : 'button'}
          accessibilityState={selectable ? { checked } : undefined} accessibilityLabel={`${action} ${item.name}`}
          accessibilityHint={`${priceLabel} ${unit}`.trim()}
          style={[styles.itemRow, !isLabor && styles.materialRow]} onPress={() => selectCatalogItem(item)}>
          {isLabor ? <View style={styles.iconBox}>
            <Ionicons name="hammer-outline" size={20} color={COLORS.brand} />
          </View> : <MaterialRenderImage preview={previews.get(item.id)} name={item.name} style={styles.materialPreview} />}
          <View style={styles.itemCopy}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemPrice}>{priceLabel}{unit ? ` / ${unit}` : ''}{item.type === 'consumable' ? ' · Insumo' : ''}</Text>
            {isCagp ? <Text style={styles.itemReference}>CAGP · {item.cagpReference.label} · {CAGP_PERIOD}</Text> : null}
          </View>
          <Ionicons name={selectable ? checked ? 'checkbox' : 'square-outline' : onPickReference ? 'chevron-forward' : 'add-circle-outline'} size={23} color={COLORS.brand} />
        </TouchableOpacity>
        <ItemSpecifications itemName={item.name} notes={item.technical_notes} collapsible />
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={filtersOpen ? closeFilters : mode === 'review' ? backToCatalog : onClose}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.container}
          accessibilityElementsHidden={filtersOpen} importantForAccessibility={filtersOpen ? 'no-hide-descendants' : 'auto'}
          aria-hidden={filtersOpen || undefined}>
          <ScreenHeader rightAction={<HeaderIconButton name="close" label="Cerrar" onPress={onClose} />} />
          {measurementUnit || mode === 'manual' || mode === 'review' ? <ScreenTitle
            title={mode === 'review' ? 'Revisá las partidas' : measurementUnit ? 'Elegir partida' : 'Agregar partida'} subtitle={caption} inset /> : null}
          {mode !== 'review' ? <View style={styles.controls}>
            {mode === 'catalog' ? <View style={styles.controlsRow}>
              <CatalogSearchBar label="Buscar en el catálogo"
                placeholder={filterType === 'material' ? 'Buscá un material o rubro' : 'Buscá una tarea o rubro'}
                value={search} onChange={setSearch} />
              {measurementUnit ? filterButton : null}
            </View> : null}
            {!measurementUnit ? <View style={styles.controlsRow}>
              <View style={styles.modeRow} accessibilityRole="tablist" accessibilityLabel="Origen de la partida">
                {MODES.map(option => {
                  const selected = mode === option.key;
                  return <TouchableOpacity key={option.key} accessibilityRole="tab" accessibilityLabel={option.label}
                    accessibilityState={{ selected }} aria-selected={selected}
                    style={[styles.modeButton, selected && styles.modeActive]} onPress={() => {
                      Keyboard.dismiss();
                      if (option.key === 'catalog' && reference) {
                        setReference(undefined);
                        setManual(EMPTY_MANUAL);
                        setShowRequired(false);
                      }
                      setMode(option.key);
                    }}>
                    <Ionicons name={option.icon} size={15} color={selected ? COLORS.white : COLORS.brand} />
                    <Text numberOfLines={1} adjustsFontSizeToFit
                      style={[styles.modeLabel, selected && styles.modeLabelActive]}>{option.label}</Text>
                  </TouchableOpacity>;
                })}
              </View>
              {filterButton}
            </View> : null}
            {mode === 'catalog' ? <CatalogFilterChips rows={appliedFilters} /> : null}
            {mode === 'catalog' && showCagp && !focusedItemId ? <CagpCatalogFilter
              items={cagpItems} value={cagpGroup} onChange={group => {
                Keyboard.dismiss();
                setCagpGroup(group);
                setSearch('');
                setFilters(ALL_CATALOG_FILTERS);
              }} /> : null}
            {mode === 'catalog' && focusedItemId ? <TouchableOpacity accessibilityRole="button"
              onPress={() => { setFocusedItemId(undefined); setSearch(''); }} style={styles.retry}>
              <Text style={styles.fieldLabel}>Ver todas las partidas del rubro</Text>
            </TouchableOpacity> : null}
          </View> : null}
          {mode === 'review' ? (
            <QuoteCatalogReview rows={batch.rows} onEdit={updateSelected} onRemove={removeSelected} onBack={backToCatalog} />
          ) : mode === 'manual' ? (
            <BrandScrollView belowControls contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <View style={styles.form}>
                {reference && <Text style={styles.fieldLabel}>Definí el precio unitario para agregar esta partida.</Text>}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Descripción</Text>
                  <TextInput accessibilityLabel="Descripción de la partida manual" style={styles.fieldInput}
                    placeholder={filterType === 'labor' ? 'Ej. Instalación de luminarias' : 'Ej. Caño de PVC'}
                    placeholderTextColor={COLORS.textLight} value={manual.name}
                    onChangeText={name => setManual(current => ({ ...current, name }))} />
                </View>
                {pipeFields.length ? <PipeMeasurePicker fields={pipeFields} values={manual.measures}
                  onChange={(index, value) => setManual(current => {
                    const measures = [...current.measures];
                    measures[index] = value;
                    return { ...current, measures };
                  })} /> : null}
                {materialForm?.variants ? <View style={styles.field}>
                  <Text style={styles.fieldLabel}>{pipeFields.length ? 'Detalle adicional (opcional)' : 'Medida o variante (opcional)'}</Text>
                  <Text style={styles.itemPrice}>{materialForm.variants}</Text>
                  <TextInput accessibilityLabel={pipeFields.length ? 'Detalle adicional del material' : 'Medida o variante del material'}
                    style={styles.fieldInput} placeholder={pipeFields.length ? 'Ej. marca o número de pieza' : 'Indicá la que vas a usar'}
                    placeholderTextColor={COLORS.textLight} value={manual.variant}
                    onChangeText={variant => setManual(current => ({ ...current, variant }))} />
                </View> : null}
                {materialForm?.presentation ? <Text style={styles.itemPrice}>{materialForm.presentation}</Text> : null}
                <View style={styles.numericRow}>
                  <View style={[styles.field, styles.numericField]}>
                    <Text style={styles.fieldLabel}>{materialForm && referenceUnit ? `Cantidad (${referenceUnit})` : 'Cantidad'}</Text>
                    <TextInput accessibilityLabel="Cantidad de la partida manual" style={styles.fieldInput}
                      keyboardType="decimal-pad" inputMode="decimal" selectTextOnFocus value={manual.quantity}
                      onChangeText={value => setManual(current => ({ ...current, quantity: value }))} />
                  </View>
                  <View style={[styles.field, styles.numericField]}>
                    <Text style={styles.fieldLabel}>Precio unitario</Text>
                    <View style={styles.priceBox}>
                      <Text style={styles.fieldLabel}>$</Text>
                      <TextInput accessibilityLabel="Precio unitario de la partida manual" style={styles.priceInput}
                        keyboardType="decimal-pad" inputMode="decimal" placeholder="0,00" placeholderTextColor={COLORS.textLight}
                        value={manual.price} onChangeText={value => setManual(current => ({ ...current, price: value }))} />
                    </View>
                  </View>
                </View>
                <View style={styles.totalBand}>
                  <Text style={styles.fieldLabel}>Total de la partida</Text>
                  <Text accessibilityLiveRegion="polite" style={styles.totalAmount}>{canCalculate ? operationMoney(total) : '—'}</Text>
                </View>
                {showRequired && manualError ? <Text accessibilityRole="alert" style={styles.inputError}>{manualError}</Text> : null}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={manualAction}
                  style={styles.addButton} onPress={handleManualAdd}>
                  <Ionicons name="add" size={19} color={COLORS.brand} />
                  <Text style={styles.addLabel}>{manualAction}</Text>
                </TouchableOpacity>
              </View>
            </BrandScrollView>
          ) : <>
            {isLoading && filterType !== 'material' && !showCagp ? <ActivityIndicator accessibilityLabel="Cargando catálogo" color={COLORS.primary} style={styles.loading} /> : (
              <FlatList ref={list} data={filteredItems} keyExtractor={item => item.id} renderItem={renderItem}
                {...brandScroll({ contentContainerStyle: styles.body, belowControls: true })}
                keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
                ListHeaderComponent={(filterType === 'material' || showCagp) && isError && !items ? <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{showCagp ? 'El catálogo en línea no está disponible. Podés elegir las partidas CAGP.' : 'Precios sin actualizar. Podés consultar las fichas precargadas.'}</Text>
                  <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => void refetch()}>
                    <Text style={styles.fieldLabel}>Volver a intentar</Text>
                  </TouchableOpacity>
                </View> : null}
                ListEmptyComponent={<View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{isError && !items && filterType !== 'material' && !showCagp ? 'No pudimos consultar el catálogo.'
                    : search.trim() || cagpGroup || selectedCategory !== 'all' || pipeType !== 'all' ? 'No encontramos partidas con esos filtros.'
                      : 'El catálogo no tiene partidas para este tipo.'}</Text>
                  {isError && !items && filterType !== 'material' ? <TouchableOpacity accessibilityRole="button" style={styles.retry}
                    onPress={() => void refetch()}><Text style={styles.fieldLabel}>Volver a intentar</Text></TouchableOpacity> : null}
                </View>}
              />
            )}
          </>}
          {selected.length > 0 && mode !== 'manual' ? <View style={styles.batchFooter}>
            <View style={styles.batchSummary}>
              <Text style={styles.fieldLabel}>Total de la selección</Text>
              <Text accessibilityLiveRegion="polite" style={styles.totalAmount}>
                {batch.totalCents === null ? 'Pendiente' : operationMoney(batch.totalCents / 100)}
              </Text>
              <Text style={styles.itemReference}>Antes de descuentos e impuestos</Text>
            </View>
            <TouchableOpacity accessibilityRole="button"
              accessibilityState={{ disabled: mode === 'review' && batch.totalCents === null }}
              disabled={mode === 'review' && batch.totalCents === null}
              style={[styles.addButton, mode === 'review' && batch.totalCents === null && styles.disabled]}
              onPress={mode === 'review' ? addBatch : () => { Keyboard.dismiss(); setMode('review'); }}>
              <Text style={styles.addLabel}>
                {mode === 'review' ? 'Agregar ' : 'Revisar '}{selected.length} {selected.length === 1 ? 'partida' : 'partidas'}
              </Text>
            </TouchableOpacity>
          </View> : null}
        </SafeAreaView>
        {filtersOpen ? <CatalogFilterSheet embedded categories={categories} materials={filterType === 'material'}
          filters={{ rubro: selectedCategory, pipeType }} onClose={closeFilters}
          onApply={next => { setCagpGroup(null); setFilters(next); closeFilters(); }} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  controls: { flexShrink: 0, gap: 8, paddingHorizontal: LAYOUT.pageInset, paddingTop: 4, paddingBottom: 8 },
  controlsRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  modeRow: {
    flex: 1, minWidth: 0, flexDirection: 'row', backgroundColor: COLORS.surfaceMuted, borderRadius: LAYOUT.controlRadius,
    borderWidth: 1, borderColor: COLORS.border, gap: 2,
  },
  modeButton: {
    flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', borderRadius: LAYOUT.controlRadius - 1, gap: 5, paddingHorizontal: 4,
  },
  modeActive: { backgroundColor: COLORS.brand },
  modeLabel: { flexShrink: 1, textAlign: 'center', color: COLORS.textLight, fontFamily: FONTS.subtitle, fontSize: 12 },
  modeLabelActive: { color: COLORS.white, fontFamily: FONTS.title },
  body: { paddingHorizontal: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom },

  itemCard: {
    marginBottom: 8, overflow: 'hidden',
    backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  selectedCard: { borderColor: COLORS.brand },
  batchFooter: {
    borderTopWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card,
    paddingHorizontal: LAYOUT.pageInset, paddingVertical: 10, gap: 7,
  },
  batchSummary: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  disabled: { opacity: 0.45 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  materialRow: { paddingVertical: 8 },
  materialPreview: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#F4F6F8' },
  iconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.accentSoft, justifyContent: 'center', alignItems: 'center' },
  itemCopy: { flex: 1, minWidth: 0, gap: 3 },
  itemName: { fontSize: 14, lineHeight: 19, fontFamily: FONTS.title, color: COLORS.brand },
  itemPrice: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.title, color: COLORS.text },
  itemReference: { fontSize: 11, lineHeight: 15, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  emptyState: { padding: 14, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  emptyText: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 19, color: COLORS.textSecondary },
  retry: { minHeight: LAYOUT.touchTarget, alignSelf: 'flex-start', justifyContent: 'center' },
  loading: { marginTop: 20 },

  form: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 14, gap: 14 },
  field: { flexGrow: 1, minWidth: 0, gap: 6 },
  fieldLabel: { fontFamily: FONTS.subtitle, color: COLORS.brand, fontSize: 13, lineHeight: 18 },
  fieldInput: { ...FORM.input, backgroundColor: COLORS.background },
  numericRow: { flexDirection: 'row', gap: 8 },
  numericField: { flex: 1 },
  priceBox: { ...FORM.input, flexDirection: 'row', alignItems: 'center', paddingVertical: 0, gap: 6, backgroundColor: COLORS.background },
  priceInput: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, fontFamily: FONTS.body, fontSize: 16, color: COLORS.text },
  totalBand: { backgroundColor: COLORS.accentSoft, padding: 11, borderRadius: 11, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  totalAmount: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 18, lineHeight: 23, fontVariant: ['tabular-nums'] },
  inputError: { color: '#8E2833', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  addButton: { ...FORM.button, flexDirection: 'row', gap: 7 },
  addLabel: { ...FORM.buttonText, fontFamily: FONTS.title, flexShrink: 1, textAlign: 'center' },
});
