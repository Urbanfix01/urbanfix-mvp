import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Action } from '../../projects/ProjectUI';
import { operationDay, operationLocalTime } from '../../services/professionalOperations';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { agendaDayLabel } from './AgendaDayPicker';

type Props = {
  day: string;
  time: string;
  minimumDay: string;
  disabled: boolean;
  end?: boolean;
  onDay: (day: string) => void;
  onTime: (time: string) => void;
};

export function AgendaDateTimeFields({ day, time, minimumDay, disabled, end = false, onDay, onTime }: Props) {
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const dateLabel = end ? 'Fecha de fin' : 'Fecha del turno';
  const timeLabel = end ? 'Hora de fin' : 'Hora del turno';
  const fallbackTime = '09:00';
  return <View style={styles.fields}>
    <View style={styles.row}>
      <View style={styles.column}>
        <Text style={styles.label}>{end ? dateLabel : 'Fecha'}</Text>
        {Platform.OS === 'web' ? <input aria-label={dateLabel} type="date" min={minimumDay} disabled={disabled}
          value={day} onChange={event => onDay(event.currentTarget.value)} style={webInput} /> :
          <Pressable accessibilityRole="button" accessibilityLabel={dateLabel} disabled={disabled}
            onPress={() => setPicker('date')} style={styles.input}>
            <Text style={styles.value}>{agendaDayLabel(day)}</Text>
          </Pressable>}
      </View>
      <View style={styles.column}>
        <Text style={styles.label}>{end ? timeLabel : 'Hora'}</Text>
        {Platform.OS === 'web' ? <input aria-label={timeLabel} type="time" disabled={disabled}
          value={time} onChange={event => onTime(event.currentTarget.value)} style={webInput} /> :
          <Pressable accessibilityRole="button" accessibilityLabel={timeLabel} disabled={disabled}
            onPress={() => setPicker('time')} style={styles.input}>
            <Text style={styles.value}>{time || 'Elegir hora'}</Text>
          </Pressable>}
      </View>
    </View>
    {picker && !disabled && Platform.OS !== 'web' ? <>
      <DateTimePicker mode={picker} value={new Date(`${day || minimumDay}T${time || fallbackTime}`)}
        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
        minimumDate={picker === 'date' ? new Date(`${minimumDay}T00:00:00`) : undefined}
        onChange={(event, value) => {
          if (Platform.OS !== 'ios') setPicker(null);
          if (event.type === 'dismissed' || !value) return;
          if (picker === 'date') onDay(operationDay(value));
          else onTime(operationLocalTime(value.toISOString()).slice(11));
        }} />
      {Platform.OS === 'ios' ? <Action title="Listo" onPress={() => {
        if (picker === 'time' && !time) onTime(fallbackTime);
        setPicker(null);
      }} /> : null}
    </> : null}
  </View>;
}

const webInput: React.CSSProperties = {
  boxSizing: 'border-box', width: '100%', minWidth: 0, minHeight: LAYOUT.touchTarget, padding: 7,
  font: '14px system-ui, sans-serif', color: COLORS.text, background: COLORS.card,
  border: `1px solid ${COLORS.border}`, borderRadius: LAYOUT.controlRadius,
};
const styles = StyleSheet.create({
  fields: { gap: 9 },
  row: { flexDirection: 'row', gap: 9 },
  column: { flex: 1, minWidth: 0, gap: 6 },
  label: { fontFamily: FONTS.subtitle, fontSize: 13, color: COLORS.brand },
  input: { minHeight: LAYOUT.touchTarget, padding: 8, justifyContent: 'center', borderWidth: 1,
    borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.background },
  value: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.brand },
});
