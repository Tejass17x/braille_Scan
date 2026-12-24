/**
 * historyStorage.js
 * 100% Offline Local Scan History using AsyncStorage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@braille_lipi_scanner_history_v1';
const MAX_HISTORY = 50;

export async function loadScanHistory() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

export async function saveScanToHistory(entry) {
  try {
    const existing = await loadScanHistory();
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    const updated = [record, ...existing].slice(0, MAX_HISTORY);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (_) {
    return [];
  }
}

export async function clearScanHistory() {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (_) {}
}
