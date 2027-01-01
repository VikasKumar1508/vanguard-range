import type { GraphicsPresetId } from './types';

export interface DeviceCapabilities {
  recommendedPreset: GraphicsPresetId;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number;
  isTouchDevice: boolean;
  isPortrait: boolean;
  aspectRatio: number;
  webglSupported: boolean;
}

export function detectDeviceCapabilities(): DeviceCapabilities {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const hardwareConcurrency = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const isTouchDevice =
    'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const width = Math.max(window.innerWidth, 1);
  const height = Math.max(window.innerHeight, 1);
  const aspectRatio = width / height;
  const isPortrait = height > width;

  let webglSupported = false;
  try {
    const canvas = document.createElement('canvas');
    webglSupported = Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    webglSupported = false;
  }

  let recommendedPreset: GraphicsPresetId = 'medium';
  if ((deviceMemoryGb !== null && deviceMemoryGb <= 4) || hardwareConcurrency <= 4) {
    recommendedPreset = 'low';
  } else if ((deviceMemoryGb !== null && deviceMemoryGb >= 8) && hardwareConcurrency >= 8 && !isTouchDevice) {
    recommendedPreset = 'high';
  }

  return {
    recommendedPreset,
    deviceMemoryGb,
    hardwareConcurrency,
    isTouchDevice,
    isPortrait,
    aspectRatio,
    webglSupported,
  };
}
