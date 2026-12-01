import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandHeaderRow, BRAND_HEADER_HEIGHT, brandOverlay, useBrandOpacity } from '../../components/molecules/BrandHeaderRow';
import { HeaderIconButton } from '../../components/molecules/ScreenHeader';
import { useProfessionalTabBarHidden } from '../../navigation/ProfessionalTabBar';

export const DASHBOARD_BRAND_HEADER_HEIGHT = BRAND_HEADER_HEIGHT;

export default function DashboardBrandHeader({ onCreate, freshness }: {
  onCreate: () => void;
  freshness?: string;
}) {
  const opacity = useBrandOpacity(useProfessionalTabBarHidden());

  return (
    <SafeAreaView edges={['top']} pointerEvents="box-none" style={brandOverlay}>
      <BrandHeaderRow
        heading="Dashboard"
        hint={freshness}
        opacity={opacity}
        testID="dashboard-wordmark"
        right={<HeaderIconButton name="add" label="Nuevo presupuesto" onPress={onCreate} />}
      />
    </SafeAreaView>
  );
}
