import { playErrorTone, playSuccessChime, playWarningTone } from './audioFeedback';

export type HapticStyle = 'light' | 'medium' | 'success' | 'warning' | 'error';

let lastHapticMs = 0;

/**
 * Tactile haptic vibration + subtle offline Web Audio feedback helper.
 * Safely no-ops on desktop browsers or devices without Vibration API.
 */
export function triggerHaptic(style: HapticStyle = 'light', withSound = false): void {
  const now = Date.now();
  if (now - lastHapticMs < 60) return;
  lastHapticMs = now;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      switch (style) {
        case 'light':
          navigator.vibrate(12);
          break;
        case 'medium':
          navigator.vibrate(22);
          break;
        case 'success':
          navigator.vibrate([15, 35, 22]);
          break;
        case 'warning':
          navigator.vibrate([24, 30, 24]);
          break;
        case 'error':
          navigator.vibrate([35, 25, 35]);
          break;
      }
    } catch {
      // Ignore vibration permission restrictions
    }
  }

  if (withSound) {
    if (style === 'success') playSuccessChime();
    else if (style === 'warning') playWarningTone();
    else if (style === 'error') playErrorTone();
  }
}
