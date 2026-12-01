import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Calendar, LocaleConfig } from 'react-native-calendars';
import { operationDay } from '../../services/professionalOperationFields';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

LocaleConfig.locales.es = {
  monthNames: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  monthNamesShort: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  dayNames: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  dayNamesShort: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], today: 'Hoy',
};
LocaleConfig.defaultLocale = 'es';

type Props = {
  day: string;
  month: string;
  today: string;
  activity?: { day: string; events: number; tasks: number }[];
  onDay: (day: string) => void;
  onMonth: (month: string) => void;
  onToday: () => void;
};

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fullDay = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const monthLabel = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });
const localDate = (day: string) => new Date(`${day}T12:00:00`);
const shiftDate = (date: Date, days: number) => {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
};
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
export const agendaDayLabel = (day: string) => capitalize(fullDay.format(localDate(day)));

const calendarTheme = {
  calendarBackground: COLORS.card,
  selectedDayBackgroundColor: COLORS.brand,
  selectedDayTextColor: COLORS.white,
  arrowColor: COLORS.brand,
  monthTextColor: COLORS.brand,
  dayTextColor: COLORS.text,
  todayTextColor: '#985006',
  dotColor: '#985006',
  selectedDotColor: COLORS.white,
  textDayFontFamily: FONTS.body,
  textMonthFontFamily: FONTS.title,
  textDayHeaderFontFamily: FONTS.subtitle,
};

export function AgendaDayPicker({ day, month, today, activity = [], onDay, onMonth, onToday }: Props) {
  const [expanded, setExpanded] = useState(false);
  const current = localDate(day);
  const monday = shiftDate(current, -((current.getDay() + 6) % 7));
  const marked = Object.fromEntries(activity.filter(row => row.events || row.tasks).map(row => [row.day, { marked: true, selected: row.day === day }]));
  marked[day] = { marked: Boolean(marked[day]?.marked), selected: true };
  const chooseDay = (value: string) => {
    setExpanded(false);
    onDay(value);
  };

  return <View style={styles.container}>
    <View style={styles.controls}>
      <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Volver a la vista semanal' : 'Mostrar calendario mensual'}
        accessibilityState={{ expanded }} aria-expanded={expanded} style={styles.month} onPress={() => setExpanded(open => !open)}>
        <Ionicons name="calendar-outline" size={18} color={COLORS.brand} />
        <Text numberOfLines={2} style={styles.monthLabel}>{expanded ? 'Vista semanal' : capitalize(monthLabel.format(current))}</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={COLORS.brand} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Hoy" style={styles.today}
        onPress={() => { setExpanded(false); onToday(); }}>
        <Text style={styles.todayLabel}>Hoy</Text>
      </Pressable>
      {!expanded && [-7, 7].map(offset => <Pressable key={offset} accessibilityRole="button"
        accessibilityLabel={offset < 0 ? 'Semana anterior' : 'Semana siguiente'} style={styles.arrow}
        onPress={() => onDay(operationDay(shiftDate(current, offset)))}>
        <Ionicons name={offset < 0 ? 'chevron-back' : 'chevron-forward'} size={18} color={COLORS.brand} />
      </Pressable>)}
    </View>
    {expanded ? <Calendar key={month} current={`${month}-01`} firstDay={1} theme={calendarTheme}
      markedDates={marked} onDayPress={({ dateString }: { dateString: string }) => chooseDay(dateString)}
      onMonthChange={({ dateString }: { dateString: string }) => onMonth(dateString.slice(0, 7))} /> : (
      <View style={styles.week}>
        {weekdays.map((weekday, index) => {
          const date = shiftDate(monday, index);
          const value = operationDay(date);
          const selected = value === day;
          const hasActivity = marked[value]?.marked;
          return <Pressable key={value} accessibilityRole="button" accessibilityLabel={agendaDayLabel(value)}
            accessibilityState={{ selected }} accessibilityHint={hasActivity ? 'Con actividad' : undefined}
            style={[styles.day, value === today && styles.currentDay, selected && styles.selectedDay]}
            onPress={() => chooseDay(value)}>
            <Text style={[styles.weekday, selected && styles.selectedText]}>{weekday}</Text>
            <Text style={[styles.date, selected && styles.selectedText]}>{date.getDate()}</Text>
            <View style={[styles.dot, hasActivity && (selected ? styles.selectedDot : styles.activityDot)]} />
          </Pressable>;
        })}
      </View>
    )}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 5, padding: 8, backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  month: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, flexDirection: 'row', gap: 6, alignItems: 'center', paddingLeft: 4 },
  monthLabel: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13 },
  today: { minWidth: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, borderRadius: 10,
    backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  todayLabel: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12 },
  arrow: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 3 },
  day: { flex: 1, minWidth: 0, minHeight: 58, gap: 2, alignItems: 'center', justifyContent: 'center', borderRadius: 10,
    borderWidth: 1, borderColor: 'transparent' },
  currentDay: { borderColor: COLORS.primary, backgroundColor: COLORS.accentSoft },
  selectedDay: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  weekday: { color: COLORS.textLight, fontFamily: FONTS.subtitle, fontSize: 10 },
  date: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16, fontVariant: ['tabular-nums'] },
  selectedText: { color: COLORS.white },
  dot: { width: 5, height: 5, borderRadius: 3 },
  activityDot: { backgroundColor: '#985006' },
  selectedDot: { backgroundColor: COLORS.white },
});
