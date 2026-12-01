import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Action, Field, Notice } from '../../projects/ProjectUI';
import { operationDay, operationLocalTime, professionalOperations, visitFields } from '../../services/professionalOperations';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { AgendaDateTimeFields } from './AgendaDateTimeFields';
import { OperationSheet, OperationState, useOperationAction, useOperationResource } from './OperationUI';

export function ProfessionalSchedule({ owner, kind, id, close, onSaved }: {
  owner: string; kind: string; id: string; close: () => void; onSaved: (startsAt: string) => void;
}) {
  const resource = useOperationResource(owner, `agenda-target:${kind}:${id}`, () => professionalOperations.target(owner, kind, id).then(target => ({ owner, target })));
  const today = operationDay();
  const [day, setDay] = useState(today), [time, setTime] = useState('');
  const [endDay, setEndDay] = useState(''), [endTime, setEndTime] = useState('');
  const [notes, setNotes] = useState(''), [details, setDetails] = useState(false);
  const hydrated = useRef(''), action = useOperationAction(`${owner}:schedule:${kind}:${id}`, resource.saved), target = resource.data?.target;
  const isRequest = kind === 'request';
  const updating = Boolean(target?.starts_at);
  const locked = action.busy || action.blocked || resource.saved || !target?.can_schedule;

  React.useEffect(() => {
    if (!target) return;
    const versionKey = `${target.version}:${target.appointment_id || ''}:${target.updated_at || ''}`;
    if (hydrated.current === versionKey) return;
    hydrated.current = versionKey;
    const start = operationLocalTime(target.starts_at);
    const end = operationLocalTime(target.ends_at);
    setDay(start.slice(0, 10) || today);
    setTime(start.slice(11));
    setEndDay(end.slice(0, 10));
    setEndTime(end.slice(11));
    setNotes(target.notes || '');
    setDetails(Boolean(end));
  }, [target, today]);

  const save = () => {
    if (!target || locked) return;
    let dates: ReturnType<typeof visitFields>;
    try {
      dates = visitFields({
        starts_at: `${day}T${time}`,
        ends_at: endTime ? `${endDay || day}T${endTime}` : '',
        notes: isRequest ? notes : '',
      });
    } catch (failure) {
      action.setError(failure instanceof Error ? failure.message : 'Revisá el horario.');
      return;
    }
    void action.run(async () => {
      await professionalOperations.schedule(owner, target, dates);
      if (action.isCurrent()) onSaved(dates.starts_at);
    });
  };

  const saveLabel = updating ? 'Guardar horario' : 'Agendar turno';
  const detailsLabel = isRequest ? 'Hora de fin y notas (opcional)' : 'Hora de fin (opcional)';
  return <OperationSheet title={updating ? 'Cambiar horario' : 'Agendar turno'} close={close} locked={action.busy}>
    <View style={styles.scheduleForm}>
      <OperationState resource={resource} />
      {target ? <>
        <View style={[styles.card, styles.scheduleCard]}>
          <View>
            <Text style={styles.cardTitle}>{target.title}</Text>
            {target.client_name && target.client_name !== target.title ? <Text style={styles.detail}>{target.client_name}</Text> : null}
          </View>
          <AgendaDateTimeFields day={day} time={time} minimumDay={today} disabled={locked} onDay={setDay} onTime={setTime} />
        </View>
        <View style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityLabel={detailsLabel} accessibilityState={{ expanded: details }}
            onPress={() => setDetails(value => !value)} style={styles.detailsToggle}>
            <Text style={styles.rescheduleText}>{detailsLabel}</Text>
            <Ionicons name={details ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.brand} />
          </Pressable>
          {details ? <View style={styles.scheduleOptions}>
            <AgendaDateTimeFields day={endDay || day} time={endTime} minimumDay={day >= today ? day : today}
              disabled={locked} end onDay={setEndDay} onTime={setEndTime} />
            {endTime ? <Action title="Quitar hora de fin" disabled={locked} onPress={() => { setEndTime(''); setEndDay(''); }} /> : null}
            {isRequest ? <Field label="Notas de coordinación" value={notes} onChangeText={setNotes} multiline maxLength={1000} editable={!locked} /> : null}
          </View> : null}
        </View>
        {!target.can_schedule ? <Notice text="El estado actual no permite cambiar esta fecha." /> : null}
        {isRequest && target.can_schedule ? <Text style={styles.detail}>Se avisará al cliente en su solicitud.</Text> : null}
      </> : null}
      <Notice text={action.error} />
      {action.blocked || resource.error ? <Action title="Actualizar estado" onPress={() => {
        action.reset();
        resource.refresh();
      }} /> : target ? <Action title={saveLabel} icon="calendar-outline" primary busy={action.busy} disabled={locked} onPress={save} /> : null}
    </View>
  </OperationSheet>;
}

const styles = StyleSheet.create({
  scheduleForm: { gap: 10, marginBottom: 10 },
  card: { backgroundColor: COLORS.card, borderRadius: 15, borderWidth: 1, borderColor: COLORS.border },
  scheduleCard: { gap: 12, padding: 12 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 19 },
  detail: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  detailsToggle: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, paddingHorizontal: 12 },
  scheduleOptions: { gap: 10, paddingHorizontal: 12, paddingBottom: 12 },
  rescheduleText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
});
