import React from 'react';
import { useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { View, Text, StyleSheet, SectionList, ActivityIndicator, StatusBar, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { COLORS, FONTS } from '../../utils/theme';
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import { EmptyState } from '../../components/molecules/EmptyState';
import { HistoryItem, useHistory } from '../../hooks/useHistory';
import { operationMoney } from '../../services/professionalOperations';
import SavedReadNotice from '../../offline/SavedReadNotice';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

export default function HistoryScreen() {
  const brandScroll = useBrandScrollProps();
  const navigation = useNavigation<any>();
  const { data: sections, isLoading, error, refetch, isFetching, saved, savedAt, shown, total, hasMore, more } = useHistory();

  const renderItem = ({ item }: { item: HistoryItem }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.86}
      onPress={() => navigation.navigate('JobDetail', { jobId: item.id })}
    >
      <View style={styles.iconBox}>
        <Ionicons
          name={item.history_type === 'archived' ? 'archive-outline' : 'checkmark-done-circle'}
          size={24}
          color={item.history_type === 'archived' ? '#6D28D9' : COLORS.success}
        />
      </View>

      <View style={styles.cardContent}>
        <Text style={styles.clientName}>{item.client_name || 'Cliente Particular'}</Text>
        <Text style={styles.jobDate}>{item.history_date ? new Date(item.history_date).toLocaleDateString('es-AR') : 'Fecha de cierre no informada'}</Text>
      </View>

      <View style={styles.cardMeta}>
        <Text
          style={[
            styles.statusPill,
            item.history_type === 'archived' ? styles.statusPillArchived : styles.statusPillCompleted,
          ]}
        >
          {item.history_type === 'archived' ? 'ARCHIVADO' : 'FINALIZADO'}
        </Text>
        <Text style={styles.amount}>{operationMoney(item.total_amount)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
    </TouchableOpacity>
  );

  const renderSectionHeader = ({ section: { title, totalAmount } }: { section: { title: string; totalAmount: number | null } }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionTotal}>Presupuestado: {operationMoney(totalAmount)}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" />
      <ScreenHeader showBack />
      {isLoading || error ? <ScreenTitle title="Historial" subtitle="Tus trabajos finalizados y archivados" inset /> : null}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : error ? <View style={styles.center}><Text style={styles.jobDate}>No pudimos consultar el historial. No se confirmó que esté vacío.</Text><TouchableOpacity accessibilityRole="button" onPress={() => void refetch()} style={{minHeight:48,justifyContent:'center'}}><Text>Reintentar historial</Text></TouchableOpacity></View> : (
        <SectionList
          sections={sections || []}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          {...brandScroll({ contentContainerStyle: styles.listContent })}
          ListHeaderComponent={<>
            <ScreenTitle title="Historial" subtitle="Tus trabajos finalizados y archivados" />
            {saved ? <SavedReadNotice savedAt={savedAt} /> : null}
          </>}
          stickySectionHeadersEnabled={false}
          refreshing={isFetching}
          onRefresh={() => void refetch()}
          ListFooterComponent={<View><Text style={styles.jobDate}>{shown} de {total} registros</Text>{hasMore && <TouchableOpacity accessibilityRole="button" onPress={more} style={{minHeight:48,justifyContent:'center'}}><Text>Cargar más historial</Text></TouchableOpacity>}</View>}
          ListEmptyComponent={
            <EmptyState
              icon="time-outline"
              title="Sin Historial"
              message="Aqui apareceran los trabajos que hayas finalizado o archivado."
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 20 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 10,
    backgroundColor: '#EAEAEA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  sectionTitle: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.textLight, textTransform: 'uppercase' },
  sectionTotal: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.text },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    elevation: 1,
    gap: 12,
  },
  iconBox: { width: 28, alignItems: 'center' },
  cardContent: { flex: 1 },
  clientName: { fontFamily: FONTS.subtitle, fontSize: 16, color: COLORS.text },
  jobDate: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textLight },
  cardMeta: { alignItems: 'flex-end', gap: 6 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    fontFamily: FONTS.subtitle,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  statusPillArchived: { backgroundColor: '#EDE9FE', color: '#6D28D9' },
  statusPillCompleted: { backgroundColor: '#DCFCE7', color: '#166534' },
  amount: { fontFamily: FONTS.title, fontSize: 16, color: COLORS.primary },
});
