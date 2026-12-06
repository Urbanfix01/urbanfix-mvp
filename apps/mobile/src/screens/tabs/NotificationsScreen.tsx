import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, FlatList, Linking, Platform } from 'react-native';
import { ScreenHeader, HeaderIconButton } from '../../components/molecules/ScreenHeader';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { supabase } from '../../lib/supabase';
import { COLORS, FONTS } from '../../utils/theme';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useProjectOwner } from '../../projects/ProjectSession';
import { activityNotices, noticeDestination, validNoticeId, type ActivityNotice } from '../../services/notifications';
import { sessionDevices } from '../../services/sessionDevices';
import { isAndroidNotificationPreview, registerForPushNotificationsAsync } from '../../utils/notifications';
import { isExpoGoRuntime } from '../../utils/runtime';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProfessionalCash } from '../../hooks/useProfessionalCash';
import { professionalFinancials } from '../../services/professionalFinance';
import { operationMoney } from '../../services/professionalOperationFields';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

export default function NotificationsScreen({ showCashReview = false }: { showCashReview?: boolean }) {
  const owner=useProjectOwner(), route=useRoute<any>();
  return <NotificationFeed key={owner} owner={owner} highlightedId={route.params?.notificationId} showCashReview={showCashReview} />;
}
export function NotificationFeed({ owner, highlightedId, showCashReview = false }: {
  owner: string; highlightedId?: string; showCashReview?: boolean;
}) {
  const brandScroll = useBrandScrollProps();
  const navigation = useNavigation<any>();
  const queryClient=useQueryClient(), active=useRef(true), lock=useRef(false);
  const [page,setPage]=useState(0), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  const [testCode, setTestCode] = useState('');
  const queryKey=['notifications',owner];
  const {data:notifications=[],isLoading,error,refetch,isFetching}=useQuery({queryKey:[...queryKey,page],queryFn:()=>activityNotices.list(owner,page),staleTime:30000});
  const selected=useQuery({queryKey:['notification',owner,highlightedId],queryFn:()=>activityNotices.get(owner,highlightedId!),enabled:validNoticeId(highlightedId)});
  const savedAccount = useSavedAccount();
  const canReviewCash = showCashReview && !savedAccount;
  const { data: cash, error: cashError, refetch: refetchCash } = useProfessionalCash(owner, canReviewCash);
  const cashReview = useMemo(() => {
    if (!canReviewCash || !cash || cashError) return null;
    try { return professionalFinancials([], cash); }
    catch { return null; }
  }, [canReviewCash, cash, cashError]);
  const cashUnconfirmed = canReviewCash && Boolean(cashError || (cash && !cashReview));
  const undated = cashReview?.undated ?? 0;
  const unknownPaid = cashReview?.unknownPaid ?? 0;
  const hasCashNotices = undated > 0 || unknownPaid > 0;
  useFocusEffect(useCallback(() => {
    if (canReviewCash) void refetchCash({ cancelRefetch: false });
  }, [canReviewCash, refetchCash]));

  const refresh = () => {
    void refetch();
    if (validNoticeId(highlightedId)) void selected.refetch();
    if (canReviewCash) void refetchCash({ cancelRefetch: false });
  };
  useEffect(()=>{
    active.current=true;
    const channel=supabase.channel('notifications:'+owner).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'user_id=eq.'+owner},()=>{
      if(active.current){void queryClient.invalidateQueries({queryKey:['notifications',owner]});void queryClient.invalidateQueries({queryKey:['notification',owner]});}
    }).subscribe();
    return()=>{active.current=false;void supabase.removeChannel(channel);};
  },[owner,queryClient]);
  const run=async(work:()=>Promise<void>)=>{
    if(lock.current)return;lock.current=true;setBusy(true);setMessage('');
    try{await work();}catch(error){if(active.current)setMessage(error instanceof Error?error.message:'No pudimos completar la operación.');}
    finally{lock.current=false;if(active.current)setBusy(false);}
  };
  const markAsRead=(id?:string)=>run(async()=>{
    await activityNotices.markRead(owner,id);
    if(active.current){await queryClient.invalidateQueries({queryKey});await queryClient.invalidateQueries({queryKey:['notification',owner]});}
  });
  const markAllRead=()=>markAsRead();
  const register=()=>run(async()=>{
    setTestCode('');
    if(isExpoGoRuntime())throw Error('Probá los avisos en UrbanFix Prueba instalada. Expo Go no permite esta prueba de envío.');
    const token=await registerForPushNotificationsAsync(()=>active.current);
    if(!active.current)return;
    if(!token){await sessionDevices.disable(owner);if(active.current)setMessage('Los avisos no tienen permiso. Podés habilitarlos en los ajustes del teléfono y volver a intentar.');return;}
    if(!await sessionDevices.register(owner,token,Platform.OS))throw Error('La sesión cambió. Volvé a abrir Notificaciones.');
    const code = isAndroidNotificationPreview() ? (await digestStringAsync(CryptoDigestAlgorithm.SHA256, token)).slice(0, 16) : '';
    if (active.current) {
      setMessage('El teléfono quedó registrado. Falta comprobar la recepción con una prueba de envío.');
      setTestCode(code);
    }
  });

  const renderItem = ({ item }: { item: ActivityNotice }) => {
    const isUnread = !item.read_at;
    const destination = noticeDestination(item, showCashReview ? 'tecnico' : 'cliente');
    const opensMessage = !savedAccount && item.user_id === owner &&
      (destination.name === 'RequestMessages' || destination.name === 'CommunityChats');
    return (
      <TouchableOpacity
        style={[styles.card, isUnread && styles.cardUnread]}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={opensMessage ? 'Abrir conversación · ' + item.title : undefined}
        onPress={() => {
          if (isUnread) void markAsRead(item.id);
          if (opensMessage) navigation.navigate(destination.name, destination.params);
        }}
        activeOpacity={0.85}
      >
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, isUnread && styles.cardTitleUnread]}>{item.title}</Text>
          {isUnread && <View style={styles.unreadDot} />}
        </View>
        <Text style={styles.cardBody}>{item.body}</Text>
        {opensMessage && <Text style={styles.cardTitle}>Abrir conversación</Text>}
        <Text style={styles.cardDate}>
          {new Date(item.created_at).toLocaleString('es-AR')}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader showBack rightAction={<HeaderIconButton name="checkmark-done-outline" label="Marcar todas como leídas" disabled={busy || !notifications.some((item) => !item.read_at)} onPress={() => void markAllRead()} />} />

      <FlatList
        data={error ? [] : notifications.filter(item => item.user_id === owner)}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        {...brandScroll({ contentContainerStyle: styles.listContent })}
        ListHeaderComponent={<>
          <ScreenTitle title="Notificaciones" subtitle="Actividad de tu cuenta" />
          {selected.error ? <Text style={styles.cardBody}>No pudimos consultar el aviso. Volvé a actualizar.</Text>
            : selected.data?.user_id === owner ? renderItem({ item: selected.data }) : null}
          {hasCashNotices || cashUnconfirmed ? (
            <View style={styles.cashSection}>
              <Text accessibilityRole="header" style={styles.cashHeading}>Pendientes de Caja</Text>
              {undated > 0 ? <CashReviewCard title="Cobros sin fecha confirmada"
                body={`${operationMoney(undated)} cobrados sin fecha histórica confirmada. No se asignan a ningún mes.`} /> : null}
              {unknownPaid > 0 ? <CashReviewCard title="Importes por revisar"
                body={unknownPaid === 1 ? '1 presupuesto requiere revisar el importe recibido.' : `${unknownPaid} presupuestos requieren revisar el importe recibido.`} /> : null}
              {cashUnconfirmed ? <Text accessibilityRole="alert" style={styles.cardBody}>No pudimos comprobar los pendientes de Caja. Volvé a actualizar.</Text> : null}
            </View>
          ) : null}
          <View style={styles.controls}>
            <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void register()} style={styles.control}>
              <Text style={styles.cardTitle}>{busy ? 'Comprobando avisos…' : 'Registrar o reintentar avisos'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void Linking.openSettings().catch(() => {
              if (active.current) setMessage('Abrí los ajustes desde el teléfono.');
            })} style={styles.control}><Text style={styles.cardBody}>Ajustes de avisos del teléfono</Text></TouchableOpacity>
            {message ? <Text accessibilityRole="alert" style={styles.cardBody}>{message}</Text> : null}
            {testCode ? <Text selectable style={styles.cardTitle}>Código del Galaxy para la prueba de avisos {testCode}</Text> : null}
            <TouchableOpacity accessibilityRole="button" disabled={isFetching} onPress={refresh} style={styles.control}>
              <Text style={styles.cardBody}>Actualizar actividad</Text>
            </TouchableOpacity>
          </View>
        </>}
        ListEmptyComponent={<View style={styles.center}>
          {isLoading ? <ActivityIndicator size="large" color={COLORS.primary} /> : <>
            <Ionicons name={error ? 'alert-circle-outline' : 'notifications-off-outline'} size={42} color={error ? COLORS.danger : '#CBD5E1'} />
            <Text style={styles.emptyText}>{error ? 'No pudimos cargar las notificaciones.'
              : hasCashNotices ? 'No hay otras notificaciones.' : 'Todavía no tenés notificaciones.'}</Text>
            {page > 0 ? <TouchableOpacity accessibilityRole="button" style={styles.control} onPress={() => setPage(value => value - 1)}>
              <Text style={styles.cardBody}>Volver a la página anterior</Text>
            </TouchableOpacity> : null}
          </>}
        </View>}
        ListFooterComponent={!error && notifications.length > 0 ? <View style={styles.pagination}>
          <TouchableOpacity accessibilityRole="button" disabled={page === 0 || busy} onPress={() => setPage(value => value - 1)} style={styles.control}><Text>Anterior</Text></TouchableOpacity>
          <Text>Página {page + 1}</Text>
          <TouchableOpacity accessibilityRole="button" disabled={notifications.length < 50 || busy} onPress={() => setPage(value => value + 1)} style={styles.control}><Text>Siguiente</Text></TouchableOpacity>
        </View> : null}
      />
    </View>
  );
}

function CashReviewCard({ title, body }: { title: string; body: string }) {
  return <View style={[styles.card, styles.cashCard]}>
    <View style={styles.cashIcon}><Ionicons name="wallet-outline" size={19} color={COLORS.brand} /></View>
    <View style={styles.cashCopy}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardBody}>{body}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 24 },
  emptyText: { marginTop: 12, color: COLORS.textLight, fontFamily: FONTS.body, textAlign: 'center' },
  listContent: { padding: 16, paddingBottom: 32 },
  cashSection: { marginBottom: 12, gap: 8 },
  cashHeading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16, marginBottom: 2 },
  cashCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 0, borderColor: COLORS.border },
  cashIcon: { backgroundColor: COLORS.accentSoft, borderRadius: 10, padding: 8 },
  cashCopy: { flex: 1, minWidth: 0 },
  controls: { marginBottom: 12 },
  control: { minHeight: 44, justifyContent: 'center' },
  pagination: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardUnread: { borderColor: COLORS.primary, backgroundColor: '#FFF7ED' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontFamily: FONTS.title, color: COLORS.text },
  cardTitleUnread: { color: COLORS.primary },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  cardBody: { marginTop: 6, color: COLORS.textLight, fontFamily: FONTS.body },
  cardDate: { marginTop: 8, fontSize: 11, color: '#94A3B8' },
});
