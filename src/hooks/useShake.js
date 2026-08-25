import { useEffect, useRef, useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage.js';
import { STORAGE_KEYS } from '../constants.js';

const SHAKE_THRESHOLD = 25;
const SHAKE_COOLDOWN_MS = 500;

export function useShake(onShake) {
  const [enabled, setEnabled] = useLocalStorage(STORAGE_KEYS.SETTINGS + '-shake', true);
  const lastShake = useRef(0);
  const onShakeRef = useRef(onShake);
  onShakeRef.current = onShake;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // One shared handler instance for every attach path (regular and
  // iOS-after-permission), so removeEventListener always matches by reference.
  // It reads `enabled` through a ref, which makes the settings toggle
  // effective even for the iOS listener that outlives the effect below.
  const handlerRef = useRef(null);
  if (!handlerRef.current) {
    handlerRef.current = (e) => {
      if (!enabledRef.current) return;
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt(acc.x ** 2 + acc.y ** 2 + acc.z ** 2);
      const now = Date.now();
      if (magnitude > SHAKE_THRESHOLD && now - lastShake.current > SHAKE_COOLDOWN_MS) {
        lastShake.current = now;
        onShakeRef.current?.();
      }
    };
  }

  useEffect(() => {
    const needsPermission = typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function';
    // iOS 13+ requires a user gesture — the listener is attached in
    // requestShakePermission instead (and removed on unmount below).
    if (!enabled || needsPermission) return;
    const handler = handlerRef.current;
    window.addEventListener('devicemotion', handler);
    return () => window.removeEventListener('devicemotion', handler);
  }, [enabled]);

  // Unmount safety net for the iOS-permission attach path.
  useEffect(() => {
    return () => window.removeEventListener('devicemotion', handlerRef.current);
  }, []);

  // Call this from a click handler to request iOS motion permission
  const requestShakePermission = useCallback(() => {
    if (typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().then((perm) => {
        if (perm === 'granted') {
          // Remove-then-add keeps the listener single even if asked twice.
          window.removeEventListener('devicemotion', handlerRef.current);
          window.addEventListener('devicemotion', handlerRef.current);
        }
      }).catch(() => {});
    }
  }, []);

  return { shakeEnabled: enabled, setShakeEnabled: setEnabled, requestShakePermission };
}
