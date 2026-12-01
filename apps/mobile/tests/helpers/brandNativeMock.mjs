export const brandAccessibilityMock = `
  export const AccessibilityInfo = {
    isReduceMotionEnabled: async () => false,
    addEventListener: () => ({ remove() {} }),
  };
`;

export const brandAnimationMock = `
  ${brandAccessibilityMock}
  export const Easing = { quad: value => value, inOut: easing => easing };
  export const Animated = {
    Value: class { constructor(value) { this.value = value; } },
    View,
    timing: (value, options) => ({ start() { value.value = options.toValue; }, stop() {} }),
  };
`;
