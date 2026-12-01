import React, { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../utils/theme';
import { BrandScreenScrollProvider } from './BrandScreenScroll';
import { OfixBottomControlsContext } from './OfixBottomControls';
import { OfixFloatingButton } from './OfixFloatingButton';
import { useOpenOfixChat } from './ofixChatContext';
import { initialOfixPosition, ofixClearance, ofixFits } from './ofixDockPosition';
import { useProfessionalTabBarHidden } from './ProfessionalTabBar';
import { ProfessionalTabScrollContext } from './professionalTabScroll';

const OfixLayoutContext = createContext({
  keyboardVisible: false,
  position: initialOfixPosition,
  setPosition: (_position: number) => {},
});

export function OfixLayoutProvider({ children }: PropsWithChildren) {
  const [keyboardVisible, setVisible] = useState(false);
  const [position, setPosition] = useState(initialOfixPosition);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const viewport = window.visualViewport;
      if (!viewport) return;
      // Desktop focus does not take away space. A software keyboard does.
      const update = () => setVisible(viewport.scale === 1 && window.innerHeight - viewport.height > 120);
      viewport.addEventListener('resize', update);
      update();
      return () => viewport.removeEventListener('resize', update);
    }
    setVisible(Keyboard.isVisible());
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const value = useMemo(() => ({ keyboardVisible, position, setPosition }), [keyboardVisible, position]);
  return <OfixLayoutContext.Provider value={value}>{children}</OfixLayoutContext.Provider>;
}

type Placement = 'stack' | 'professional' | 'client';

function OfixScreenLayout({ children, placement }: PropsWithChildren<{ placement: Placement }>) {
  const focused = useIsFocused();
  const openChat = useOpenOfixChat();
  const { keyboardVisible, position, setPosition } = useContext(OfixLayoutContext);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [preview, setPreview] = useState<number | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const insets = useSafeAreaInsets();
  const bar = useContext(ProfessionalTabScrollContext);
  const proBarHidden = useProfessionalTabBarHidden();
  const navigationReserve = placement === 'client' ? 0
    : placement === 'professional' ? bar?.bottomSpace ?? insets.bottom : insets.bottom;
  const navigationBottom = placement === 'professional' && proBarHidden ? insets.bottom : navigationReserve;
  const frame = {
    ...size, safeTop: insets.top, safeBottom: Math.max(navigationBottom, footerHeight),
    safeLeft: insets.left, safeRight: insets.right,
  };
  const launcherFits = ofixFits({ ...frame, safeBottom: Math.max(navigationReserve, footerHeight) });
  const showLauncher = focused && launcherFits && !keyboardVisible;
  // Keep the scroll range stable when the menu fades or the chat keyboard opens above the screen.
  const scrollClearance = Math.max(0, navigationReserve - footerHeight) + (launcherFits ? ofixClearance : 0);
  const footer = useMemo(() => ({
    inset: placement === 'client' ? 0 : insets.bottom,
    reportHeight: setFooterHeight,
  }), [placement, insets.bottom]);

  useEffect(() => {
    if (!showLauncher) setPreview(null);
  }, [showLauncher]);

  return <BrandScreenScrollProvider bottomClearance={scrollClearance}>
    <View style={styles.layout} onLayout={({ nativeEvent: { layout: { width, height } } }) =>
      setSize(last => last.width === width && last.height === height ? last : { width, height })}>
      <OfixBottomControlsContext.Provider value={footer}>
        <View style={styles.content}>{children}</View>
      </OfixBottomControlsContext.Provider>
      {showLauncher ? <OfixFloatingButton
        frame={frame}
        position={position}
        preview={preview}
        onPreview={setPreview}
        onDock={setPosition}
        onOpen={openChat}
      /> : null}
    </View>
  </BrandScreenScrollProvider>;
}

type LayoutProps = { children: React.ReactNode; route: { name: string } };

export function renderOfixStackLayout({ children, route }: LayoutProps) {
  if (['Main', 'ClientMain'].includes(route.name)) return <BrandScreenScrollProvider>{children}</BrandScreenScrollProvider>;
  return <OfixScreenLayout placement="stack">{children}</OfixScreenLayout>;
}

export function renderOfixProfessionalTabLayout({ children }: LayoutProps) {
  return <OfixScreenLayout placement="professional">{children}</OfixScreenLayout>;
}

export function renderOfixClientTabLayout({ children }: LayoutProps) {
  return <OfixScreenLayout placement="client">{children}</OfixScreenLayout>;
}

const styles = StyleSheet.create({
  layout: { flex: 1, minHeight: 0, backgroundColor: COLORS.background },
  content: { flex: 1, minHeight: 0, overflow: 'hidden', zIndex: 0 },
});
