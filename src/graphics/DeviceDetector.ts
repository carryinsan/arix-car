import { DeviceCapabilities, GraphicsProfile } from '../types';

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const screenWidth = window.innerWidth;
  const screenHeight = window.innerHeight;
  const isMobile =
    isAndroid ||
    /iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (hasTouch && Math.min(screenWidth, screenHeight) < 820);

  const hasKeyboard = !isMobile;
  const hasGamepad = typeof navigator.getGamepads === 'function';

  let supportsWebGPU = false;
  try {
    const navAny = navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (navAny.gpu && typeof navAny.gpu.requestAdapter === 'function') {
      const adapter = await navAny.gpu.requestAdapter();
      supportsWebGPU = !!adapter;
    }
  } catch {
    supportsWebGPU = false;
  }

  let supportsWebGL2 = false;
  try {
    const c = document.createElement('canvas');
    supportsWebGL2 = !!c.getContext('webgl2');
  } catch {
    supportsWebGL2 = false;
  }

  const hardwareConcurrency = navigator.hardwareConcurrency || 4;
  const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2.0);

  let recommendedProfile: GraphicsProfile = 'BALANCED';
  if (isMobile) {
    recommendedProfile = hardwareConcurrency >= 8 && Math.min(screenWidth, screenHeight) >= 390 ? 'BALANCED' : 'LOW';
  } else {
    recommendedProfile = hardwareConcurrency >= 6 && (supportsWebGPU || supportsWebGL2) ? 'HIGH' : 'BALANCED';
  }

  return {
    isMobile,
    isAndroid,
    hasTouch,
    hasKeyboard,
    hasGamepad,
    supportsWebGPU,
    supportsWebGL2,
    hardwareConcurrency,
    devicePixelRatio,
    screenWidth,
    screenHeight,
    recommendedProfile
  };
}
