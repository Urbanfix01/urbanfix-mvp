import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMasterItems } from '../hooks/useCatalog';
import { resolveCatalogWork } from '../materials/catalogWorkBindings';
import { canonicalizeMasterItemUnit, createMasterItemSearch, formatMasterItemUnitLabel } from '../utils/masterItems';
import { formatRubroLabel, PLUMBING_SUBRUBROS, plumbingSubrubro, type PlumbingSubrubro } from '../utils/rubros';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import { Action, Field, Notice, TEAL, ui, type IconName } from './ProjectUI';
import { matchesProjectTrade, type ProjectTrade } from './projectWorkType';
import { PROJECT_CALCULATORS, projectCalculatorForTrade, type ProjectCalculator } from './projectCalculators';
import type { ProjectQuoteEntry } from './projectQuote';
import type { ProjectScope } from './projectWorkspace';

const PAGE_SIZE = 5;
const SUBRUBRO_OPTIONS = [
  { key: 'all' as const, label: 'Todas' },
  ...PLUMBING_SUBRUBROS.map(key => ({ key, label: formatRubroLabel(key) })),
];

function Tool({ icon, title, description, onPress }: { icon: IconName; title: string; description: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title}
    style={({ pressed }) => [ui.action, styles.tool, pressed && ui.pressed]} onPress={onPress}>
    <View style={styles.icon}><Ionicons name={icon} color={TEAL} size={19} /></View>
    <View style={styles.copy}><Text style={ui.actionText}>{title}</Text><Text style={ui.muted}>{description}</Text></View>
    <Ionicons name="chevron-forward" color={TEAL} size={17} />
  </Pressable>;
}

export default function ProjectTradeWorkspace({ scope, trade, onPlan, onQuote, onPreview, onCalculate, children }: {
  scope: ProjectScope;
  trade: ProjectTrade;
  onPlan?: () => void;
  onQuote: (entry?: ProjectQuoteEntry) => void;
  onPreview: (workId: string, name: string) => void;
  onCalculate: (calculator: ProjectCalculator) => void;
  children?: React.ReactNode;
}) {
  const { data, isLoading, isError, isFetching, refetch } = useMasterItems({ scope });
  const [search, setSearch] = useState('');
  const [subrubro, setSubrubro] = useState<PlumbingSubrubro | 'all'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [only3D, setOnly3D] = useState(false);
  const items = useMemo(() => (data ?? []).filter(item => matchesProjectTrade(item, trade.key)), [data, trade.key]);
  const canFilterSubrubro = trade.key === 'plomeria';
  const subrubroItems = useMemo(() => canFilterSubrubro && subrubro !== 'all'
    ? items.filter(item => plumbingSubrubro(item) === subrubro) : items, [items, canFilterSubrubro, subrubro]);
  const findItems = useMemo(() => createMasterItemSearch(subrubroItems), [subrubroItems]);
  const previews = useMemo(() => new Map(items.map(item => [item.id, resolveCatalogWork(item)?.model])), [items]);
  const units = useMemo(() => new Set(items.map(item => canonicalizeMasterItemUnit(item.unit))), [items]);
  const filtered = findItems(search).filter(item => !only3D || previews.get(item.id));
  const canQuote = scope.countryCode === 'AR';
  const currency = canQuote ? 'ARS' : 'UYU';
  const hasPreviews = [...previews.values()].some(Boolean);
  const calculator = projectCalculatorForTrade(trade.key);
  const tool = calculator ? PROJECT_CALCULATORS[calculator] : undefined;

  return <View style={styles.workspace}>
    <View style={styles.banner}>
      <Text accessibilityRole="header" style={styles.title}>{trade.label}</Text>
      {canQuote ? <Action title="Armar presupuesto" icon="document-text-outline" primary onPress={() => onQuote()} />
        : <Text style={ui.muted}>El editor de presupuestos de la app funciona en ARS.</Text>}
    </View>
    {children}
    {calculator || onPlan || canQuote && (units.has('m2') || units.has('m3')) ? <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Herramientas</Text>
      {tool && calculator ? <Tool icon={tool.icon} title={tool.title} description={tool.description}
        onPress={() => onCalculate(calculator)} /> : null}
      {canQuote && units.has('m2') ? <Tool icon="calculator-outline" title="Calcular superficies" description="Medidas, puertas y ventanas"
        onPress={() => onQuote({ kind: 'calculator', unit: 'm2' })} /> : null}
      {canQuote && units.has('m3') ? <Tool icon="calculator-outline" title="Calcular volumen" description="Cantidad de mano de obra en m³"
        onPress={() => onQuote({ kind: 'calculator', unit: 'm3' })} /> : null}
      {onPlan ? <Tool icon="create-outline" title="Plano libre" description="Dibujar y revisar el proyecto" onPress={onPlan} /> : null}
    </View> : null}
    <View style={styles.section}>
      <View style={[ui.row, styles.catalogHeading]}>
        <Text accessibilityRole="header" style={[styles.heading, styles.copy]}>Partidas del rubro</Text>
        {data ? <Text style={ui.muted} accessibilityLiveRegion="polite">
          {filtered.length} {filtered.length === 1 ? 'partida' : 'partidas'}
        </Text> : null}
      </View>
      {isLoading ? <ActivityIndicator accessibilityLabel="Cargando partidas del rubro" color={TEAL} /> : null}
      {isError && !data ? <>
        <Notice text="No pudimos cargar las partidas del catálogo." />
        <Action title="Reintentar partidas" busy={isFetching} onPress={() => void refetch()} />
      </> : null}
      {items.length ? <>
        {canFilterSubrubro ? <View style={styles.subrubros}>
          <Text style={ui.muted}>Subrubro</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Subrubros de Plomería" style={styles.subrubroOptions}>
            {SUBRUBRO_OPTIONS.map(({ key, label }) => <Pressable key={key} accessibilityRole="radio"
              accessibilityLabel={label} accessibilityState={{ checked: subrubro === key }} aria-checked={subrubro === key}
              style={({ pressed }) => [ui.action, styles.subrubro, subrubro === key && styles.filterSelected, pressed && ui.pressed]}
              onPress={() => { setSubrubro(key); setLimit(PAGE_SIZE); }}>
              {subrubro === key ? <Ionicons name="checkmark" color={TEAL} size={16} /> : null}
              <Text style={[ui.actionText, styles.subrubroLabel]}>{label}</Text>
            </Pressable>)}
          </View>
        </View> : null}
        <Field label="Buscar partida del rubro" placeholder="Buscá por tarea" value={search}
          onChangeText={text => { setSearch(text); setLimit(PAGE_SIZE); }} />
        {hasPreviews ? <Pressable accessibilityRole="switch" accessibilityLabel="Solo partidas con vista 3D"
          accessibilityState={{ checked: only3D }} aria-checked={only3D}
          style={[ui.action, styles.filter, only3D && styles.filterSelected]}
          onPress={() => { setOnly3D(value => !value); setLimit(PAGE_SIZE); }}>
          <Ionicons name="cube-outline" color={TEAL} size={16} /><Text style={ui.actionText}>Con vista 3D</Text>
        </Pressable> : null}
        {filtered.slice(0, limit).map(item => {
          const price = Number(item.suggested_price), unit = formatMasterItemUnitLabel(item.unit);
          const model = previews.get(item.id);
          return <View style={styles.item} key={item.id}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={ui.muted}>{price > 0 && Number.isFinite(price) ? price.toLocaleString('es-AR', { style: 'currency', currency }) : 'Precio a definir'}{unit ? ` / ${unit}` : ''}</Text>
            {model || canQuote ? <View style={styles.actions}>
              {model ? <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${item.name} en 3D`}
                onPress={() => onPreview(model, item.name)} style={[ui.action, styles.itemAction]}>
                <Ionicons name="cube-outline" color={TEAL} size={16} /><Text style={ui.actionText}>Ver en 3D</Text>
              </Pressable> : null}
              {canQuote ? <Pressable accessibilityRole="button" accessibilityLabel={`Cotizar ${item.name}`}
                onPress={() => onQuote({ kind: 'catalog', itemId: item.id })} style={[ui.action, styles.itemAction, styles.quoteAction]}>
                <Ionicons name="add" color={TEAL} size={17} /><Text style={ui.actionText}>Cotizar</Text>
              </Pressable> : null}
            </View> : null}
          </View>;
        })}
        {filtered.length > limit ? <Action title="Ver más partidas" onPress={() => setLimit(value => value + PAGE_SIZE)} /> : null}
        {!filtered.length ? <Text style={ui.muted}>No encontramos partidas con esos filtros.</Text> : null}
      </> : data ? <Text style={ui.muted}>No hay partidas activas para este rubro en el catálogo del proyecto.</Text> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  workspace: { gap: 18, marginBottom: 10 },
  banner: { padding: 14, gap: 12, backgroundColor: COLORS.accentSoft, borderRadius: LAYOUT.cardRadius },
  title: { color: COLORS.brand, fontSize: 19, fontFamily: FONTS.title },
  section: { gap: 8 },
  heading: { color: COLORS.brand, fontSize: 16, fontFamily: FONTS.title },
  catalogHeading: { justifyContent: 'space-between' },
  tool: { justifyContent: 'flex-start', paddingVertical: 8 },
  icon: { width: 34, height: 34, borderRadius: 9, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  copy: { minWidth: 0, flex: 1 },
  filter: { alignSelf: 'flex-start', marginTop: -12 },
  filterSelected: { borderColor: TEAL, backgroundColor: COLORS.accentSoft },
  subrubros: { gap: 6, marginBottom: 4 },
  subrubroOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subrubro: { flexBasis: '47%', flexGrow: 1, minHeight: LAYOUT.touchTarget, paddingHorizontal: 8 },
  subrubroLabel: { fontSize: 13, textAlign: 'center', flexShrink: 1 },
  item: { padding: 12, gap: 4, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  itemName: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  itemAction: { minHeight: LAYOUT.touchTarget, paddingVertical: 6 },
  quoteAction: { backgroundColor: COLORS.accentSoft },
});
