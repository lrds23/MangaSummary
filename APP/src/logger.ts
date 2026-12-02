import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const LOGS_KEY = 'app_debug_logs';
const MAX_LOGS = 80;
let memoryLogs: string[] = [];
let loaded = false;

export async function loadAppLogs(): Promise<string[]> {
  if (loaded) return memoryLogs;
  try {
    const raw = await AsyncStorage.getItem(LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) memoryLogs = parsed.map(String);
    }
  } catch {
    // ignore
  }
  loaded = true;
  return memoryLogs;
}

export function getAppLogsText(): string {
  return memoryLogs.length > 0 ? memoryLogs.join('\n') : 'Nenhum log registrado ainda.';
}

export async function addAppLog(tag: string, message: string): Promise<void> {
  const ts = new Date().toISOString().slice(11, 19);
  const line = `[${ts}] [${tag}] ${message}`;
  memoryLogs = [line, ...memoryLogs].slice(0, MAX_LOGS);
  loaded = true;
  try {
    await AsyncStorage.setItem(LOGS_KEY, JSON.stringify(memoryLogs));
  } catch {
    // ignore
  }
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723'
  ) {
    fetch('/debug-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ line }),
    }).catch(() => {});
  }
}

export async function clearAppLogs(): Promise<void> {
  memoryLogs = [];
  loaded = true;
  try {
    await AsyncStorage.removeItem(LOGS_KEY);
  } catch {
    // ignore
  }
}
