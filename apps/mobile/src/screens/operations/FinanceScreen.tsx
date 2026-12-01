import React, { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Field, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { cashReceiptDisplayDate, cashReceiptToday } from '../../services/cashReceiptFields';
import {
  deleteFinancePlan, entryMutation, expenseCategories, financeCategories, financeEntries, financeMoney, financePageSize, financePlans,
  planMutation, readMobileFinance, runFinanceMutation, scheduleMutation, voidFinanceMovement,
  type Category, type EntryKind, type FinancePlan, type FinanceRow, type FinanceSchedule, type FinanceSection, type PlanKind,
} from '../../services/mobileFinance';
import { CommercialMetric, CommercialTabs, MonthControl, commercial } from './CommercialUI';
import { OperationSheet } from './OperationUI';

const views = [{ key: 'summary', label: 'Resumen' }, { key: 'entries', label: 'Movimientos' },
  { key: 'debts', label: 'Deudas' }, { key: 'goals', label: 'Metas' }] as const;
type MainView = typeof views[number]['key'];
type ViewKey = MainView | 'fixed' | 'incomes';
type Editor = { type: 'entry'; kind: EntryKind; plan?: FinancePlan; schedule?: FinanceSchedule }
  | { type: 'plan'; kind: PlanKind; plan?: FinancePlan } | { type: 'schedule'; kind: 'fixed' | 'incomes'; schedule?: FinanceSchedule };
type Mutation = ReturnType<typeof entryMutation>;

const dateText = (value: string | null) => value ? cashReceiptDisplayDate(value) : '';
const isoText = (value: string) => value.trim().split('/').reverse().join('-');
const inputMoney = (value: number) => value ? (value / 100).toFixed(2).replace('.', ',') : '';
const queryKey = (owner: string) => ['mobile-finance', owner];

export default function FinanceScreen() {
  const owner = useProjectOwner(), saved = useSavedAccount(), navigation = useNavigation<any>(), cache = useQueryClient();
  const [month, setMonth] = useState(() => cashReceiptToday().slice(0, 7)), [view, setView] = useState<ViewKey>('summary');
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<Editor>(), [removing, setRemoving] = useState<FinanceRow>();
  const [feedback, setFeedback] = useState('');
  const section: FinanceSection = view === 'summary' ? 'entries' : view;
  const query = useQuery({ queryKey: [...queryKey(owner), month, section, page],
    queryFn: ({ signal }) => readMobileFinance(owner, month, section, page, signal), enabled: !saved, retry: false, staleTime: 15_000 });
  const data = saved || query.isError ? undefined : query.data;
  const refresh = () => { if (!saved) void query.refetch(); };
  const show = (next: ViewKey) => { setPage(0); setView(next); setFeedback(''); };
  const finish = (message: string, occurredOn?: string) => {
    if (occurredOn) { setMonth(occurredOn.slice(0, 7)); setPage(0); }
    setFeedback(message);
    setEditor(undefined);
    setRemoving(undefined);
    void cache.invalidateQueries({ queryKey: queryKey(owner) });
  };
  const addEntry = (kind: EntryKind) => setEditor({ type: 'entry', kind });
  const mainView: MainView = view === 'fixed' || view === 'incomes' ? 'summary' : view;

  return <View style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} action={<IconButton header name="refresh-outline" label="Actualizar Finanzas"
      onPress={refresh} disabled={query.isFetching || saved} />} />
    <BrandScrollView contentContainerStyle={[ui.content, commercial.content]} keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Finanzas" subtitle="Movimientos, deudas y metas" />
      <MonthControl month={month} onChange={value => { setPage(0); setMonth(value); setFeedback(''); }} />
      <CommercialTabs label="Vistas de Finanzas" options={views} value={mainView} onChange={show} />
      {feedback ? <Text style={commercial.feedback} accessibilityLiveRegion="polite">{feedback}</Text> : null}
      <Notice text={saved ? 'Conectate para consultar Finanzas.' : query.error?.message} />
      {!saved && query.isPending ? <ActivityIndicator accessibilityLabel="Cargando Finanzas" /> : null}
      {!saved && query.isError ? <Action title="Reintentar" onPress={refresh} /> : null}
      {data ? <>
        {view === 'summary' ? <>
          <View style={commercial.hero}>
            <Text style={commercial.heroLabel}>{data.balance === null ? 'Saldo del mes' : 'Saldo acumulado'}</Text>
            <Text style={commercial.heroValue}>{financeMoney(data.balance ?? data.monthlyBalance)}</Text>
          </View>
          <View style={commercial.metricRow}>
            <CommercialMetric label="Ingresos registrados" value={financeMoney(data.summary.income_cents)} />
            <CommercialMetric label="Gastos registrados" value={financeMoney(data.summary.expense_cents)} />
            <CommercialMetric label="Deudas pendientes" value={financeMoney(data.summary.debt_cents)} />
            <CommercialMetric label="Ahorro reservado" value={financeMoney(data.summary.reserved_cents)} />
          </View>
          <MovementActions add={addEntry} />
          <View style={commercial.surface}>
            <Text style={commercial.title}>Programados</Text>
            <View style={commercial.row}><Text style={ui.muted}>Ingresos previstos pendientes</Text>
              <Text style={commercial.amount}>{financeMoney(data.pendingIncome)}</Text></View>
            <Action title="Ver ingresos previstos" icon="calendar-outline" onPress={() => show('incomes')} />
            <View style={commercial.row}><Text style={ui.muted}>Gastos fijos pendientes</Text>
              <Text style={commercial.amount}>{financeMoney(data.summary.fixed_pending_cents)}</Text></View>
            <Action title="Ver gastos fijos" icon="calendar-outline" onPress={() => show('fixed')} />
          </View>
          <Action title="Ir a Caja" icon="wallet-outline" onPress={() => navigation.navigate('CashWorkspace')} />
        </> : <>
          {view === 'entries' ? <MovementActions add={addEntry} /> : null}
          {view === 'debts' || view === 'goals' ?
            <Action title={view === 'debts' ? 'Nueva deuda' : 'Nueva meta'} icon="add-outline" primary
              onPress={() => setEditor({ type: 'plan', kind: view === 'debts' ? 'debt' : 'saving' })} /> : null}
          {view === 'fixed' || view === 'incomes' ? <>
            <Text accessibilityRole="header" style={commercial.title}>{view === 'fixed' ? 'Gastos fijos' : 'Ingresos previstos'}</Text>
            <Action title={view === 'fixed' ? 'Programar gasto fijo' : 'Programar ingreso'} icon="add-outline" primary
              onPress={() => setEditor({ type: 'schedule', kind: view })} />
          </> : null}
          {data.rows.length === 0 ? <Text style={[commercial.surface, commercial.empty]}>
            {data.total ? 'No hay registros en esta página.' : 'Todavía no hay registros para esta vista.'}
          </Text> : null}
          {data.rows.map(row => <FinanceRecord key={row.id} row={row} onEdit={setEditor} onRemove={setRemoving} />)}
          {page > 0 || data.total > financePageSize ? <View style={commercial.metricRow}>
            <Action title="Anterior" disabled={page === 0} onPress={() => setPage(page - 1)} />
            <Action title="Siguiente" disabled={(page + 1) * financePageSize >= data.total} onPress={() => setPage(page + 1)} />
          </View> : null}
        </>}
      </> : null}
    </BrandScrollView>
    {editor && !saved ? <FinanceEditor owner={owner} month={month} editor={editor} close={() => setEditor(undefined)} onSaved={finish} /> : null}
    {removing && !saved ? <ConfirmFinanceRemoval owner={owner} row={removing} close={() => setRemoving(undefined)} onSaved={finish} /> : null}
  </View>;
}

function MovementActions({ add }: { add: (kind: EntryKind) => void }) {
  return <View style={commercial.metricRow}>
    <View style={commercial.grow}><Action title="Registrar ingreso" icon="add-outline" primary onPress={() => add('income')} /></View>
    <View style={commercial.grow}><Action title="Registrar gasto" icon="remove-outline" onPress={() => add('expense')} /></View>
  </View>;
}

function FinanceRecord({ row, onEdit, onRemove }: { row: FinanceRow; onEdit: (value: Editor) => void; onRemove: (value: FinanceRow) => void }) {
  if (row.type === 'entry') return <View style={commercial.surface}>
    <View style={commercial.row}><Text style={[commercial.title, commercial.grow]}>{row.description}</Text>
      <Text style={[commercial.amount, row.voided && { textDecorationLine: 'line-through' }]}>{financeMoney(row.amount)}</Text></View>
    <Text style={ui.muted}>{financeEntries[row.kind]} · {dateText(row.date)} · {financeCategories[row.category]}</Text>
    {row.voided ? <Text style={ui.muted}>Anulado</Text> :
      <Action title="Anular movimiento" icon="close-circle-outline" onPress={() => onRemove(row)} />}
  </View>;
  if (row.type === 'schedule') {
    const remaining = Math.max(0, row.wanted - row.actual);
    return <View style={commercial.surface}>
      <Text style={commercial.title}>{row.title}</Text>
      <Text style={ui.muted}>{financeCategories[row.category]}{row.due ? ' · Día ' + row.due : ''}</Text>
      <View style={commercial.metricRow}>
        <CommercialMetric label="Previsto" value={financeMoney(row.wanted)} />
        <CommercialMetric label="Pendiente" value={financeMoney(remaining)} />
      </View>
      {remaining > 0 ? <Action primary title={row.kind === 'fixed' ? 'Registrar pago' : 'Registrar ingreso recibido'}
        onPress={() => onEdit({ type: 'entry', kind: row.kind === 'fixed' ? 'expense' : 'income', schedule: row })} /> : null}
      <Action title="Editar previsión" icon="pencil-outline" onPress={() => onEdit({ type: 'schedule', kind: row.kind, schedule: row })} />
      {row.actual === 0 ? <Action title="Eliminar previsión" icon="trash-outline" onPress={() => onRemove(row)} /> : null}
    </View>;
  }
  const remaining = Math.max(0, row.target - row.progress);
  return <View style={commercial.surface}>
    <Text style={commercial.title}>{row.title}</Text>
    <Text style={ui.muted}>{financePlans[row.kind]}{row.month ? ' · ' + row.month : row.date ? ' · ' + dateText(row.date) : ''}</Text>
    <View style={commercial.metricRow}>
      <CommercialMetric label={row.kind === 'debt' ? 'Capital' : 'Objetivo'} value={financeMoney(row.target)} />
      <CommercialMetric label={row.kind === 'debt' ? 'Pendiente' : 'Registrado'} value={financeMoney(row.kind === 'debt' ? remaining : row.progress)} />
    </View>
    {row.monthly > 0 ? <Text style={ui.muted}>{financeMoney(row.monthly)} previstos por mes</Text> : null}
    {row.kind === 'debt' && remaining > 0 ? <Action title="Registrar pago de deuda" primary
      onPress={() => onEdit({ type: 'entry', kind: 'expense', plan: row })} /> : null}
    {row.kind === 'saving' ? <View style={commercial.metricRow}>
      <Action title="Aportar" primary onPress={() => onEdit({ type: 'entry', kind: 'save', plan: row })} />
      <Action title="Retirar" disabled={row.progress === 0} onPress={() => onEdit({ type: 'entry', kind: 'withdraw', plan: row })} />
    </View> : null}
    <Action title={row.kind === 'debt' ? 'Editar deuda' : 'Editar meta'} icon="pencil-outline"
      onPress={() => onEdit({ type: 'plan', kind: row.kind, plan: row })} />
    <Action title={row.kind === 'debt' ? 'Eliminar deuda' : 'Eliminar meta'} icon="trash-outline" onPress={() => onRemove(row)} />
  </View>;
}

function FinanceEditor({ owner, month, editor, close, onSaved }: { owner: string; month: string; editor: Editor;
  close: () => void; onSaved: (message: string, date?: string) => void; }) {
  const plan = editor.type !== 'schedule' ? editor.plan : undefined;
  const schedule = editor.type !== 'plan' ? editor.schedule : undefined;
  const [id] = useState(() => editor.type === 'plan' && plan ? plan.id : editor.type === 'schedule' && schedule ? schedule.id : randomUUID());
  const [title, setTitle] = useState(plan?.title ?? schedule?.title ?? '');
  const [amount, setAmount] = useState(() => inputMoney(editor.type === 'plan' ? plan?.target ?? 0 :
    editor.type === 'schedule' ? schedule?.wanted ?? 0 : schedule ? Math.max(0, schedule.wanted - schedule.actual) : 0));
  const [date, setDate] = useState(() => editor.type === 'entry' ? dateText(cashReceiptToday()) : dateText(plan?.date ?? null));
  const [monthly, setMonthly] = useState(() => inputMoney(plan?.monthly ?? 0));
  const [kind, setKind] = useState<PlanKind>(editor.type === 'plan' ? editor.kind : 'saving');
  const [category, setCategory] = useState<Category>(schedule?.category ?? (editor.kind === 'income' || editor.kind === 'incomes' ? 'trabajos' : 'otros'));
  const [due, setDue] = useState(schedule?.due?.toString() ?? ''), [repeat, setRepeat] = useState(String(schedule?.repetitions ?? 1));
  const [unforeseen, setUnforeseen] = useState(false);
  const [busy, setBusy] = useState(false), [pending, setPending] = useState<Mutation>(), [error, setError] = useState('');
  const running = useRef(false);
  const locked = busy || !!pending;
  const newPlan = editor.type === 'plan' && !plan;
  const categoryOptions: Category[] = editor.kind === 'income' || editor.kind === 'incomes' ? ['trabajos', 'otros'] : expenseCategories;
  const chooseCategory = !plan && !schedule && editor.type !== 'plan';
  const financialMonth = plan?.month ?? month;
  const save = async () => {
    if (running.current) return;
    running.current = true;
    setError('');
    setBusy(true);
    try {
      let mutation = pending;
      if (!mutation) {
        if (editor.type === 'entry') mutation = entryMutation({ id, kind: editor.kind, description: title, amount, date: isoText(date),
          category, plan, schedule, expenseType: unforeseen ? 'unforeseen' : 'other' });
        else if (editor.type === 'plan') mutation = planMutation({ id, kind, title, amount, monthly, date: isoText(date), month: financialMonth, version: plan?.version });
        else mutation = scheduleMutation({ id, kind: editor.kind, title, amount, category, month, due, repetitions: repeat, saved: schedule });
        setPending(mutation);
      }
      await runFinanceMutation(owner, mutation);
      const dateSaved = editor.type === 'entry' && !plan && !schedule ? String(mutation.values.p_occurred_on) : undefined;
      onSaved(editor.type === 'entry' ? 'Movimiento registrado.' : editor.type === 'plan' ? 'Plan guardado.' : 'Previsión guardada.', dateSaved);
    } catch (failure) {
      const definitive = !!(failure as { definitive?: boolean } | null)?.definitive;
      if (definitive) setPending(undefined);
      setError(definitive && failure instanceof Error ? failure.message : 'El guardado quedó sin confirmar. Reintentá con los mismos datos.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const heading = editor.type === 'entry' ? financeEntries[editor.kind]
    : editor.type === 'plan' ? financePlans[kind] : editor.kind === 'fixed' ? 'Gasto fijo' : 'Ingreso previsto';
  return <OperationSheet title={heading} close={close} locked={busy}>
    {newPlan && editor.kind !== 'debt' ? <CommercialTabs label="Tipo de meta"
      options={[{ key: 'saving', label: 'Ahorro' }, { key: 'income', label: 'Ingresos' }, { key: 'expense_limit', label: 'Límite' }] as const}
      value={kind as Exclude<PlanKind, 'debt'>} onChange={value => { if (!locked) setKind(value); }} /> : null}
    <Field label={editor.type === 'entry' ? 'Concepto' : 'Nombre'} value={title} onChangeText={setTitle}
      maxLength={editor.type === 'entry' ? 200 : 160} editable={!locked} />
    <Field label="Importe" placeholder="0,00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} maxLength={17} editable={!locked} />
    {editor.type === 'entry' || editor.type === 'plan' && (kind === 'debt' || kind === 'saving') ?
      <Field label={editor.type === 'entry' ? 'Fecha del movimiento' : 'Fecha objetivo (opcional)'}
        placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" value={date} onChangeText={setDate} maxLength={10} editable={!locked} /> : null}
    {editor.type === 'plan' && (kind === 'debt' || kind === 'saving') ?
      <Field label="Importe mensual previsto (opcional)" keyboardType="decimal-pad" value={monthly}
        onChangeText={setMonthly} maxLength={17} editable={!locked} /> : null}
    {editor.type === 'plan' && (kind === 'income' || kind === 'expense_limit') ? <Text style={ui.muted}>Meta del mes {financialMonth}</Text> : null}
    {editor.type === 'schedule' ? <>
      <Field label="Día de vencimiento (opcional)" keyboardType="number-pad" maxLength={2} value={due} onChangeText={setDue} editable={!locked} />
      {!schedule ? <Field label="Repetir durante (meses)" keyboardType="number-pad" maxLength={2}
        value={repeat} onChangeText={setRepeat} editable={!locked} /> : null}
    </> : null}
    {chooseCategory ? <View style={commercial.surface}>
      <Text style={commercial.title}>Categoría</Text>
      <CommercialTabs label="Categoría" options={categoryOptions.map(key => ({ key, label: financeCategories[key] }))}
        value={category} onChange={value => { if (!locked) setCategory(value); }} />
    </View> : null}
    {editor.type === 'entry' && editor.kind === 'expense' && !plan && !schedule ? <Action
      title={unforeseen ? 'Gasto no previsto' : 'Otro gasto'} disabled={locked} onPress={() => setUnforeseen(value => !value)} /> : null}
    <Notice text={error} />
    <Action title={pending ? 'Reintentar el mismo guardado' : 'Guardar'} primary icon="checkmark" busy={busy} onPress={() => void save()} />
  </OperationSheet>;
}

function ConfirmFinanceRemoval({ owner, row, close, onSaved }: { owner: string; row: FinanceRow; close: () => void; onSaved: (message: string) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const running = useRef(false);
  const voiding = row.type === 'entry';
  const confirm = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      if (row.type === 'entry') await voidFinanceMovement(owner, row.id);
      else await deleteFinancePlan(owner, row);
      onSaved(voiding ? 'Movimiento anulado.' : 'Registro eliminado.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No pudimos confirmar la anulación.');
    } finally {
      setBusy(false);
      running.current = false;
    }
  };
  return <OperationSheet title={voiding ? 'Anular movimiento' : 'Eliminar registro'} close={close} locked={busy}>
    <View style={commercial.surface}>
      <Text style={commercial.title}>{row.type === 'entry' ? row.description : row.title}</Text>
      {row.type === 'entry' ? <>
        <Text style={commercial.amount}>{financeMoney(row.amount)}</Text>
        <Text style={ui.muted}>{dateText(row.date)} · Quedará como anulado en el historial.</Text>
      </> : <Text style={ui.muted}>{row.type === 'schedule' ? 'Se elimina la previsión de este mes.' : 'Se elimina este plan de Finanzas.'}</Text>}
    </View>
    <Notice text={error} />
    <Action title={voiding ? 'Confirmar anulación' : 'Confirmar eliminación'} primary busy={busy} onPress={() => void confirm()} />
  </OperationSheet>;
}
