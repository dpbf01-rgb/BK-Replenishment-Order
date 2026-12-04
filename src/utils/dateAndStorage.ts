export const STORAGE_KEYS = {
  STORES: 'bk_ro_stores_v3_4',
  GROUPS: 'bk_ro_groups_v3_4',
  CATALOG: 'bk_ro_catalog_v3_4',
  REPORTS: 'bk_ro_reports_v3',
  PIN_DB: 'bk_ro_pin_db_v3',
  SETTINGS: 'bk_ro_settings_v3',
  SESSION: 'bk_ro_session_v3',
  LAST_MONTH_EXPORTED: 'bk_ro_last_month_v3',
} as const;

export function safeLocalStorageGet<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

export function safeLocalStorageSet(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function safeLocalStorageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction errors
  }
}

export function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().split('T')[0];
}

export function getMonthKeyFromDateStr(dateStr?: string): string {
  if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
    return dateStr.substring(0, 7);
  }
  return getTodayISO().substring(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || '-';
  const [y, m] = monthKey.split('-');
  const names = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const idx = parseInt(m, 10) - 1;
  return `${names[idx] || m} ${y}`;
}

export function formatDisplayTimestamp(isoStr?: string): string {
  if (!isoStr || isoStr === '-') return '-';
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

export function isValidAppsScriptUrl(urlStr: string): boolean {
  if (!urlStr) return true;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
