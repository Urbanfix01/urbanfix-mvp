import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { SkeletonBlock } from '../../components/molecules/SkeletonBlock';
import { operationMoney } from '../../services/professionalOperationFields';
import { COLORS, FONTS } from '../../utils/theme';

export type DashboardTrendPoint = {
  key: string;
  label: string;
  timestamp: number;
  total: number;
  pending: number;
  paid: number;
  paidCumulative: number;
};

const TREND_COLORS = { total: COLORS.brand, pending: '#A45A0B', paid: '#04765B' };
const series = [
  { key: 'total', label: 'Presupuestado', color: TREND_COLORS.total },
  { key: 'pending', label: 'Pendiente', color: TREND_COLORS.pending },
  { key: 'paidCumulative', label: 'Cobros acumulados', color: TREND_COLORS.paid },
] as const;

const chartHeight = 168;
const plotTop = 20;
const plotBottom = 141;
const plotLeft = 12;
const dayInMs = 86_400_000;
const tickFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const chartDay = (timestamp: number) => {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
};
const compact = (value: number) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`;
  if (value >= 1000) return `${Math.round(value / 1000)} mil`;
  return String(Math.round(value));
};

function TrendPlot({ width, points, selected, cashAvailable }: {
  width: number;
  points: DashboardTrendPoint[];
  selected: DashboardTrendPoint;
  cashAvailable: boolean;
}) {
  const visibleSeries = cashAvailable ? series : series.slice(0, 2);
  const max = Math.max(1, ...points.map(point => Math.max(...visibleSeries.map(line => point[line.key]))));
  const first = chartDay(points[0].timestamp);
  const end = chartDay(points[points.length - 1].timestamp);
  const days = (end - first) / dayInMs;
  const right = width - plotLeft;
  const plotX = (day: number) => plotLeft + (days ? (day - first) / (end - first) : 0.5) * (right - plotLeft);
  const plotY = (amount: number) => plotBottom - amount / max * (plotBottom - plotTop);
  const selectedX = plotX(chartDay(selected.timestamp));
  const tickCount = Math.min(4, days + 1);
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const offset = tickCount === 1 ? 0 : Math.round(index * days / (tickCount - 1));
    return first + offset * dayInMs;
  });

  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    <Svg width={width} height={chartHeight}>
      {[max, max / 2, 0].map(value => <React.Fragment key={value}>
        <Line x1={plotLeft} x2={right} y1={plotY(value)} y2={plotY(value)} stroke={COLORS.border} strokeWidth={1} />
        <SvgText x={plotLeft} y={plotY(value) - 4} fill={COLORS.textSecondary} fontFamily={FONTS.subtitle} fontSize={10}>
          {compact(value)}
        </SvgText>
      </React.Fragment>)}
      {ticks.map(day => <SvgText key={day} x={plotX(day)} y={160}
        fill={COLORS.textSecondary} fontFamily={FONTS.subtitle} fontSize={10}
        textAnchor={days === 0 ? 'middle' : day === first ? 'start' : day === end ? 'end' : 'middle'}>
        {tickFormat.format(day)}
      </SvgText>)}
      <Line x1={selectedX} x2={selectedX} y1={plotTop} y2={plotBottom} stroke={COLORS.textLight} strokeDasharray="3 4" />
      {visibleSeries.map(line => <React.Fragment key={line.key}>
        <Polyline points={points.map(point => `${plotX(chartDay(point.timestamp))},${plotY(point[line.key])}`).join(' ')}
          fill="none" stroke={line.color} strokeWidth={2.5} strokeLinejoin="round" />
        <Circle cx={selectedX} cy={plotY(selected[line.key])} r={4} fill={line.color} stroke={COLORS.card} strokeWidth={1.5} />
      </React.Fragment>)}
    </Svg>
  </View>;
}

export default function DashboardTrend({ points, recent, cashAvailable }: {
  points: DashboardTrendPoint[];
  recent: DashboardTrendPoint[];
  cashAvailable: boolean;
}) {
  const [selectedKey, setSelectedKey] = useState<string>();
  const [width, setWidth] = useState(0);
  const selected = recent.find(point => point.key === selectedKey) ?? recent[recent.length - 1];
  const year = selected ? new Date(selected.timestamp).getFullYear() : new Date().getFullYear();
  const hasAmounts = points.some(point => point.total > 0 || point.pending > 0 || (cashAvailable && point.paidCumulative > 0));

  if (!selected || !hasAmounts) {
    return <Text style={styles.empty}>Todavía no hay importes para graficar en {year}.</Text>;
  }

  return <View style={styles.section}>
    <View style={styles.plot}>
      <View style={styles.legend}>
        {series.filter(line => line.key !== 'paidCumulative' || cashAvailable).map(line => <View key={line.key} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: line.color }]} />
          <Text style={styles.label}>{line.label}</Text>
        </View>)}
      </View>
      <Text style={styles.year}>{year} · ARS</Text>
      <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {width > plotLeft * 2
          ? <TrendPlot width={width} points={points} selected={selected} cashAvailable={cashAvailable} />
          : <SkeletonBlock height={chartHeight} radius={10} />}
      </View>
    </View>

    <Text accessibilityRole="header" style={styles.heading}>Detalle por fecha</Text>
    <View style={styles.dates}>
      {recent.map(point => {
        const active = point.key === selected.key;
        return <Pressable key={point.key} accessibilityRole="button" accessibilityState={{ selected: active }}
          aria-pressed={active}
          onPress={() => setSelectedKey(point.key)} style={[styles.date, active && styles.dateActive]}>
          <Text style={[styles.dateLabel, active && styles.dateLabelActive]}>{point.label}</Text>
        </Pressable>;
      })}
    </View>
    <View style={styles.details} accessibilityLiveRegion="polite">
      {series.map(line => <View key={line.key} style={styles.amountRow}>
        <Text style={styles.amountLabel}>{line.label}</Text>
        <Text style={styles.amount}>
          {line.key === 'paidCumulative' && !cashAvailable ? 'Sin confirmar' : operationMoney(selected[line.key])}
        </Text>
      </View>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  plot: { backgroundColor: COLORS.background, borderRadius: 14, padding: 10, gap: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 5 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontFamily: FONTS.subtitle, fontSize: 11, color: COLORS.textSecondary },
  year: { fontFamily: FONTS.title, fontSize: 11, color: COLORS.brand, marginTop: 3 },
  heading: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.text },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  date: { minHeight: 44, justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 9 },
  dateActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brand },
  dateLabel: { fontFamily: FONTS.subtitle, color: COLORS.brand, fontSize: 12 },
  dateLabelActive: { color: COLORS.white, fontFamily: FONTS.title },
  details: { backgroundColor: COLORS.background, padding: 10, borderRadius: 12, gap: 8 },
  amountRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 10, rowGap: 3 },
  amountLabel: { flexShrink: 1, fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.textSecondary },
  amount: { maxWidth: '100%', fontFamily: FONTS.title, fontSize: 13, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  empty: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
});
