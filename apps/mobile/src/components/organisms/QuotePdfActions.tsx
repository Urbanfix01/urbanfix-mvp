import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { ScreenTitle } from '../molecules/ScreenTitle';
import { assertQuoteOwner } from '../../offline/quoteReads';
import { useOperationAction } from '../../screens/operations/OperationUI';
import { exportQuotePdf, fetchQuotePdf, fetchQuotePdfVersions, saveQuotePdfVersion, type QuotePdf, type QuotePdfAction, type QuotePdfVersion } from '../../services/quotePdfFiles';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

const versionDate = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

function versionTotal(row: QuotePdfVersion) {
  return row.total_amount === null ? 'Importe sin informar'
    : row.total_amount.toLocaleString('es-AR', { style: 'currency', currency: row.currency });
}

export function QuotePdfActions({ owner, quoteId, disabled }: { owner: string; quoteId: string; disabled: boolean }) {
  const action = useOperationAction(`${owner}:quote-pdf:${quoteId}`);
  const focused = useIsFocused();
  const currentFocus = useRef(focused);
  currentFocus.current = focused;
  const [notice, setNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [requestedVersion, setRequestedVersion] = useState<number>();
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionList, setVersionList] = useState<Awaited<ReturnType<typeof fetchQuotePdfVersions>>>();
  const [pdf, setPdf] = useState<QuotePdf>();
  const [zoomed, setZoomed] = useState(false);
  const { width } = useWindowDimensions();
  const pageWidth = Math.min(width - 24, 680);
  const renderedWidth = zoomed ? Math.max(pageWidth * 1.55, 550) : pageWidth;

  const confirmCurrent = async () => {
    if (!action.isCurrent() || !currentFocus.current) throw new Error('Volvé al presupuesto para obtener el archivo.');
    await assertQuoteOwner(owner);
    if (!action.isCurrent() || !currentFocus.current) throw new Error('Volvé al presupuesto para obtener el archivo.');
  };

  const openPreview = (version?: number) => {
    if (disabled) return;
    setNotice('');
    setPdf(undefined);
    setRequestedVersion(version);
    setPreviewOpen(true);
    setZoomed(false);
    void action.run(async () => {
      const next = await fetchQuotePdf(owner, quoteId, true, version);
      await confirmCurrent();
      setPdf(next);
    }, false);
  };

  const closePreview = () => {
    if (action.busy) return;
    setPreviewOpen(false);
    setNotice('');
    setPdf(undefined);
    action.reset();
  };

  const loadVersions = (before?: number) => {
    setNotice('');
    void action.run(async () => {
      const next = await fetchQuotePdfVersions(owner, quoteId, before);
      if (!action.isCurrent()) return;
      setVersionList(current => before && current
        ? { versions: [...current.versions, ...next.versions], nextBefore: next.nextBefore }
        : next);
    }, false);
  };

  const run = (mode: QuotePdfAction) => {
    if (disabled || (previewOpen && !pdf) || (mode === 'share' && !pdf)) return;
    void action.run(async () => {
      setNotice('');
      let file = pdf ?? await fetchQuotePdf(owner, quoteId);
      let savedNotice = '';
      if (mode === 'share' && file.version === undefined) {
        await confirmCurrent();
        const saved = await saveQuotePdfVersion(owner, quoteId, file.contentHash);
        if (!action.isCurrent()) return;
        file = { ...file, filename: saved.filename, version: saved.version };
        setPdf(file);
        setVersionList(current => current && {
          ...current, versions: [saved, ...current.versions.filter(row => row.version !== saved.version)]
            .sort((a, b) => b.version - a.version),
        });
        savedNotice = `Versión ${saved.version} guardada.`;
      }
      const result = await exportQuotePdf(file, mode, confirmCurrent);
      if (!action.isCurrent()) return;
      const message = result === 'downloaded' ? 'PDF descargado.'
        : result === 'attachment-downloaded' ? 'PDF descargado. Adjuntalo en WhatsApp.'
        : result === 'options-opened' ? (mode === 'download'
        ? 'Elegí Guardar en Archivos para descargarlo.'
        : 'Elegí WhatsApp en el menú de compartir.') : '';
      setNotice([savedNotice, message].filter(Boolean).join(' '));
    }, false);
  };
  const unavailable = disabled || action.busy;
  const download = () => (
    <Pressable accessibilityRole="button" accessibilityLabel="Descargar PDF" accessibilityState={{ disabled: unavailable }}
      disabled={unavailable} onPress={() => run('download')} style={[styles.button, unavailable && styles.disabled]}>
      <Ionicons name="download-outline" size={18} color={COLORS.brand} />
      <Text style={styles.label}>Descargar PDF</Text>
    </Pressable>
  );
  const feedback = () => <>
    {action.busy ? <View style={styles.status}>
      <ActivityIndicator size="small" color={COLORS.brand} />
      <Text accessibilityLiveRegion="polite" style={styles.note}>{previewOpen ? 'Preparando el PDF…' : 'Un momento…'}</Text>
    </View> : null}
    {action.error ? <Text accessibilityRole="alert" style={styles.error}>{action.error}</Text> : null}
    {notice && !action.busy && !action.error ? <Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text> : null}
  </>;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>PDF del presupuesto</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ver PDF" accessibilityState={{ disabled: unavailable }} disabled={unavailable}
          onPress={() => openPreview()} style={[styles.button, styles.preview, unavailable && styles.disabled]}>
          <Ionicons name="eye-outline" size={19} color={COLORS.white} />
          <Text style={[styles.label, styles.previewLabel]}>Ver PDF</Text>
        </Pressable>
        {download()}
      </View>
      <View style={styles.history}>
        <Pressable accessibilityRole="button" accessibilityLabel="Versiones del presupuesto"
          accessibilityState={{ expanded: versionsOpen, disabled: unavailable }} disabled={unavailable}
          onPress={() => {
            setVersionsOpen(!versionsOpen);
            if (!versionsOpen) loadVersions();
          }} style={styles.historyToggle}>
          <Ionicons name="layers-outline" size={19} color={COLORS.brand} />
          <Text style={styles.historyTitle}>Versiones del presupuesto</Text>
          <Ionicons name={versionsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.brand} />
        </Pressable>
        {versionsOpen ? <>
          {versionList?.versions.map(row => (
            <Pressable key={row.version} accessibilityRole="button" accessibilityLabel={`Ver PDF de la versión ${row.version}`}
              disabled={unavailable} onPress={() => openPreview(row.version)} style={styles.versionRow}>
              <View style={styles.versionIcon}><Ionicons name="document-text-outline" size={19} color={COLORS.brand} /></View>
              <View style={styles.versionCopy}>
                <Text style={styles.heading}>Versión {row.version}</Text>
                <Text style={styles.note}>{versionDate.format(new Date(row.created_at))}</Text>
              </View>
              <Text style={styles.versionTotal}>{versionTotal(row)}</Text>
              <Ionicons name="chevron-forward" size={15} color={COLORS.brand} />
            </Pressable>
          ))}
          {versionList?.versions.length === 0 ? <Text style={styles.note}>Cada PDF preparado para WhatsApp se guarda acá.</Text> : null}
          {versionList?.nextBefore ? <Pressable accessibilityRole="button" disabled={unavailable}
            onPress={() => loadVersions(versionList.nextBefore ?? undefined)} style={styles.retry}>
            <Text style={styles.label}>Ver más versiones</Text>
          </Pressable> : null}
          {!versionList && action.error ? <Pressable accessibilityRole="button" onPress={() => loadVersions()} style={styles.retry}>
            <Text style={styles.label}>Volver a cargar</Text>
          </Pressable> : null}
        </> : null}
      </View>
      {!previewOpen && feedback()}
      <Modal visible={previewOpen && focused && !disabled} animationType="slide" presentationStyle="fullScreen" onRequestClose={closePreview}>
        <SafeAreaView style={styles.modal}>
          <View style={styles.toolbar}>
            <View style={styles.title}>
              <ScreenTitle title="Vista previa del PDF" subtitle={pdf?.version ? `Versión ${pdf.version} · ${pdf.filename}` : pdf?.filename} />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar vista previa" disabled={action.busy}
              onPress={closePreview} style={styles.iconButton}>
              <Ionicons name="close" size={24} color={COLORS.brand} />
            </Pressable>
          </View>
          {pdf?.previewPages ? <>
            <View style={styles.pageInfo}>
              <Text style={styles.note}>{pdf.previewPages.length === 1 ? '1 página' : `${pdf.previewPages.length} páginas`}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={zoomed ? 'Ajustar a pantalla' : 'Ampliar'}
                onPress={() => setZoomed(!zoomed)} style={styles.zoom}>
                <Ionicons name={zoomed ? 'remove-circle-outline' : 'add-circle-outline'} size={17} color={COLORS.brand} />
                <Text style={styles.label}>{zoomed ? 'Ajustar a pantalla' : 'Ampliar'}</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.pages} contentContainerStyle={styles.pagesContent}>
              {pdf.previewPages.map((xml, index) => {
                const page = <SvgXml xml={xml} width={renderedWidth} height={renderedWidth * 297 / 210} />;
                return <View key={index} style={[styles.sheet, { width: pageWidth }]}>
                  {zoomed ? <ScrollView horizontal nestedScrollEnabled>{page}</ScrollView> : page}
                </View>;
              })}
            </ScrollView>
          </> : null}
          <View style={styles.footer}>
            {feedback()}
            {pdf ? <View style={styles.actions}>
              {download()}
              <Pressable accessibilityRole="button" accessibilityLabel="Compartir PDF por WhatsApp" accessibilityState={{ disabled: unavailable }}
                disabled={unavailable} onPress={() => run('share')} style={[styles.button, styles.share, unavailable && styles.disabled]}>
                <Ionicons name="logo-whatsapp" size={19} color="#15593e" />
                <Text style={[styles.label, styles.shareLabel]}>Compartir PDF por WhatsApp</Text>
              </Pressable>
            </View> : action.error ? (
              <Pressable accessibilityRole="button" onPress={() => openPreview(requestedVersion)} style={styles.retry}>
                <Text style={styles.label}>Volver a intentar</Text>
              </Pressable>
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15 },
  history: { borderTopWidth: 1, borderColor: COLORS.border, gap: 8 },
  historyToggle: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyTitle: { flex: 1, fontFamily: FONTS.title, fontSize: 14, color: COLORS.brand },
  versionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, padding: 8,
    borderRadius: 12, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  versionIcon: { width: 32, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.accentSoft },
  versionCopy: { flex: 1, minWidth: 0 },
  versionTotal: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flex: 1, minWidth: 120, minHeight: LAYOUT.controlHeight, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 11,
    flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.accentSoft },
  label: { flexShrink: 1, textAlign: 'center', color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12, lineHeight: 17 },
  share: { backgroundColor: '#e6f3eb' },
  shareLabel: { color: '#15593e' },
  preview: { backgroundColor: COLORS.brand },
  previewLabel: { color: COLORS.white },
  modal: { flex: 1, backgroundColor: COLORS.background },
  toolbar: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 14, paddingTop: 14 },
  title: { flex: 1, minWidth: 0 },
  iconButton: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, borderRadius: 12,
    backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  pageInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14 },
  zoom: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pages: { flex: 1, backgroundColor: COLORS.surfaceMuted },
  pagesContent: { alignItems: 'center', padding: 12, gap: 12 },
  sheet: { backgroundColor: COLORS.white, overflow: 'hidden', borderRadius: 3 },
  footer: { borderTopWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, padding: 12, gap: 8 },
  retry: { alignSelf: 'flex-start', minHeight: LAYOUT.touchTarget, paddingHorizontal: 12, backgroundColor: COLORS.accentSoft,
    borderRadius: 11, justifyContent: 'center' },
  disabled: { opacity: 0.6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  error: { color: '#9c2639', fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
});
