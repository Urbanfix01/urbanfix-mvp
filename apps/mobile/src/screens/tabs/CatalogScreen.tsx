import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CatalogItem } from '../../components/molecules/CatalogItem';
import { CatalogFilterButton, CatalogFilterChips, CatalogSearchBar } from '../../components/molecules/CatalogControls';
import { CagpCatalogFilter } from '../../components/molecules/CagpCatalogFilter';
import { EmptyState } from '../../components/molecules/EmptyState';
import { ScreenHeader, HeaderIconButton } from '../../components/molecules/ScreenHeader';
import { useMasterItems } from '../../hooks/useCatalog';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { useCatalogRenders } from '../../materials/useCatalogRenders';
import { matchesCatalogRubro, matchesPipeType, withMaterialReferences, type CatalogEntry } from '../../materials/materialReferences';
import { canFilterPipeType, pipeTypeOptions } from '../../materials/plumbingMaterials';
import { createMasterItemSearch } from '../../utils/masterItems';
import { buildMasterRubroOptions, displayedRubroKey, normalizeRubroText } from '../../utils/rubros';
import { useProjectOwner } from '../../projects/ProjectSession';
import { ALL_CATALOG_FILTERS, CatalogFilterSheet } from '../../components/organisms/CatalogFilterSheet';
import { CAGP_LABOR_ITEMS, isCagpLaborItem } from '../../services/cagpLaborReference';

type FilterType = 'all' | 'labor' | 'material';
const TABS = [
  { type: 'all', label: 'Todos' },
  { type: 'labor', label: 'Mano de obra' },
  { type: 'material', label: 'Materiales' },
] as const;

export default function CatalogScreen() {
  const brandScroll = useBrandScrollProps();
  const navigation = useNavigation();
  const route = useRoute();
  const owner = useProjectOwner();
  const list = useRef<FlatList<CatalogEntry>>(null);
  const { initialTab, initialRubro, initialSearch, countryCode } =
    (route.params as { initialTab?: FilterType; initialRubro?: string; initialSearch?: string; countryCode?: string } | undefined) || {};
  const { data: items, isLoading, error, refetch, isRefetching } = useMasterItems(
    countryCode === 'UY' ? { scope: { owner, countryCode } } : undefined,
  );
  const [search, setSearch] = useState(initialSearch || '');
  const [activeTab, setActiveTab] = useState<FilterType>(
    initialTab === 'labor' || initialTab === 'material' || initialTab === 'all' ? initialTab : 'all'
  );
  const [filters, setFilters] = useState(() => ({
    ...ALL_CATALOG_FILTERS, rubro: displayedRubroKey(normalizeRubroText(initialRubro)) || 'all',
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cagpGroup, setCagpGroup] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab === 'labor' || initialTab === 'material' || initialTab === 'all') {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const hasCagp = countryCode !== 'UY';
  const catalog = useMemo(() => withMaterialReferences(hasCagp ? [...(items || []), ...CAGP_LABOR_ITEMS] : items), [items, hasCagp]);
  const categories = useMemo(() => buildMasterRubroOptions(activeTab === 'material'
    ? catalog.filter(item => item.type !== 'labor') : activeTab === 'labor' ? catalog.filter(item => item.type === 'labor') : catalog), [activeTab, catalog]);
  const rubro = categories.find(category => category.key === filters.rubro);
  const selectedCategory = rubro?.key ?? 'all';
  const pipeType = activeTab === 'material' && canFilterPipeType(selectedCategory) ? filters.pipeType : 'all';
  const pipe = pipeTypeOptions.find(option => option.key === pipeType);
  const appliedFilters = [
    ...(rubro ? [{ key: 'rubro', label: rubro.label, onClear: () => setFilters(current => ({ ...current, rubro: 'all' })) }] : []),
    ...(pipe ? [{ key: 'pipe', label: pipe.label, onClear: () => setFilters(current => ({ ...current, pipeType: 'all' })) }] : []),
  ];

  const findItems = useMemo(() => createMasterItemSearch(catalog), [catalog]);
  const activeCagp = activeTab !== 'material' && hasCagp ? cagpGroup : null;
  const baseFilteredItems = useMemo(() => findItems(search).filter(item => matchesCatalogRubro(item, selectedCategory)
    && (!activeCagp || isCagpLaborItem(item) && item.cagpReference.group === activeCagp)),
  [findItems, search, selectedCategory, activeCagp]);

  const filteredItems = useMemo(() => {
    if (activeTab === 'labor') return baseFilteredItems.filter((item) => item.type === 'labor');
    if (activeTab === 'material') {
      return baseFilteredItems.filter(item => item.type !== 'labor' && matchesPipeType(item, pipeType));
    }

    return baseFilteredItems;
  }, [baseFilteredItems, activeTab, pipeType]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activeTab, search, selectedCategory, pipeType, activeCagp]);

  const renders = useCatalogRenders(filteredItems, false);
  const showPriceStatus = (activeTab !== 'labor' || hasCagp) && !items && error;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" />

      <ScreenHeader showBack rightAction={
        <HeaderIconButton name="refresh-outline" label="Actualizar catálogo y renders" onPress={() => { void refetch(); void renders.retry(); }} />
      } />
      <View style={styles.content}>
        <View style={styles.controls}>
          <View style={styles.filterRow}>
            <CatalogSearchBar label="Buscar material o servicio" placeholder="Buscá material, servicio o rubro"
              value={search} onChange={setSearch} />
          </View>
          <View style={styles.filterRow}>
            <View style={styles.tabsContainer} accessibilityRole="tablist" accessibilityLabel="Tipo de referencia">
              {TABS.map(({ type, label }) => {
                const selected = activeTab === type;
                return <Pressable key={type} accessibilityRole="tab" accessibilityLabel={label}
                  accessibilityState={{ selected }} aria-selected={selected}
                  style={[styles.tab, type !== 'all' && styles.widerTab, selected && styles.tabActive]}
                  onPress={() => { Keyboard.dismiss(); setActiveTab(type); }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tabText, selected && styles.tabTextActive]}>{label}</Text>
                </Pressable>;
              })}
            </View>
            <CatalogFilterButton active={appliedFilters.length > 0} expanded={filtersOpen}
              onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }} />
          </View>
          <CatalogFilterChips rows={appliedFilters} />
          {activeTab !== 'material' && hasCagp ? <CagpCatalogFilter items={CAGP_LABOR_ITEMS} value={cagpGroup} onChange={group => {
            Keyboard.dismiss();
            setCagpGroup(group);
            setSearch('');
            setFilters(ALL_CATALOG_FILTERS);
            if (group) setActiveTab('labor');
          }} /> : null}
        </View>

        {isLoading && activeTab === 'labor' && !hasCagp ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.centerHint}>Cargando catalogo...</Text>
          </View>
        ) : error && !items && activeTab === 'labor' && !hasCagp ? (
          <EmptyState icon="cloud-offline-outline" title="Sin conexion" message="No pudimos cargar los precios." />
        ) : (
          <FlatList
            ref={list}
            data={filteredItems}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <CatalogItem
                item={item}
                preview={renders.previews.get(item.id)}
                onPress={(selectedItem) => {
                  // @ts-ignore
                  navigation.navigate('ItemDetail', { item: selectedItem });
                }}
              />
            )}
            {...brandScroll({ contentContainerStyle: styles.listContent, belowControls: true })}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            refreshing={isRefetching || renders.loading}
            onRefresh={() => { void refetch(); void renders.retry(); }}
            ListHeaderComponent={showPriceStatus || renders.error ? <View style={styles.notices}>
              {showPriceStatus ? <Text style={styles.centerHint}>Precios sin actualizar. Podés consultar las fichas precargadas.</Text> : null}
              {renders.error ? <Pressable accessibilityRole="button" accessibilityLabel="Reintentar renders"
                onPress={() => void renders.retry()} style={styles.renderNotice}>
                <Ionicons name="refresh-outline" size={18} color="#9A4C00" /><Text style={styles.renderNoticeText}>{renders.error}</Text>
              </Pressable> : null}
            </View> : null}
            ListEmptyComponent={
              <EmptyState icon="search-outline" title="Sin resultados" message={search.trim()
                ? `No encontramos coincidencias para "${search}".` : 'No encontramos partidas con estos filtros.'} />
            }
          />
        )}
      </View>
      {filtersOpen ? <CatalogFilterSheet categories={categories}
        materials={activeTab === 'material'} filters={{ ...filters, rubro: selectedCategory }}
        onClose={() => setFiltersOpen(false)} onApply={next => {
          setCagpGroup(null);
          setFilters(next);
          setFiltersOpen(false);
        }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 14 },
  controls: { flexShrink: 0, gap: 8, paddingTop: 4, paddingBottom: 8 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  centerHint: { fontFamily: FONTS.body, color: COLORS.textLight, fontSize: 12 },
  filterRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  tabsContainer: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 2,
    borderRadius: LAYOUT.controlRadius,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: LAYOUT.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderRadius: LAYOUT.controlRadius - 1,
  },
  widerTab: { flex: 1.38 },
  tabActive: { backgroundColor: COLORS.brand },
  tabText: {
    color: COLORS.textLight,
    fontFamily: FONTS.subtitle,
    fontSize: 12,
    textAlign: 'center',
  },
  tabTextActive: { color: COLORS.white, fontFamily: FONTS.title },
  listContent: { paddingBottom: 24 },
  notices: { gap: 6, paddingBottom: 8 },
  renderNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: '#FFF2DE', borderRadius: 12 },
  renderNoticeText: { flex: 1, color: '#9A4C00', fontFamily: FONTS.body, fontSize: 12 },
});
