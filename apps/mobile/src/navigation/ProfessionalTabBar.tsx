import React, { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import {
  Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View,
  useWindowDimensions,
} from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../utils/theme';
import { useReduceMotionPreference } from '../hooks/useReduceMotionPreference';
import { useScrollDimmer } from '../hooks/useScrollDimmer';
import { ProfessionalTabScrollContext } from './professionalTabScroll';
const TabBarHiddenContext = createContext(false);
const EDGE = 10;
const tabs: Record<string, { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; active: React.ComponentProps<typeof Ionicons>['name'] }> = {
  Panel: { label: 'Dashboard', icon: 'grid-outline', active: 'grid' },
  Proyectos: { label: 'Proyectos', icon: 'folder-outline', active: 'folder' },
  Agenda: { label: 'Agenda', icon: 'calendar-outline', active: 'calendar' },
  Operativo: { label: 'Mapa', icon: 'map-outline', active: 'map' },
  Más: { label: 'Más', icon: 'ellipsis-horizontal', active: 'ellipsis-horizontal' },
};

export function ProfessionalTabBarProvider({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const bottomSpace = Math.ceil(66 + Math.max(0, fontScale - 1) * 25) + Math.max(EDGE, insets.bottom) + EDGE;
  const { dimmed: hidden, reportScroll, reset } = useScrollDimmer();

  const controls = useMemo(() => ({ bottomSpace, reportScroll, reset }), [bottomSpace, reportScroll, reset]);
  return <ProfessionalTabScrollContext.Provider value={controls}>
    <TabBarHiddenContext.Provider value={hidden}>{children}</TabBarHiddenContext.Provider>
  </ProfessionalTabScrollContext.Provider>;
}

export function useProfessionalTabBarHidden() {
  return useContext(TabBarHiddenContext);
}

export function ProfessionalTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const bar = useContext(ProfessionalTabScrollContext);
  const reset = bar?.reset;
  const focusedKey = state.routes[state.index]?.key;
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const reduceMotion = useReduceMotionPreference();
  const progress = useRef(new Animated.Value(0)).current;
  const hidden = useProfessionalTabBarHidden() || keyboardVisible;
  const bottom = Math.max(EDGE, insets.bottom);
  const bottomSpace = bar?.bottomSpace ?? 86;

  useEffect(() => { reset?.(); }, [focusedKey, reset]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      setKeyboardVisible(false);
      reset?.();
    });
    return () => { show.remove(); hide.remove(); };
  }, [reset]);

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: hidden ? 1 : 0,
      duration: reduceMotion ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [hidden, progress, reduceMotion]);

  return <Animated.View
    pointerEvents={hidden ? 'none' : 'auto'}
    accessibilityElementsHidden={hidden}
    importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    aria-hidden={hidden}
    style={[styles.bar, {
      bottom, left: 12 + insets.left, right: 12 + insets.right,
      minHeight: bottomSpace - bottom - EDGE,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, bottomSpace + 10] }) }],
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    }]}
  >
    <View accessibilityRole="tablist" accessibilityLabel="Navegación principal" style={styles.items}>
      {state.routes.map((route, index) => {
        const tab = tabs[route.name];
        const selected = state.index === index;
        const options = descriptors[route.key].options;
        return <Pressable
          key={route.key}
          accessibilityRole="tab"
          accessibilityLabel={options.tabBarAccessibilityLabel ?? tab.label}
          aria-selected={selected}
          focusable={!hidden}
          tabIndex={hidden ? -1 : 0}
          onPress={() => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }}
          onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
          style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
        >
          <View style={[styles.icon, selected && styles.selectedIcon]}>
            <Ionicons name={selected ? tab.active : tab.icon} size={22} color={selected ? COLORS.brand : COLORS.secondary} />
          </View>
          <Text style={[styles.label, selected && styles.selectedLabel]}>{tab.label}</Text>
        </Pressable>;
      })}
    </View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', zIndex: 20, elevation: 12,
    borderRadius: 24, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
    shadowColor: COLORS.secondary, shadowOpacity: .17, shadowRadius: 14, shadowOffset: { width: 0, height: 5 },
    paddingHorizontal: 4, paddingVertical: 5,
  },
  items: { flex: 1, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-evenly' },
  tab: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  pressed: { opacity: .68 },
  icon: { width: 42, maxWidth: '100%', height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  selectedIcon: { backgroundColor: COLORS.accentSoft },
  label: { color: COLORS.textSecondary, textAlign: 'center', fontFamily: FONTS.subtitle, fontSize: 10, lineHeight: 13 },
  selectedLabel: { color: COLORS.brand, fontFamily: FONTS.title },
});
