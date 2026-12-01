import { COLORS, LAYOUT } from '../../utils/theme';

export const BRAND_HEADER_HEIGHT = 62;

export const brandOverlay = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  zIndex: 10,
} as const;

export const brandControl = {
  width: LAYOUT.touchTarget,
  minHeight: LAYOUT.touchTarget,
  borderRadius: LAYOUT.controlRadius,
  borderWidth: 1,
  borderColor: COLORS.border,
  backgroundColor: 'rgba(255, 242, 222, 0.95)',
  alignItems: 'center',
  justifyContent: 'center',
} as const;
