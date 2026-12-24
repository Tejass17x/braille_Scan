/**
 * apiClient.js
 * Connects to the local Python FastAPI + OpenCV server over LAN Wi-Fi (100% offline, no internet).
 * Automatically falls back to the on-device Pure-JS scanner if the Python server is not running.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { Buffer } from 'buffer';
import { scanBrailleImage, processMasksOffline } from './scanPipeline';

const SERVER_URL_KEY = '@braille_python_server_url';
const ENGINE_MODE_KEY = '@braille_engine_mode';

export async function getServerConfig() {
  try {
    const url = (await AsyncStorage.getItem(SERVER_URL_KEY)) || 'http://192.168.1.10:8000';
    const mode = (await AsyncStorage.getItem(ENGINE_MODE_KEY)) || 'auto'; // 'auto' | 'device-only'
    return { url, mode };
  } catch (_) {
    return { url: 'http://192.168.1.10:8000', mode: 'auto' };
  }
}

export async function saveServerConfig(url, mode) {
  try {
    await AsyncStorage.setItem(SERVER_URL_KEY, url.trim().replace(/\/+$/, ''));
    await AsyncStorage.setItem(ENGINE_MODE_KEY, mode);
  } catch (_) {}
}

export async function checkPythonServerHealth(serverUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${serverUrl.replace(/\/+$/, '')}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const json = await res.json();
    return json.status === 'ok';
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Scan a cropped JPEG URI using Python OpenCV backend (if reachable and enabled)
 * or fall back seamlessly to the on-device Pure-JS scanner.
 */
export async function scanCroppedImageSmart(imageUri, { targetLanguage, sourceLanguageHint }) {
  const { url, mode } = await getServerConfig();

  const base64 = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (mode !== 'device-only' && url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(`${url}/scan-base64`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          targetLanguage,
          sourceLanguageHint,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json();
        return { ...data, engine: 'python-opencv' };
      }
    } catch (_) {
      clearTimeout(timer);
      // Fallback transparently to on-device Pure-JS CV
    }
  }

  const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
  const localRes = scanBrailleImage(bytes, { targetLanguage, sourceLanguageHint });
  return { ...localRes, engine: 'on-device-js' };
}

export function reprocessOffline(masks, targetLanguage, sourceLanguageHint) {
  return processMasksOffline(masks, targetLanguage, sourceLanguageHint);
}
