export const ofixSize = 66;
export const ofixDrift = 4;
const gap = 5;
export const ofixClearance = ofixSize + gap * 2 + ofixDrift * 2;

export type OfixFrame = {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeLeft: number;
  safeRight: number;
};

export const initialOfixPosition = 1;

function limits({ width, height, safeTop, safeBottom, safeLeft, safeRight }: OfixFrame) {
  const left = safeLeft + gap;
  return {
    left,
    right: Math.max(left, width - safeRight - ofixSize - gap),
    bottom: Math.max(safeTop + gap + ofixDrift, height - safeBottom - ofixSize - gap - ofixDrift),
  };
}

export function ofixFits(frame: OfixFrame) {
  return frame.width - frame.safeLeft - frame.safeRight >= ofixSize + gap * 2
    && frame.height - frame.safeTop - frame.safeBottom >= ofixClearance;
}

export function ofixPoint(frame: OfixFrame, offset: number) {
  const { left, right, bottom } = limits(frame);
  return { x: left + (right - left) * Math.max(0, Math.min(1, offset)), y: bottom };
}

export function nearestOfixPosition(frame: OfixFrame, x: number) {
  const { left, right } = limits(frame);
  return (Math.max(left, Math.min(right, x)) - left) / Math.max(1, right - left);
}
