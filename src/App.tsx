


TXT icon
App_v2_StoreMaster
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, LogOut, RefreshCw } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { ConfirmModal } from './components/ConfirmModal';
import { LoginView } from './components/LoginView';
import { StoreDashboard } from './components/StoreDashboard';
import { ToastContainer } from './components/ToastContainer';
import {
  EMBEDDED_MASTER_DB,
  INITIAL_ADMIN_PIN_HASH,
  INITIAL_STORE_PIN_HASHES,
} from './data/masterData';
import type {
  AdminUserAccount,
  AppSettings,
  CatalogItem,
  PinRecord,
  ProductGroup,
  ReportRecord,
  Session,
  StoreInfo,
  ToastItem,
  ToastType,
} from './types';
import { computePinHash } from './utils/crypto';
import {
  STORAGE_KEYS,
  formatMonthLabel,
  getMonthKeyFromDateStr,
  getTodayISO,
  isValidAppsScriptUrl,
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from './utils/dateAndStorage';
import type { ParsedPinEntry } from './utils/excel';

const ADMIN_USERS_STORAGE_KEY = 'bk_ro_admin_users_v1';

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: (() => void) | null;
}

function buildReconciledPinDatabase(
  stores: StoreInfo[],
  savedPins: Record<string, PinRecord>,
): Record<string, PinRecord> {
  const next: Record<string, PinRecord> = { ...savedPins };
  stores.forEach((s) => {
    const existing = next[s.code];
    if (existing && /^[a-f0-9]{64}$/.test(existing.pinHash)) {
      return;
    }
    const initialHash = INITIAL_STORE_PIN_HASHES[s.code];
    if (initialHash) {
      next[s.code] = {
        pinHash: initialHash,
        isCustom: false,
        updatedBy: 'System (Master)',
        updatedAt: '-',
      };
    }
  });
  return next;
}

function getRecordDedupKey(r: ReportRecord): string {
  return [
    r.docNumber || '',
    r.storeCode || '',
    r.requestDate || '',
    r.kornerCode || '',
    r.model || '',
    r.motif || '',
    r.size || '',
    r.timestamp || '',
  ].join('|');
}

export default function App() {
  const [stores, setStores] = useState<StoreInfo[]>(() => {
    const saved = safeLocalStorageGet<StoreInfo[]>(STORAGE_KEYS.STORES, []);
    return Array.isArray(saved) && saved.length > 0 ? saved : EMBEDDED_MASTER_DB.stores;
  });

  const [groups, setGroups] = useState<ProductGroup[]>(() => {
    const saved = safeLocalStorageGet<ProductGroup[]>(STORAGE_KEYS.GROUPS, []);
    return Array.isArray(saved) && saved.length > 0 ? saved : EMBEDDED_MASTER_DB.groups;
  });

  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>(() => {
    const saved = safeLocalStorageGet<CatalogItem[]>(STORAGE_KEYS.CATALOG, []);
    return Array.isArray(saved) && saved.length > 0 ? saved : EMBEDDED_MASTER_DB.catalogItems;
  });

  const [reports, setReports] = useState<ReportRecord[]>(() => {
    const saved = safeLocalStorageGet<ReportRecord[]>(STORAGE_KEYS.REPORTS, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [pinDatabase, setPinDatabase] = useState<Record<string, PinRecord>>(() => {
    const saved = safeLocalStorageGet<Record<string, PinRecord>>(STORAGE_KEYS.PIN_DB, {});
    const initialStores = safeLocalStorageGet<StoreInfo[]>(STORAGE_KEYS.STORES, []);
    const activeStores =
      Array.isArray(initialStores) && initialStores.length > 0
        ? initialStores
        : EMBEDDED_MASTER_DB.stores;
    return buildReconciledPinDatabase(activeStores, saved && typeof saved === 'object' ? saved : {});
  });

  const [adminUsers, setAdminUsers] = useState<AdminUserAccount[]>(() => {
    const saved = safeLocalStorageGet<AdminUserAccount[]>(ADMIN_USERS_STORAGE_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = safeLocalStorageGet<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {});
    const validAdminHash =
      typeof saved.adminPinHash === 'string' && /^[a-f0-9]{64}$/.test(saved.adminPinHash)
        ? saved.adminPinHash
        : INITIAL_ADMIN_PIN_HASH;
    return {
      adminPinHash: validAdminHash,
      gsheetUrl: typeof saved.gsheetUrl === 'string' ? saved.gsheetUrl : 'https://script.google.com/macros/s/AKfycbxjfn_AQgwATuLiNBJlvJ00163uBCunTAIDZkUwRf3XMbv4sOFwEp1m0cBv1i8SrHk/exec',
      refreshInterval:
        typeof saved.refreshInterval === 'number' && saved.refreshInterval >= 10
          ? saved.refreshInterval
          : 15,
    };
  });

  const [session, setSession] = useState<Session | null>(() => {
    const saved = safeLocalStorageGet<Session | null>(STORAGE_KEYS.SESSION, null);
    if (!saved || (saved.role !== 'store' && saved.role !== 'admin')) return null;
    if (saved.role === 'store' && !saved.storeCode) return null;
    return saved;
  });

  const [currentMonth, setCurrentMonth] = useState<string>(() => getTodayISO().substring(0, 7));
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncLabel, setLastSyncLabel] = useState<string>('Siap');
  const quotaWarnedRef = useRef(false);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persist = useCallback(
    (key: string, value: unknown) => {
      const ok = safeLocalStorageSet(key, value);
      if (!ok && !quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        showToast(
          'Penyimpanan lokal browser penuh. Unduh laporan Excel bulanan lalu bersihkan data lama.',
          'warning',
        );
      }
    },
    [showToast],
  );

  // Sync state changes to localStorage
  useEffect(() => {
    persist(STORAGE_KEYS.STORES, stores);
  }, [stores, persist]);

  useEffect(() => {
    persist(STORAGE_KEYS.GROUPS, groups);
  }, [groups, persist]);

  useEffect(() => {
    persist(STORAGE_KEYS.CATALOG, catalogItems);
  }, [catalogItems, persist]);

  useEffect(() => {
    persist(STORAGE_KEYS.REPORTS, reports);
  }, [reports, persist]);

  useEffect(() => {
    persist(STORAGE_KEYS.PIN_DB, pinDatabase);
  }, [pinDatabase, persist]);

  useEffect(() => {
    persist(ADMIN_USERS_STORAGE_KEY, adminUsers);
  }, [adminUsers, persist]);

  useEffect(() => {
    persist(STORAGE_KEYS.SETTINGS, settings);
  }, [settings, persist]);

  useEffect(() => {
    if (session) {
      persist(STORAGE_KEYS.SESSION, session);
    } else {
      safeLocalStorageRemove(STORAGE_KEYS.SESSION);
    }
  }, [session, persist]);

  // Keep currentMonth synced when calendar rolls over the 1st of a month
  useEffect(() => {
    const id = window.setInterval(() => {
      const active = getTodayISO().substring(0, 7);
      setCurrentMonth((prev) => {
        if (prev !== active) {
          showToast(
            `Periode bulan baru aktif: ${formatMonthLabel(active)}. Penomoran RO otomatis dimulai dari 001.`,
            'info',
          );
          return active;
        }
        return prev;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [showToast]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    reports.forEach((r) => {
      set.add(r.monthKey || getMonthKeyFromDateStr(r.requestDate));
    });
    return Array.from(set).sort().reverse();
  }, [currentMonth, reports]);

  const requestConfirm = useCallback((title: string, message: string, onConfirm: () => void) => {
    setConfirmState({ open: true, title, message, onConfirm });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState({ open: false, title: '', message: '', onConfirm: null });
  }, []);

  const postToGSheet = useCallback(
    async (payload: Record<string, unknown>): Promise<'ok' | 'opaque' | 'error'> => {
      const url = settings.gsheetUrl.trim();
      if (!url || !isValidAppsScriptUrl(url)) return 'error';
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { status?: string };
        return data?.status === 'success' ? 'ok' : 'error';
      } catch {
        try {
          await fetch(url, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
          });
          return 'opaque';
        } catch {
          return 'error';
        }
      }
    },
    [settings.gsheetUrl],
  );

  const syncPinDatabaseToGSheet = useCallback(
    async (silent = false, overridePinDb?: Record<string, PinRecord>) => {
      const url = settings.gsheetUrl.trim();
      if (!url) {
        if (!silent) showToast('URL Google Apps Script belum diatur.', 'warning');
        return;
      }
      const activePinDb = overridePinDb || pinDatabase;
      const pinRecords = stores.map((s) => {
        const rec = activePinDb[s.code];
        return {
          code: s.code,
          name: s.name,
          region: s.region,
          pinHash: rec?.pinHash || '',
          updatedBy: rec?.updatedBy || 'System',
          updatedAt: rec?.updatedAt || '',
        };
      });
      const result = await postToGSheet({
        action: 'syncPinDatabase',
        monthKey: currentMonth,
        pinRecords,
      });
      if (!silent) {
        if (result === 'ok' || result === 'opaque') {
          showToast('Hash PIN (SHA-256) berhasil disinkronkan ke Google Sheets.', 'success');
        } else {
          showToast('Gagal sinkronkan hash PIN ke Google Sheets.', 'error');
        }
      }
    },
    [settings.gsheetUrl, pinDatabase, stores, currentMonth, postToGSheet, showToast],
  );

  const syncStoreMasterToGSheet = useCallback(
    async (nextStores: StoreInfo[], overridePinDb?: Record<string, PinRecord>) => {
      const url = settings.gsheetUrl.trim();
      if (!url || !isValidAppsScriptUrl(url)) return;
      const activePinDb = overridePinDb || pinDatabase;
      const pinRecords = nextStores.map((s) => {
        const rec = activePinDb[s.code];
        return {
          code: s.code,
          name: s.name,
          region: s.region,
          pinHash: rec?.pinHash || '',
          updatedBy: rec?.updatedBy || 'Admin',
          updatedAt: rec?.updatedAt || '',
        };
      });
      await postToGSheet({
        action: 'saveStoreMaster',
        monthKey: currentMonth,
        updatedBy: 'Admin',
        stores: nextStores,
        pinRecords,
      });
    },
    [settings.gsheetUrl, pinDatabase, currentMonth, postToGSheet],
  );

  const syncStoreMasterToGSheet = useCallback(
    async (nextStores: StoreInfo[], overridePinDb?: Record<string, PinRecord>) => {
      const url = settings.gsheetUrl.trim();
      if (!url || !isValidAppsScriptUrl(url)) return;
      const activePinDb = overridePinDb || pinDatabase;
      const pinRecords = nextStores.map((s) => {
        const rec = activePinDb[s.code];
        return {
          code: s.code,
          name: s.name,
          region: s.region,
          pinHash: rec?.pinHash || '',
          updatedBy: rec?.updatedBy || 'Admin',
          updatedAt: rec?.updatedAt || '',
        };
      });
      await postToGSheet({
        action: 'saveStoreMaster',
        monthKey: currentMonth,
        updatedBy: 'Admin',
        stores: nextStores,
        pinRecords,
      });
    },
    [settings.gsheetUrl, pinDatabase, currentMonth, postToGSheet],
  );

  const syncFromGSheet = useCallback(
    async (targetMonthKey?: string, silent = false) => {
      const url = settings.gsheetUrl.trim();
      if (!url || !isValidAppsScriptUrl(url)) {
        if (!silent) showToast('URL Google Apps Script belum diisi atau tidak valid.', 'warning');
        return;
      }

      const monthKey = targetMonthKey || currentMonth;
      setRefreshing(true);
      try {
        const sep = url.includes('?') ? '&' : '?';
        const res = await fetch(
          `${url}${sep}monthKey=${encodeURIComponent(monthKey)}&t=${Date.now()}`,
        );
        const data = (await res.json()) as {
          status?: string;
          records?: Partial<ReportRecord>[];
        };
        if (data?.status === 'success' && Array.isArray(data.records)) {
          const normalizedRemote: ReportRecord[] = data.records.map((r, idx) => {
            const reqDate = String(r.requestDate || '');
            const mk =
              r.monthKey && /^\d{4}-\d{2}$/.test(r.monthKey)
                ? r.monthKey
                : getMonthKeyFromDateStr(reqDate || monthKey);
            const model = String(r.model || '');
            const motif = String(r.motif || r.description || '');
            return {
              id: r.id ? String(r.id) : `GS-${mk}-${idx}`,
              docNumber: String(r.docNumber || '-'),
              roCriteria: r.roCriteria === 'RO Urgent' ? 'RO Urgent' : 'RO Monthly',
              timestamp: String(r.timestamp || ''),
              requestDate: reqDate,
              monthKey: mk,
              staffName: String(r.staffName || ''),
              storeCode: String(r.storeCode || '').toUpperCase(),
              storeName: String(r.storeName || ''),
              storeRegion: String(r.storeRegion || ''),
              kornerCode: String(r.kornerCode || '').toUpperCase(),
              groupName: String(r.groupName || ''),
              model,
              motif,
              description: r.description ? String(r.description) : [model, motif].filter(Boolean).join(' | '),
              size: String(r.size || ''),
              stockAwal: Number(r.stockAwal) || 0,
              qtyPenerimaan: Number(r.qtyPenerimaan) || 0,
              qtyPenjualan: Number(r.qtyPenjualan) || 0,
              qtyReturn: Number(r.qtyReturn) || 0,
              stockAkhir: Number(r.stockAkhir) || 0,
              qtyPermintaan: Number(r.qtyPermintaan) || 0,
              note: String(r.note || ''),
              status: r.status === 'Urgent' ? 'Urgent' : 'Normal',
              synced: true,
            };
          });

          setReports((prev) => {
            // Preserve other months' records AND unsynced local records
            const otherMonthsRecords = prev.filter(
              (r) => (r.monthKey || getMonthKeyFromDateStr(r.requestDate)) !== monthKey,
            );
            const remoteKeys = new Set(normalizedRemote.map(getRecordDedupKey));
            const unsyncedThisMonth = prev.filter(
              (r) =>
                (r.monthKey || getMonthKeyFromDateStr(r.requestDate)) === monthKey &&
                !r.synced &&
                !remoteKeys.has(getRecordDedupKey(r)),
            );
            return [...otherMonthsRecords, ...normalizedRemote, ...unsyncedThisMonth];
          });

          // Tarik pembaruan Master_Store & Database_PIN dari GAS agar device lain ikut ter-update
          try {
            const masterRes = await fetch(
              `${url}${sep}mode=getStoreMaster&monthKey=${encodeURIComponent(monthKey)}&t=${Date.now()}`,
            );
            const masterData = (await masterRes.json()) as {
              status?: string;
              stores?: Array<{
                code?: string;
                name?: string;
                region?: string;
                grade?: string;
                strategy?: string;
                updatedBy?: string;
                updatedAt?: string;
              }>;
              pinRecords?: Array<{
                code?: string;
                pinHash?: string;
                updatedBy?: string;
                updatedAt?: string;
              }>;
            };
            if (masterData?.status === 'success') {
              if (Array.isArray(masterData.stores) && masterData.stores.length > 0) {
                const remoteStores: StoreInfo[] = masterData.stores
                  .filter((s) => s && String(s.code || '').trim())
                  .map((s) => ({
                    code: String(s.code || '').trim().toUpperCase(),
                    name: String(s.name || '').trim(),
                    region: String(s.region || '').trim(),
                    grade: String(s.grade || '').trim(),
                    strategy: String(s.strategy || '').trim(),
                  }));
                if (remoteStores.length > 0) {
                  setStores(remoteStores);
                }
              }
              if (Array.isArray(masterData.pinRecords) && masterData.pinRecords.length > 0) {
                setPinDatabase((prev) => {
                  const next = { ...prev };
                  masterData.pinRecords!.forEach((p) => {
                    const code = String(p.code || '').trim().toUpperCase();
                    const hash = String(p.pinHash || '').trim();
                    if (code && /^[a-f0-9]{64}$/.test(hash)) {
                      next[code] = {
                        pinHash: hash,
                        isCustom: hash !== INITIAL_STORE_PIN_HASHES[code],
                        updatedBy: String(p.updatedBy || 'Admin'),
                        updatedAt: String(p.updatedAt || '-'),
                      };
                    }
                  });
                  return next;
                });
              }
            }
          } catch {
            // Abaikan jika deployment GAS lama belum mendukung mode=getStoreMaster
          }

          // Tarik pembaruan Master_Store & Database_PIN dari GAS agar device lain ikut ter-update
          try {
            const masterRes = await fetch(
              `${url}${sep}mode=getStoreMaster&monthKey=${encodeURIComponent(monthKey)}&t=${Date.now()}`,
            );
            const masterData = (await masterRes.json()) as {
              status?: string;
              stores?: Array<{
                code?: string;
                name?: string;
                region?: string;
                grade?: string;
                strategy?: string;
                updatedBy?: string;
                updatedAt?: string;
              }>;
              pinRecords?: Array<{
                code?: string;
                pinHash?: string;
                updatedBy?: string;
                updatedAt?: string;
              }>;
            };
            if (masterData?.status === 'success') {
              if (Array.isArray(masterData.stores) && masterData.stores.length > 0) {
                const remoteStores: StoreInfo[] = masterData.stores
                  .filter((s) => s && String(s.code || '').trim())
                  .map((s) => ({
                    code: String(s.code || '').trim().toUpperCase(),
                    name: String(s.name || '').trim(),
                    region: String(s.region || '').trim(),
                    grade: String(s.grade || '').trim(),
                    strategy: String(s.strategy || '').trim(),
                  }));
                if (remoteStores.length > 0) {
                  setStores(remoteStores);
                }
              }
              if (Array.isArray(masterData.pinRecords) && masterData.pinRecords.length > 0) {
                setPinDatabase((prev) => {
                  const next = { ...prev };
                  masterData.pinRecords!.forEach((p) => {
                    const code = String(p.code || '').trim().toUpperCase();
                    const hash = String(p.pinHash || '').trim();
                    if (code && /^[a-f0-9]{64}$/.test(hash)) {
                      next[code] = {
                        pinHash: hash,
                        isCustom: hash !== INITIAL_STORE_PIN_HASHES[code],
                        updatedBy: String(p.updatedBy || 'Admin'),
                        updatedAt: String(p.updatedAt || '-'),
                      };
                    }
                  });
                  return next;
                });
              }
            }
          } catch {
            // Abaikan jika deployment GAS lama belum mendukung mode=getStoreMaster
          }

          const timeLabel = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setLastSyncLabel(`Sync ${timeLabel}`);
          if (!silent) {
            showToast(
              `Sinkronisasi berhasil: ${normalizedRemote.length} baris untuk ${formatMonthLabel(monthKey)}.`,
              'success',
            );
          }
        } else if (!silent) {
          showToast('Respons Google Sheets tidak valid.', 'warning');
        }
      } catch {
        if (!silent) {
          showToast(
            'Gagal terhubung ke Google Sheets. Pastikan Web App Apps Script sudah di-deploy dengan akses Anyone.',
            'error',
          );
        }
      } finally {
        setRefreshing(false);
      }
    },
    [settings.gsheetUrl, currentMonth, showToast],
  );

  // Periodic background sync when logged in & GSheet URL configured
  useEffect(() => {
    if (!session || !settings.gsheetUrl.trim()) return;
    const intervalMs = Math.max(10, settings.refreshInterval || 15) * 1000;
    const id = window.setInterval(() => {
      void syncFromGSheet(currentMonth, true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [session, settings.gsheetUrl, settings.refreshInterval, currentMonth, syncFromGSheet]);

  const handleStoreLogin = async (storeCode: string, pin: string): Promise<boolean> => {
    const store = stores.find((s) => s.code === storeCode);
    if (!store) {
      showToast('Identitas toko tidak ditemukan.', 'error');
      return false;
    }

    const storedRecord = pinDatabase[store.code];
    const targetHash = storedRecord?.pinHash || INITIAL_STORE_PIN_HASHES[store.code];
    if (!targetHash) {
      showToast('PIN untuk toko ini belum diatur oleh Admin.', 'warning');
      return false;
    }

    const inputHash = await computePinHash(store.code, pin);
    if (inputHash !== targetHash) {
      showToast('PIN Toko salah! Pastikan menggunakan PIN yang benar.', 'error');
      return false;
    }

    setSession({
      role: 'store',
      storeCode: store.code,
      storeName: store.name,
      storeRegion: store.region,
    });
    showToast(`Selamat datang, Staff Toko ${store.code} - ${store.name}`, 'success');
    if (settings.gsheetUrl.trim()) {
      void syncFromGSheet(currentMonth, true);
    }
    return true;
  };

  const handleAdminLogin = async (pin: string): Promise<boolean> => {
    const inputHash = await computePinHash('ADMIN', pin);
    const isMainAdmin = inputHash === settings.adminPinHash;
    const matchedExtraAdmin = adminUsers.find((u) => u.active && u.pinHash === inputHash);

    if (!isMainAdmin && !matchedExtraAdmin) {
      showToast('PIN Administrator salah!', 'error');
      return false;
    }
    setSession({ role: 'admin' });
    showToast(
      matchedExtraAdmin ? `Login Admin berhasil (${matchedExtraAdmin.name})!` : 'Login Admin berhasil!',
      'success',
    );
    if (settings.gsheetUrl.trim()) {
      void syncFromGSheet(currentMonth, true);
    }
    return true;
  };

  const handleAddAdminUser = useCallback(
    async (nameInput: string, pinInput: string) => {
      const cleanName = nameInput.trim();
      const cleanPin = pinInput.trim();

      if (!cleanName) {
        return { ok: false, message: 'Nama user admin wajib diisi.' };
      }
      if (!/^[0-9]{4,10}$/.test(cleanPin)) {
        return { ok: false, message: 'PIN admin harus berupa 4–10 digit angka.' };
      }

      const pinHash = await computePinHash('ADMIN', cleanPin);
      const isDuplicate =
        pinHash === settings.adminPinHash ||
        adminUsers.some((u) => u.active && u.pinHash === pinHash);

      if (isDuplicate) {
        return { ok: false, message: 'PIN tersebut sudah digunakan oleh admin lain.' };
      }

      const newUser: AdminUserAccount = {
        id: `ADM-${Date.now()}`,
        name: cleanName,
        pinHash,
        active: true,
        createdAt: new Date().toISOString(),
      };

      setAdminUsers((prev) => [...prev, newUser]);
      return { ok: true, message: `User admin "${cleanName}" berhasil ditambahkan.` };
    },
    [adminUsers, settings.adminPinHash],
  );

  const handleToggleAdminUser = useCallback((id: string) => {
    setAdminUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u)),
    );
  }, []);

  const handleDeleteAdminUser = useCallback((id: string) => {
    setAdminUsers((prev) => prev.filter((u) => u.id !== id));
  }, []);

  const handleLogout = () => {
    setSession(null);
    showToast('Anda telah keluar dari sistem.', 'info');
  };

  const handleSubmitOrders = async (newRecords: ReportRecord[]) => {
    const hasUrl = Boolean(settings.gsheetUrl.trim());
    let cloudStatus: 'ok' | 'opaque' | 'error' = 'error';

    if (hasUrl) {
      const groupedByMonth = new Map<string, ReportRecord[]>();
      newRecords.forEach((rec) => {
        const mk = rec.monthKey || getMonthKeyFromDateStr(rec.requestDate);
        if (!groupedByMonth.has(mk)) groupedByMonth.set(mk, []);
        groupedByMonth.get(mk)!.push(rec);
      });

      let allOk = true;
      let anyOpaque = false;
      for (const [mk, rows] of groupedByMonth.entries()) {
        const res = await postToGSheet({ action: 'appendOrders', monthKey: mk, rows });
        if (res === 'opaque') anyOpaque = true;
        if (res === 'error') allOk = false;
      }
      cloudStatus = allOk ? (anyOpaque ? 'opaque' : 'ok') : 'error';
    }

    const syncedFlag = hasUrl && (cloudStatus === 'ok' || cloudStatus === 'opaque');
    const finalRecords = newRecords.map((r) => ({ ...r, synced: syncedFlag }));
    setReports((prev) => [...prev, ...finalRecords]);

    if (!hasUrl) {
      showToast(
        `${finalRecords.length} baris (${finalRecords[0].docNumber}) tersimpan di browser lokal.`,
        'info',
      );
    } else if (cloudStatus === 'ok' || cloudStatus === 'opaque') {
      const timeLabel = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastSyncLabel(`Push ${timeLabel}`);
      showToast(
        `${finalRecords.length} baris (${finalRecords[0].docNumber}) tersimpan & dikirim ke Google Sheets!`,
        'success',
      );
    } else {
      showToast(
        `${finalRecords.length} baris tersimpan secara lokal, namun gagal terhubung ke Google Sheets.`,
        'warning',
      );
    }
  };

  const handleChangeStorePin = async (
    staffName: string,
    oldPin: string,
    newPin: string,
    retypePin: string,
  ): Promise<boolean> => {
    if (!session || session.role !== 'store' || !session.storeCode) return false;
    if (!staffName.trim()) {
      showToast('Nama Staff Toko pengubah wajib diisi.', 'error');
      return false;
    }
    if (!/^[0-9]{4,10}$/.test(newPin)) {
      showToast('PIN baru harus berupa 4 sampai 10 digit angka.', 'error');
      return false;
    }
    if (newPin !== retypePin) {
      showToast('PIN Baru dan Retype PIN Baru tidak cocok!', 'error');
      return false;
    }

    const currentRec = pinDatabase[session.storeCode];
    const currentHash = currentRec?.pinHash || INITIAL_STORE_PIN_HASHES[session.storeCode];
    if (!currentHash) {
      showToast('PIN awal toko belum tersedia.', 'error');
      return false;
    }

    const oldHash = await computePinHash(session.storeCode, oldPin);
    if (oldHash !== currentHash) {
      showToast('PIN Lama yang Anda masukkan salah!', 'error');
      return false;
    }

    const newHash = await computePinHash(session.storeCode, newPin);
    const updatedDb: Record<string, PinRecord> = {
      ...pinDatabase,
      [session.storeCode]: {
        pinHash: newHash,
        isCustom: newHash !== INITIAL_STORE_PIN_HASHES[session.storeCode],
        updatedBy: staffName.trim(),
        updatedAt: new Date().toISOString(),
      },
    };
    setPinDatabase(updatedDb);
    if (settings.gsheetUrl.trim()) {
      void syncPinDatabaseToGSheet(true, updatedDb);
    }
    showToast(`PIN toko ${session.storeCode} berhasil diperbarui!`, 'success');
    return true;
  };

  const handleDeleteReport = (id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id));
    showToast('Baris laporan dihapus dari tampilan lokal.', 'info');
  };

  const handleSyncPendingReports = async () => {
    if (!settings.gsheetUrl.trim()) {
      showToast('Atur URL Google Apps Script di tab Integrasi Google Sheets terlebih dahulu.', 'warning');
      return;
    }
    const unsynced = reports.filter((r) => !r.synced);
    if (unsynced.length === 0) {
      showToast('Semua laporan lokal sudah tersinkron ke Google Sheets.', 'info');
      return;
    }

    const byMonth = new Map<string, ReportRecord[]>();
    unsynced.forEach((r) => {
      const mk = r.monthKey || getMonthKeyFromDateStr(r.requestDate);
      if (!byMonth.has(mk)) byMonth.set(mk, []);
      byMonth.get(mk)!.push(r);
    });

    let successIds = new Set<string>();
    for (const [mk, rows] of byMonth.entries()) {
      const res = await postToGSheet({ action: 'appendOrders', monthKey: mk, rows });
      if (res === 'ok' || res === 'opaque') {
        rows.forEach((r) => successIds.add(r.id));
      }
    }

    if (successIds.size > 0) {
      setReports((prev) => prev.map((r) => (successIds.has(r.id) ? { ...r, synced: true } : r)));
      showToast(`${successIds.size} baris berhasil dikirim ke Google Sheets!`, 'success');
    } else {
      showToast('Gagal mengirim data ke Google Sheets.', 'error');
    }
  };

  const handleSaveStore = async (
    store: StoreInfo,
    editIndex: number,
    initialPin?: string,
  ): Promise<boolean> => {
    if (!store.code || !store.name || !store.region) {
      showToast('Kode, Nama Toko, dan Wilayah wajib diisi.', 'error');
      return false;
    }
    if (initialPin && !/^[0-9]{4,10}$/.test(initialPin)) {
      showToast('PIN Awal Toko harus 4-10 digit angka.', 'error');
      return false;
    }

    let nextStores = stores.slice();
    const dupIdx = stores.findIndex((s) => s.code === store.code);
    let nextStores = stores.slice();
    if (editIndex >= 0) {
      nextStores[editIndex] = { ...nextStores[editIndex], ...store };
      setStores(nextStores);
      void syncStoreMasterToGSheet(nextStores);
      showToast(`Data toko ${store.code} berhasil diperbarui.`, 'success');
      return true;
    }

    if (dupIdx >= 0) {
      nextStores[dupIdx] = { ...nextStores[dupIdx], ...store };
      setStores(nextStores);
    } else {
      nextStores = [...stores, store];
      setStores(nextStores);
    }

    let nextPinDb = pinDatabase;
    if (initialPin) {
      const pinHash = await computePinHash(store.code, initialPin);
      nextPinDb = {
        ...pinDatabase,
        [store.code]: {
          pinHash,
          isCustom: true,
          updatedBy: 'Admin',
          updatedAt: new Date().toISOString(),
        },
      };
      setPinDatabase(nextPinDb);
    } else if (!pinDatabase[store.code] && INITIAL_STORE_PIN_HASHES[store.code]) {
      nextPinDb = {
        ...pinDatabase,
        [store.code]: {
          pinHash: INITIAL_STORE_PIN_HASHES[store.code],
          isCustom: false,
          updatedBy: 'System (Master)',
          updatedAt: '-',
        },
      };
      setPinDatabase(nextPinDb);
    } else if (!pinDatabase[store.code]) {
      void syncStoreMasterToGSheet(nextStores, nextPinDb);
      showToast(
        `Toko ${store.code} disimpan. Atur PIN login toko di tab Database User & PIN.`,
        'info',
      );
      return true;
    }

    void syncStoreMasterToGSheet(nextStores, nextPinDb);
    showToast(`Data toko ${store.code} berhasil disimpan.`, 'success');
    return true;
  };

  const handleDeleteStore = (idx: number) => {
    const target = stores[idx];
    if (!target) return;
    const nextStores = stores.filter((_, i) => i !== idx);
    setStores(nextStores);
    void syncStoreMasterToGSheet(nextStores);
    showToast(`Toko ${target.code} dihapus dari daftar.`, 'info');
  };

  const handleImportStores = async (parsed: StoreInfo[], mode: 'upsert' | 'replace') => {
    let nextStores: StoreInfo[];
    if (mode === 'replace') {
      nextStores = parsed;
    } else {
      nextStores = stores.slice();
      parsed.forEach((p) => {
        const idx = nextStores.findIndex((s) => s.code === p.code);
        if (idx >= 0) {
          nextStores[idx] = { ...nextStores[idx], ...p };
        } else {
          nextStores.push(p);
        }
      });
    }
    const nextPinDb = buildReconciledPinDatabase(nextStores, pinDatabase);
    setStores(nextStores);
    setPinDatabase(nextPinDb);
    void syncStoreMasterToGSheet(nextStores, nextPinDb);
    showToast(`Berhasil mengimpor ${parsed.length} data toko.`, 'success');
  };

  const handleResetStoresDefault = () => {
    const nextStores = EMBEDDED_MASTER_DB.stores;
    const nextPinDb = buildReconciledPinDatabase(nextStores, pinDatabase);
    setStores(nextStores);
    setPinDatabase(nextPinDb);
    void syncStoreMasterToGSheet(nextStores, nextPinDb);
    showToast(
      `Database Store dikembalikan ke master default (${EMBEDDED_MASTER_DB.stores.length} gerai).`,
      'success',
    );
  };

  const handleSaveGroup = (group: ProductGroup, editIndex: number): boolean => {
    if (!group.code || !group.name) {
      showToast('Kode Korner dan Nama Group wajib diisi.', 'error');
      return false;
    }
    if (editIndex >= 0) {
      const next = groups.slice();
      next[editIndex] = { ...next[editIndex], ...group };
      setGroups(next);
      showToast(`Master Korner ${group.code} diperbarui.`, 'success');
      return true;
    }

    const dupIdx = groups.findIndex((g) => g.code.toUpperCase() === group.code.toUpperCase());
    if (dupIdx >= 0) {
      const next = groups.slice();
      next[dupIdx] = { ...next[dupIdx], ...group };
      setGroups(next);
    } else {
      setGroups((prev) => [...prev, group]);
    }
    showToast(`Master Korner ${group.code} disimpan.`, 'success');
    return true;
  };

  const handleDeleteGroup = (idx: number) => {
    const target = groups[idx];
    if (!target) return;
    setGroups((prev) => prev.filter((_, i) => i !== idx));
    showToast(`Korner ${target.code} dihapus.`, 'info');
  };

  const handleImportProducts = (
    parsedGroups: ProductGroup[],
    parsedCatalog: CatalogItem[],
    mode: 'upsert' | 'replace',
  ) => {
    if (mode === 'replace') {
      setGroups(parsedGroups);
      if (parsedCatalog.length > 0) setCatalogItems(parsedCatalog);
    } else {
      setGroups((prev) => {
        const next = prev.slice();
        parsedGroups.forEach((pg) => {
          const idx = next.findIndex((g) => g.code.toUpperCase() === pg.code.toUpperCase());
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              name: pg.name || next[idx].name,
              models: Array.from(new Set([...(next[idx].models || []), ...(pg.models || [])])).slice(0, 20),
              motifs: Array.from(new Set([...(next[idx].motifs || []), ...(pg.motifs || [])])).slice(0, 40),
              sizes: Array.from(new Set([...(next[idx].sizes || []), ...(pg.sizes || [])])).slice(0, 30),
            };
          } else {
            next.push(pg);
          }
        });
        return next;
      });
      if (parsedCatalog.length > 0) {
        setCatalogItems((prev) => [...parsedCatalog, ...prev].slice(0, 1500));
      }
    }
    showToast(`Berhasil memperbarui ${parsedGroups.length} master Korner & produk.`, 'success');
  };

  const handleResetGroupsDefault = () => {
    setGroups(EMBEDDED_MASTER_DB.groups);
    setCatalogItems(EMBEDDED_MASTER_DB.catalogItems);
    showToast('Database Product & Korner dikembalikan ke master default.', 'success');
  };

  const handleSaveGSheetSettings = (url: string, intervalSec: number) => {
    setSettings((prev) => ({
      ...prev,
      gsheetUrl: url,
      refreshInterval: Math.max(10, intervalSec || 15),
    }));
    showToast('Konfigurasi Google Sheets berhasil disimpan!', 'success');
    if (url) {
      void syncFromGSheet(currentMonth, true);
    }
  };

  const handleUpdateAdminPin = async (newPin: string): Promise<boolean> => {
    if (!/^[0-9]{4,10}$/.test(newPin)) {
      showToast('PIN Admin harus 4-10 digit angka.', 'error');
      return false;
    }
    const newHash = await computePinHash('ADMIN', newPin);
    setSettings((prev) => ({ ...prev, adminPinHash: newHash }));
    showToast('PIN Admin berhasil diperbarui dan dienkripsi (SHA-256)!', 'success');
    return true;
  };

  const handleSetStorePin = async (storeCode: string, newPin: string): Promise<boolean> => {
    if (!/^[0-9]{4,10}$/.test(newPin)) {
      showToast('PIN harus berupa 4-10 digit angka.', 'error');
      return false;
    }
    const newHash = await computePinHash(storeCode, newPin);
    const updatedDb: Record<string, PinRecord> = {
      ...pinDatabase,
      [storeCode]: {
        pinHash: newHash,
        isCustom: newHash !== INITIAL_STORE_PIN_HASHES[storeCode],
        updatedBy: 'Admin',
        updatedAt: new Date().toISOString(),
      },
    };
    setPinDatabase(updatedDb);
    if (settings.gsheetUrl.trim()) {
      void syncPinDatabaseToGSheet(true, updatedDb);
    }
    showToast(`PIN toko ${storeCode} berhasil diatur.`, 'success');
    return true;
  };

  const handleResetStorePin = (storeCode: string) => {
    const defaultHash = INITIAL_STORE_PIN_HASHES[storeCode];
    if (!defaultHash) {
      showToast(
        `Toko ${storeCode} adalah toko baru tanpa PIN master bawaan. Gunakan tombol Atur PIN.`,
        'warning',
      );
      return;
    }
    const updatedDb: Record<string, PinRecord> = {
      ...pinDatabase,
      [storeCode]: {
        pinHash: defaultHash,
        isCustom: false,
        updatedBy: 'Admin (Reset Awal)',
        updatedAt: new Date().toISOString(),
      },
    };
    setPinDatabase(updatedDb);
    if (settings.gsheetUrl.trim()) {
      void syncPinDatabaseToGSheet(true, updatedDb);
    }
    showToast(`PIN toko ${storeCode} dikembalikan ke PIN standar awal.`, 'success');
  };

  const handleImportPins = async (entries: ParsedPinEntry[]) => {
    const updatedDb: Record<string, PinRecord> = { ...pinDatabase };
    const nowIso = new Date().toISOString();
    let count = 0;

    for (const entry of entries) {
      let hash = entry.pinHash || '';
      if (!hash && entry.rawPin) {
        hash = await computePinHash(entry.code, entry.rawPin);
      }
      if (hash) {
        updatedDb[entry.code] = {
          pinHash: hash,
          isCustom: hash !== INITIAL_STORE_PIN_HASHES[entry.code],
          updatedBy: entry.updatedBy,
          updatedAt: nowIso,
        };
        count++;
      }
    }

    setPinDatabase(updatedDb);
    if (settings.gsheetUrl.trim()) {
      void syncPinDatabaseToGSheet(true, updatedDb);
    }
    showToast(`Berhasil memperbarui ${count} PIN toko dari file Excel.`, 'success');
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-slate-800">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onCancel={closeConfirm}
        onConfirm={() => {
          const fn = confirmState.onConfirm;
          closeConfirm();
          fn?.();
        }}
      />

      {!session ? (
        <LoginView
          stores={stores}
          onStoreLogin={handleStoreLogin}
          onAdminLogin={handleAdminLogin}
        />
      ) : (
        <>
          <header className="sticky top-0 z-30 bg-white border-b border-stone-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Boxes className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-base sm:text-lg tracking-tight truncate">
                      BK Replenishment Order
                    </span>
                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                      {session.role === 'admin' ? 'Administrator' : session.storeCode}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {session.role === 'admin'
                      ? 'Monitoring Pusat & Master Database'
                      : `${session.storeName || ''} · ${session.storeRegion || ''}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden md:inline-block text-xs font-mono text-slate-500 whitespace-nowrap">
                  {settings.gsheetUrl.trim() ? lastSyncLabel : 'Mode Lokal'}
                </span>
                {settings.gsheetUrl.trim() && (
                  <button
                    type="button"
                    disabled={refreshing}
                    onClick={() => void syncFromGSheet(currentMonth, false)}
                    className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </header>

          {session.role === 'store' ? (
            <StoreDashboard
              session={session}
              groups={groups}
              catalogItems={catalogItems}
              globalModels={EMBEDDED_MASTER_DB.globalModels}
              globalMotifs={EMBEDDED_MASTER_DB.globalMotifs}
              globalSizes={EMBEDDED_MASTER_DB.globalSizes}
              reports={reports}
              availableMonths={availableMonths}
              onSubmitOrders={handleSubmitOrders}
              onChangeStorePin={handleChangeStorePin}
              onRequestConfirm={requestConfirm}
              onToast={showToast}
            />
          ) : (
            <AdminDashboard
              stores={stores}
              groups={groups}
              reports={reports}
              pinDatabase={pinDatabase}
              settings={settings}
              availableMonths={availableMonths}
              adminUsers={adminUsers}
              onAddAdminUser={handleAddAdminUser}
              onToggleAdminUser={handleToggleAdminUser}
              onDeleteAdminUser={handleDeleteAdminUser}
              onDeleteReport={handleDeleteReport}
              onSyncPendingReports={handleSyncPendingReports}
              onSaveStore={handleSaveStore}
              onDeleteStore={handleDeleteStore}
              onImportStores={handleImportStores}
              onResetStoresDefault={handleResetStoresDefault}
              onSaveGroup={handleSaveGroup}
              onDeleteGroup={handleDeleteGroup}
              onImportProducts={handleImportProducts}
              onResetGroupsDefault={handleResetGroupsDefault}
              onSaveGSheetSettings={handleSaveGSheetSettings}
              onTestGSheetConnection={(mk) => syncFromGSheet(mk || currentMonth, false)}
              onSyncPinDatabase={(silent) => syncPinDatabaseToGSheet(silent)}
              onUpdateAdminPin={handleUpdateAdminPin}
              onSetStorePin={handleSetStorePin}
              onResetStorePin={handleResetStorePin}
              onImportPins={handleImportPins}
              onRequestConfirm={requestConfirm}
              onToast={showToast}
            />
          )}
        </>
      )}
    </div>
  );
}
