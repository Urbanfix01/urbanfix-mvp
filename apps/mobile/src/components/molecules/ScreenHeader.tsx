import React, { memo } from 'react';
import { StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useBrandHeader } from '../../navigation/BrandScreenScroll';
import { COLORS } from '../../utils/theme';
import { BrandHeaderRow, brandControl, useBrandOpacity } from './BrandHeaderRow';

interface Props {
  showBack?: boolean;
  rightAction?: React.ReactNode;
  onBack?: () => void;
  onDark?: boolean;
}

export const ScreenHeader = memo(({ showBack, rightAction, onBack, onDark }: Props) => {
  const navigation = useNavigation();
  const { dimmed, setHeight } = useBrandHeader();
  const opacity = useBrandOpacity(dimmed);

  return (
    <SafeAreaView
      edges={['top']}
      pointerEvents="box-none"
      style={styles.header}
      testID="screen-header"
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
    >
      <BrandHeaderRow
        opacity={opacity}
        onDark={onDark}
        left={showBack ? <HeaderIconButton name="arrow-back" label="Volver" onPress={onBack || (() => navigation.goBack())} /> : undefined}
        right={rightAction}
      />
    </SafeAreaView>
  );
});

export function HeaderIconButton({ name, label, onPress, disabled = false }: { name: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [brandControl, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={name} size={22} color={COLORS.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { zIndex: 10 },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.45 },
});
