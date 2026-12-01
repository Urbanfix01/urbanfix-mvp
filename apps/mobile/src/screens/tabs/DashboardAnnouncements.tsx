import React, { useContext, useEffect, useRef, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { TabSwipeContext } from '../../navigation/SwipeableTabScreen';
import { BrandScreenScrollProvider } from '../../navigation/BrandScreenScroll';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

const expoPoster = require('../../../assets/expo-oficios-urbanfix.png');
const expoTitle = 'Expo Oficios 2026';
const expoSchedule = '27 y 28 de noviembre · 10 a 18 h';
const expoVenue = 'Parque José Hernández';
const expoUrl = 'https://www.plomerosarg.com/inscripcion-evento.html?evento=expo-oficios-2026';

export default function DashboardAnnouncements() {
  const reserveTouch = useContext(TabSwipeContext);
  const scroll = useRef<ScrollView>(null);
  const active = useRef(0);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [posterOpen, setPosterOpen] = useState(false);
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    if (width) scroll.current?.scrollTo({ x: width * active.current, animated: false });
  }, [width]);

  const move = (next: number) => scroll.current?.scrollTo({ x: next * width, animated: true });
  const updatePage = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const offset = event.nativeEvent.contentOffset.x;
    if (offset > 2 && offset < width - 2) return;
    const next = offset >= width - 2 ? 1 : 0;
    if (next === active.current) return;
    active.current = next;
    setPage(next);
  };
  const openEvent = () => {
    setLinkError(false);
    void Linking.openURL(expoUrl).catch(() => setLinkError(true));
  };
  const closePoster = () => setPosterOpen(false);

  return <View style={styles.section}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.heading}>Anuncios y novedades</Text>
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Anuncio anterior" disabled={!width || page === 0}
          accessibilityState={{ disabled: !width || page === 0 }} style={styles.control} onPress={() => move(0)}>
          <Ionicons name="chevron-back" size={17} color={page === 0 ? COLORS.textLight : COLORS.brand} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.position}>{page + 1} / 2</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Anuncio siguiente" disabled={!width || page === 1}
          accessibilityState={{ disabled: !width || page === 1 }} style={styles.control} onPress={() => move(1)}>
          <Ionicons name="chevron-forward" size={17} color={page === 1 ? COLORS.textLight : COLORS.brand} />
        </Pressable>
      </View>
    </View>

    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} onTouchStart={reserveTouch}>
      {width > 0 ? <ScrollView ref={scroll} horizontal pagingEnabled nestedScrollEnabled directionalLockEnabled
        showsHorizontalScrollIndicator={false} onScroll={updatePage} scrollEventThrottle={16}>
        <View style={{ width }} aria-hidden={page !== 0} accessibilityElementsHidden={page !== 0}
          importantForAccessibility={page === 0 ? 'auto' : 'no-hide-descendants'}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Ampliar afiche de ${expoTitle}`}
            focusable={page === 0} onPress={() => setPosterOpen(true)}
            style={({ pressed }) => [styles.card, styles.feature, pressed && styles.pressed]}>
            <Image source={expoPoster} resizeMode="contain" style={styles.thumbnail} />
            <View style={styles.featureText}>
              <Text style={styles.title}>{expoTitle}</Text>
              <Text style={styles.detail}>Formación y demostraciones para profesionales de los oficios.</Text>
              <View style={styles.actionRow}>
                <Text style={styles.action}>Ver afiche</Text>
                <Ionicons name="expand-outline" color={COLORS.brand} size={14} />
              </View>
            </View>
          </Pressable>
        </View>

        <View style={{ width }} aria-hidden={page !== 1} accessibilityElementsHidden={page !== 1}
          importantForAccessibility={page === 1 ? 'auto' : 'no-hide-descendants'}>
          <Pressable accessibilityRole="link" accessibilityLabel={`Información oficial de ${expoTitle}`}
            accessibilityHint={`${expoSchedule}. ${expoVenue}.`} focusable={page === 1} onPress={openEvent}
            style={({ pressed }) => [styles.card, styles.info, pressed && styles.pressed]}>
            <Text style={styles.title}>Cuándo y dónde</Text>
            <View style={styles.actionRow}>
              <Ionicons name="calendar-outline" color={COLORS.brand} size={17} />
              <Text style={styles.detail}>{expoSchedule}</Text>
            </View>
            <View style={styles.actionRow}>
              <Ionicons name="location-outline" color={COLORS.brand} size={17} />
              <Text style={styles.detail}>{expoVenue}</Text>
            </View>
            <View style={styles.actionRow}>
              <Text style={styles.action}>Ver información oficial</Text>
              <Ionicons name="open-outline" color={COLORS.brand} size={14} />
            </View>
          </Pressable>
        </View>
      </ScrollView> : null}
    </View>

    {linkError ? <Text accessibilityRole="alert" style={styles.detail}>No pudimos abrir el sitio del evento. Volvé a intentar.</Text> : null}
    <Modal visible={posterOpen} animationType="fade" onRequestClose={closePoster}>
      <BrandScreenScrollProvider>
        <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.posterScreen} accessibilityViewIsModal>
          <ScreenHeader onDark rightAction={<HeaderIconButton name="close" label="Cerrar afiche" onPress={closePoster} />} />
          <ScreenTitle title={expoTitle} inset onDark />
          <View style={styles.posterContent}>
            <Image source={expoPoster} resizeMode="contain" style={styles.fullPoster} accessible
              accessibilityLabel={`${expoTitle}. ${expoSchedule}. ${expoVenue}.`} />
          </View>
        </SafeAreaView>
      </BrandScreenScrollProvider>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 4, gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { flexShrink: 1, fontFamily: FONTS.title, fontSize: 16, lineHeight: 21, color: COLORS.text },
  controls: { flexDirection: 'row', alignItems: 'center' },
  control: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  position: { fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.textSecondary },
  card: { padding: 12, minHeight: 144, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  feature: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbnail: { width: 92, height: 115, borderRadius: 9 },
  featureText: { flex: 1, minWidth: 0, gap: 6 },
  title: { fontFamily: FONTS.title, fontSize: 17, lineHeight: 22, color: COLORS.brand },
  detail: { flexShrink: 1, fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  action: { flexShrink: 1, fontFamily: FONTS.title, fontSize: 12, lineHeight: 18, color: COLORS.brand },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  info: { flex: 1, justifyContent: 'center', gap: 7, paddingHorizontal: 16, backgroundColor: COLORS.accentSoft },
  pressed: { opacity: .78 },
  posterScreen: { flex: 1, backgroundColor: COLORS.secondary },
  posterContent: { flex: 1, minHeight: 0, paddingHorizontal: LAYOUT.pageInset },
  fullPoster: { flex: 1, width: '100%', marginBottom: LAYOUT.pageInset },
});
