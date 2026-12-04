import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Calendar,
  CloudCog,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileUp,
  Key,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  Sheet,
  ShieldAlert,
  ShieldCheck,
  Store,
  Tags,
  Trash2,
  UploadCloud,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { APPS_SCRIPT_TEMPLATE } from '../data/appsScriptTemplate';
import type {
  AdminUserAccount,
  AppSettings,
  CatalogItem,
  PinRecord,
  ProductGroup,
  ReportRecord,
  StoreInfo,
  ToastType,
} from '../types';
import {
  formatDisplayTimestamp,
  formatMonthLabel,
  getMonthKeyFromDateStr,
  getTodayISO,
  isValidAppsScriptUrl,
} from '../utils/dateAndStorage';
import {
  downloadGroupMasterExcel,
  downloadStoreMasterExcel,
  exportAllStoresMultiSheetExcel,
  exportPinDatabaseToExcel,
  parsePinsFromExcelFile,
  parseProductsFromExcelFile,
  parseStoresFromExcelFile,
  type ParsedPinEntry,
} from '../utils/excel';

type AdminTab = 'reports' | 'stores' | 'groups' | 'gsheet' | 'security';

interface AdminDashboardProps {
  stores: StoreInfo[];
  groups: ProductGroup[];
  reports: ReportRecord[];
  pinDatabase: Record<string, PinRecord>;
  settings: AppSettings;
  availableMonths: string[];
  adminUsers?: AdminUserAccount[];
  onAddAdminUser?: (name: string, pin: string) => Promise<{ ok: boolean; message: string }>;
  onToggleAdminUser?: (id: string) => void;
  onDeleteAdminUser?: (id: string) => void;
  onDeleteReport: (id: string) => void;
  onSyncPendingReports: () => Promise<void>;
  onSaveStore: (store: StoreInfo, editIndex: number, initialPin?: string) => Promise<boolean>;
  onDeleteStore: (idx: number) => void;
  onImportStores: (parsed: StoreInfo[], mode: 'upsert' | 'replace') => Promise<void>;
  onResetStoresDefault: () => void;
  onSaveGroup: (group: ProductGroup, editIndex: number) => boolean;
  onDeleteGroup: (idx: number) => void;
  onImportProducts: (
    parsedGroups: ProductGroup[],
    parsedCatalog: CatalogItem[],
    mode: 'upsert' | 'replace',
  ) => void;
  onResetGroupsDefault: () => void;
  onSaveGSheetSettings: (url: string, intervalSec: number) => void;
  onTestGSheetConnection: (monthKey?: string) => Promise<void>;
  onSyncPinDatabase: (silent?: boolean) => Promise<void>;
  onUpdateAdminPin: (newPin: string) => Promise<boolean>;
  onSetStorePin: (storeCode: string, newPin: string) => Promise<boolean>;
  onResetStorePin: (storeCode: string) => void;
  onImportPins: (entries: ParsedPinEntry[]) => Promise<void>;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onToast: (message: string, type?: ToastType) => void;
}

export function AdminDashboard({
  stores,
  groups,
  reports,
  pinDatabase,
  settings,
  availableMonths,
  adminUsers = [],
  onAddAdminUser,
  onToggleAdminUser,
  onDeleteAdminUser,
  onDeleteReport,
  onSyncPendingReports,
  onSaveStore,
  onDeleteStore,
  onImportStores,
  onResetStoresDefault,
  onSaveGroup,
  onDeleteGroup,
  onImportProducts,
  onResetGroupsDefault,
  onSaveGSheetSettings,
  onTestGSheetConnection,
  onSyncPinDatabase,
  onUpdateAdminPin,
  onSetStorePin,
  onResetStorePin,
  onImportPins,
  onRequestConfirm,
  onToast,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('reports');

  // Reports State
  const [monthFilter, setMonthFilter] = useState<string>(() => availableMonths[0] || getTodayISO().substring(0, 7));
  const [sheetFilter, setSheetFilter] = useState<string>('ALL');
  const [urgentOnly, setUrgentOnly] = useState<boolean>(false);

  // Stores Form State
  const [editStoreIdx, setEditStoreIdx] = useState<number>(-1);
  const [storeCodeInp, setStoreCodeInp] = useState('');
  const [storeNameInp, setStoreNameInp] = useState('');
  const [storeRegionInp, setStoreRegionInp] = useState('');
  const [storeInitPinInp, setStoreInitPinInp] = useState('');
  const [storeUploadMode, setStoreUploadMode] = useState<'upsert' | 'replace'>('upsert');
  const [storeSearch, setStoreSearch] = useState('');

  // Groups Form State
  const [editGroupIdx, setEditGroupIdx] = useState<number>(-1);
  const [groupCodeInp, setGroupCodeInp] = useState('');
  const [groupNameInp, setGroupNameInp] = useState('');
  const [groupModelsInp, setGroupModelsInp] = useState('');
  const [groupMotifsInp, setGroupMotifsInp] = useState('');
  const [groupSizesInp, setGroupSizesInp] = useState('');
  const [productUploadMode, setProductUploadMode] = useState<'upsert' | 'replace'>('upsert');
  const [groupSearch, setGroupSearch] = useState('');

  // GSheet State
  const [gsheetUrlInp, setGsheetUrlInp] = useState(settings.gsheetUrl || '');
  const [refreshIntervalInp, setRefreshIntervalInp] = useState(String(settings.refreshInterval || 15));

  // Admin & Extra Admin Users State
  const [newAdminPinInp, setNewAdminPinInp] = useState('');
  const [extraAdminNameInp, setExtraAdminNameInp] = useState('');
  const [extraAdminPinInp, setExtraAdminPinInp] = useState('');
  const [extraAdminSubmitting, setExtraAdminSubmitting] = useState(false);

  // Store Pin Modal State
  const [pinEditTarget, setPinEditTarget] = useState<StoreInfo | null>(null);
  const [pinEditValue, setPinEditValue] = useState('');

  useEffect(() => {
    setGsheetUrlInp(settings.gsheetUrl || '');
    setRefreshIntervalInp(String(settings.refreshInterval || 15));
  }, [settings.gsheetUrl, settings.refreshInterval]);

  const activeMonth = availableMonths.includes(monthFilter)
    ? monthFilter
    : availableMonths[0] || getTodayISO().substring(0, 7);

  const monthReports = useMemo(() => {
    return reports.filter(
      (r) => (r.monthKey || getMonthKeyFromDateStr(r.requestDate)) === activeMonth,
    );
  }, [reports, activeMonth]);

  const filteredReports = useMemo(() => {
    let list = monthReports;
    if (sheetFilter !== 'ALL') {
      list = list.filter((r) => r.storeCode === sheetFilter);
    }
    if (urgentOnly) {
      list = list.filter((r) => r.status === 'Urgent');
    }
    return list.slice().reverse();
  }, [monthReports, sheetFilter, urgentOnly]);

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toUpperCase();
    return stores
      .map((s, idx) => ({ store: s, idx }))
      .filter(
        ({ store }) =>
          !q ||
          store.code.toUpperCase().includes(q) ||
          store.name.toUpperCase().includes(q) ||
          store.region.toUpperCase().includes(q),
      );
  }, [stores, storeSearch]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toUpperCase();
    return groups
      .map((g, idx) => ({ group: g, idx }))
      .filter(
        ({ group }) =>
          !q ||
          group.code.toUpperCase().includes(q) ||
          group.name.toUpperCase().includes(q) ||
          (group.motifs || []).some((m) => m.toUpperCase().includes(q)),
      );
  }, [groups, groupSearch]);

  const handleSaveStoreForm = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onSaveStore(
      {
        code: storeCodeInp.trim().toUpperCase(),
        name: storeNameInp.trim(),
        region: storeRegionInp.trim().toUpperCase(),
      },
      editStoreIdx,
      storeInitPinInp.trim() || undefined,
    );
    if (ok) resetStoreForm();
  };

  const resetStoreForm = () => {
    setEditStoreIdx(-1);
    setStoreCodeInp('');
    setStoreNameInp('');
    setStoreRegionInp('');
    setStoreInitPinInp('');
  };

  const handleImportStoresFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseStoresFromExcelFile(file);
      if (parsed.length === 0) {
        onToast('Tidak ditemukan kolom Toko / Kode Toko dan Nama Toko pada file.', 'error');
      } else {
        await onImportStores(parsed, storeUploadMode);
      }
    } catch {
      onToast('Gagal membaca file Excel Database Store.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveGroupForm = (e: FormEvent) => {
    e.preventDefault();
    const ok = onSaveGroup(
      {
        code: groupCodeInp.trim().toUpperCase(),
        name: groupNameInp.trim(),
        models: groupModelsInp
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        motifs: groupMotifsInp
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        sizes: groupSizesInp
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        bahans: [],
        warnas: [],
      },
      editGroupIdx,
    );
    if (ok) resetGroupForm();
  };

  const resetGroupForm = () => {
    setEditGroupIdx(-1);
    setGroupCodeInp('');
    setGroupNameInp('');
    setGroupModelsInp('');
    setGroupMotifsInp('');
    setGroupSizesInp('');
  };

  const handleImportProductsFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { groups: parsedGroups, catalogItems: parsedCatalog } =
        await parseProductsFromExcelFile(file, groups, productUploadMode);
      if (parsedGroups.length === 0) {
        onToast('File Excel kosong atau kolom Korner tidak terbaca.', 'error');
      } else {
        onImportProducts(parsedGroups, parsedCatalog, productUploadMode);
      }
    } catch {
      onToast('Gagal memproses file Excel Database Product.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportPinsFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const entries = await parsePinsFromExcelFile(file);
      if (entries.length === 0) {
        onToast('Tidak ada baris PIN valid (4-10 digit angka) yang ditemukan pada file.', 'warning');
      } else {
        await onImportPins(entries);
      }
    } catch {
      onToast('Gagal memproses file Excel Database User & PIN.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveGSheetForm = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = gsheetUrlInp.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      onToast('URL harus berupa alamat http:// atau https:// yang valid.', 'error');
      return;
    }
    onSaveGSheetSettings(trimmed, parseInt(refreshIntervalInp, 10) || 15);
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([APPS_SCRIPT_TEMPLATE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyAppsScript = () => {
    navigator.clipboard
      .writeText(APPS_SCRIPT_TEMPLATE)
      .then(() => onToast('Kode Google Apps Script berhasil disalin!', 'success'))
      .catch(() => onToast('Gagal menyalin otomatis. Gunakan tombol Download Code.gs.', 'warning'));
  };

  const handleUpdateAdminPinForm = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onUpdateAdminPin(newAdminPinInp.trim());
    if (ok) setNewAdminPinInp('');
  };

  const handleCreateExtraAdminForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAddAdminUser) return;
    setExtraAdminSubmitting(true);
    try {
      const res = await onAddAdminUser(extraAdminNameInp, extraAdminPinInp);
      onToast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        setExtraAdminNameInp('');
        setExtraAdminPinInp('');
      }
    } finally {
      setExtraAdminSubmitting(false);
    }
  };

  return (
    <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-stone-200">
        {(
          [
            { id: 'reports', label: 'Laporan Bulanan (1 Toko = 1 Sheet)', icon: FileSpreadsheet },
            { id: 'stores', label: `Database Toko (${stores.length} Gerai)`, icon: Store },
            { id: 'groups', label: 'Database Product & Korner', icon: Tags },
            { id: 'gsheet', label: 'Integrasi Google Sheets (Tgl 1)', icon: CloudCog },
            { id: 'security', label: 'Database User & PIN', icon: ShieldAlert },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: REPORTS */}
      {activeTab === 'reports' && (
        <section className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Monitoring Replenishment Order per Bulan &amp; per Toko
              </h2>
              <p className="text-xs text-slate-500">
                Setiap tanggal 1 otomatis membuka periode file baru; file bulan sebelumnya tetap tersimpan terpisah
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-300 px-3 py-2 rounded-xl">
                <Calendar className="w-4 h-4 text-orange-600" />
                <span className="text-xs font-semibold text-slate-700">Bulan File:</span>
                <select
                  value={activeMonth}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)} ({m})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={onSyncPendingReports}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-800 text-xs sm:text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <UploadCloud className="w-4 h-4 text-orange-600" />
                <span>Push ke GSheet</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = exportAllStoresMultiSheetExcel(activeMonth, monthReports, stores);
                  if (!ok) {
                    onToast(
                      `Belum ada data laporan pada periode ${formatMonthLabel(activeMonth)}.`,
                      'warning',
                    );
                  }
                }}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Excel Multi-Sheet Bulan Terpilih</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            <div className="bg-stone-50 px-4 pt-3 border-b border-stone-200 flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSheetFilter('ALL')}
                className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold whitespace-nowrap shrink-0 border-t border-x transition ${
                  sheetFilter === 'ALL'
                    ? 'bg-white text-orange-700 border-stone-200 -mb-px'
                    : 'bg-stone-100 text-slate-600 border-transparent hover:bg-stone-200'
                }`}
              >
                Rekap_Semua_Toko ({monthReports.length})
              </button>
              {stores.map((s) => {
                const count = monthReports.filter((r) => r.storeCode === s.code).length;
                const active = sheetFilter === s.code;
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setSheetFilter(s.code)}
                    className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold whitespace-nowrap shrink-0 border-t border-x transition ${
                      active
                        ? 'bg-white text-orange-700 border-stone-200 -mb-px'
                        : 'bg-stone-100 text-slate-600 border-transparent hover:bg-stone-200'
                    }`}
                  >
                    {s.code} - {s.name} ({count})
                  </button>
                );
              })}
            </div>

            <div className="p-4 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-slate-700">
                {sheetFilter === 'ALL'
                  ? `File Periode: ${formatMonthLabel(activeMonth)} · Sheet: Rekap_Semua_Toko (${filteredReports.length} baris)`
                  : `File Periode: ${formatMonthLabel(activeMonth)} · Sheet: ${sheetFilter} (${filteredReports.length} baris)`}
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={urgentOnly}
                  onChange={(e) => setUrgentOnly(e.target.checked)}
                  className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="font-semibold text-rose-700">Tampilkan Urgent Saja</span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1650px] text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white uppercase">
                    <th className="py-3 px-3">No. Dokumen</th>
                    <th className="py-3 px-3">Kriteria RO</th>
                    <th className="py-3 px-3">Timestamp</th>
                    <th className="py-3 px-3">Tgl Permintaan</th>
                    <th className="py-3 px-3">Nama Staff Toko</th>
                    <th className="py-3 px-3">Kode Toko</th>
                    <th className="py-3 px-3">Nama Toko</th>
                    <th className="py-3 px-3">Wilayah</th>
                    <th className="py-3 px-3">Kode Korner</th>
                    <th className="py-3 px-3">Group Brg</th>
                    <th className="py-3 px-3">Model</th>
                    <th className="py-3 px-3">Motif</th>
                    <th className="py-3 px-3">Size</th>
                    <th className="py-3 px-3 text-right">Stock Fisik</th>
                    <th className="py-3 px-3 text-right">Brg Akan Diterima</th>
                    <th className="py-3 px-3 text-right">Jual</th>
                    <th className="py-3 px-3 text-right">Return</th>
                    <th className="py-3 px-3 text-right bg-slate-800">Est.Stock Akhir</th>
                    <th className="py-3 px-3 text-right bg-orange-900">Qty Permintaan</th>
                    <th className="py-3 px-3">Note</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredReports.length === 0 ? (
                    <tr>
                      <td colSpan={22} className="py-10 text-center text-slate-400">
                        Belum ada data laporan pada periode {formatMonthLabel(activeMonth)} di sheet ini.
                      </td>
                    </tr>
                  ) : (
                    filteredReports.map((r) => (
                      <tr key={r.id} className="hover:bg-stone-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-orange-800">
                          {r.docNumber || '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.roCriteria === 'RO Urgent'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-orange-100 text-orange-800'
                            }`}
                          >
                            {r.roCriteria || 'RO Monthly'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                          {formatDisplayTimestamp(r.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold">{r.requestDate}</td>
                        <td className="py-2.5 px-3 font-medium">{r.staffName}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-orange-800">
                          {r.storeCode}
                        </td>
                        <td className="py-2.5 px-3">{r.storeName}</td>
                        <td className="py-2.5 px-3 text-slate-500">{r.storeRegion}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">{r.kornerCode}</td>
                        <td className="py-2.5 px-3">{r.groupName}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {r.model || '-'}
                        </td>
                        <td className="py-2.5 px-3">{r.motif || r.description || '-'}</td>
                        <td className="py-2.5 px-3 font-mono">{r.size || '-'}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.stockAwal}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.qtyPenerimaan}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.qtyPenjualan}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.qtyReturn}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold bg-stone-50 ${
                            r.status === 'Urgent' ? 'text-rose-600' : 'text-slate-900'
                          }`}
                        >
                          {r.stockAkhir}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold bg-orange-50/50 text-orange-900">
                          {Number(r.qtyPermintaan) || 0}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{r.note || '-'}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.status === 'Urgent'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm(
                                'Hapus Baris Laporan?',
                                'Data baris ini akan dihapus dari tampilan lokal.',
                                () => onDeleteReport(r.id),
                              )
                            }
                            title="Hapus Baris"
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: DATABASE TOKO */}
      {activeTab === 'stores' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editStoreIdx >= 0 ? 'Edit Data Toko' : 'Tambah / Ubah Toko'}
              </h3>
              {editStoreIdx >= 0 && (
                <button
                  type="button"
                  onClick={resetStoreForm}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveStoreForm} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kode Toko</label>
                <input
                  type="text"
                  required
                  value={storeCodeInp}
                  onChange={(e) => setStoreCodeInp(e.target.value)}
                  placeholder="Contoh: MCT"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Toko</label>
                <input
                  type="text"
                  required
                  value={storeNameInp}
                  onChange={(e) => setStoreNameInp(e.target.value)}
                  placeholder="Contoh: Mall Ciputra Tangerang"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Wilayah</label>
                <input
                  type="text"
                  required
                  value={storeRegionInp}
                  onChange={(e) => setStoreRegionInp(e.target.value)}
                  placeholder="Contoh: BANTEN"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              {editStoreIdx < 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    PIN Awal Toko (Opsional, 4-10 digit)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,10}"
                    maxLength={10}
                    value={storeInitPinInp}
                    onChange={(e) => setStoreInitPinInp(e.target.value)}
                    placeholder="Kosongkan jika pakai PIN master / atur nanti"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono tracking-widest focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  />
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Data Toko</span>
              </button>
            </form>

            <hr className="border-stone-200" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Upload / Refresh Database Store (.xlsx / .csv)
              </h4>
              <p className="text-xs text-slate-500">
                Mendukung format file <code className="bg-stone-100 px-1 rounded">Database Store.xlsx</code>{' '}
                (kolom <code>Toko</code>, <code>Nama Toko</code>, <code>Wilayah</code>).
              </p>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="store-upload-mode"
                    checked={storeUploadMode === 'upsert'}
                    onChange={() => setStoreUploadMode('upsert')}
                    className="text-orange-600"
                  />
                  <span>Tambah &amp; Perbarui (Merge)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="store-upload-mode"
                    checked={storeUploadMode === 'replace'}
                    onChange={() => setStoreUploadMode('replace')}
                    className="text-orange-600"
                  />
                  <span>Ganti Total (Replace)</span>
                </label>
              </div>
              <label className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 text-slate-800 text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition">
                <FileUp className="w-4 h-4 text-orange-600" />
                <span>Upload File Excel Database Store</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportStoresFile}
                  className="hidden"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadStoreMasterExcel(stores)}
                  className="py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-medium transition flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Store</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRequestConfirm(
                      'Refresh Database Store Default?',
                      'Kembalikan daftar toko sesuai master Database Store.xlsx (77 gerai)?',
                      onResetStoresDefault,
                    )
                  }
                  className="py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium transition flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refresh Default</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Daftar Master Database Toko</h3>
                <p className="text-xs text-slate-500">
                  Perubahan langsung menyegarkan dropdown login Staff Toko &amp; tab laporan
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={storeSearch}
                  onChange={(e) => setStoreSearch(e.target.value)}
                  placeholder="Cari kode / nama toko..."
                  className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
                <span className="text-xs font-bold font-mono tabular-nums text-slate-700">
                  {filteredStores.length} / {stores.length} Toko
                </span>
              </div>
            </div>

            <div className="overflow-x-auto flex-1 max-h-[560px]">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-stone-100 text-slate-700 text-xs uppercase border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-4">Kode Toko</th>
                    <th className="py-3 px-4">Nama Toko</th>
                    <th className="py-3 px-4">Wilayah</th>
                    <th className="py-3 px-4 text-center w-28">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredStores.map(({ store, idx }) => (
                    <tr key={`${store.code}-${idx}`} className="hover:bg-stone-50">
                      <td className="py-3 px-4 font-mono font-bold text-orange-800">
                        {store.code}
                      </td>
                      <td className="py-3 px-4 font-medium">{store.name}</td>
                      <td className="py-3 px-4 text-slate-600">{store.region}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditStoreIdx(idx);
                              setStoreCodeInp(store.code);
                              setStoreNameInp(store.name);
                              setStoreRegionInp(store.region);
                            }}
                            title="Edit"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm(
                                'Hapus Toko?',
                                `Hapus toko ${store.code} - ${store.name} dari database?`,
                                () => onDeleteStore(idx),
                              )
                            }
                            title="Hapus"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: DATABASE PRODUCT & KORNER */}
      {activeTab === 'groups' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editGroupIdx >= 0 ? 'Edit Korner & Referensi Produk' : 'Tambah / Ubah Korner & Group'}
              </h3>
              {editGroupIdx >= 0 && (
                <button
                  type="button"
                  onClick={resetGroupForm}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveGroupForm} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kode Korner</label>
                <input
                  type="text"
                  required
                  value={groupCodeInp}
                  onChange={(e) => setGroupCodeInp(e.target.value)}
                  placeholder="Contoh: 71"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Group Barang
                </label>
                <input
                  type="text"
                  required
                  value={groupNameInp}
                  onChange={(e) => setGroupNameInp(e.target.value)}
                  placeholder="Contoh: Blouse Paris,Rayon,Rayon twill"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Daftar Model Referensi (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={groupModelsInp}
                  onChange={(e) => setGroupModelsInp(e.target.value)}
                  placeholder="Contoh: KEMEJA, HEM, BLOUSE, DRESS"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Daftar Motif Referensi (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={groupMotifsInp}
                  onChange={(e) => setGroupMotifsInp(e.target.value)}
                  placeholder="Contoh: PARANG, KAWUNG, SEKAR JAGAD"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Daftar Size Referensi (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={groupSizesInp}
                  onChange={(e) => setGroupSizesInp(e.target.value)}
                  placeholder="Contoh: S, M, L, XL, 2XL, ALL"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Master Korner</span>
              </button>
            </form>

            <hr className="border-stone-200" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Upload / Refresh Database Product (.xlsx / .csv)
              </h4>
              <p className="text-xs text-slate-500">
                Upload file <code className="bg-stone-100 px-1 rounded">Database Product.xlsx</code>{' '}
                atau template Korner untuk memperbarui master Korner, Motif Batik, dan Size.
              </p>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="product-upload-mode"
                    checked={productUploadMode === 'upsert'}
                    onChange={() => setProductUploadMode('upsert')}
                    className="text-orange-600"
                  />
                  <span>Tambah &amp; Perbarui (Merge)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="product-upload-mode"
                    checked={productUploadMode === 'replace'}
                    onChange={() => setProductUploadMode('replace')}
                    className="text-orange-600"
                  />
                  <span>Ganti Total (Replace)</span>
                </label>
              </div>
              <label className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 text-slate-800 text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition">
                <FileUp className="w-4 h-4 text-orange-600" />
                <span>Upload File Excel Database Product</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportProductsFile}
                  className="hidden"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadGroupMasterExcel(groups)}
                  className="py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-medium transition flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Master</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRequestConfirm(
                      'Refresh Database Product Default?',
                      'Kembalikan seluruh referensi Korner, Motif Batik, dan Size dari Database Product.xlsx?',
                      onResetGroupsDefault,
                    )
                  }
                  className="py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium transition flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refresh Default</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Daftar Referensi Korner, Motif &amp; Size
                </h3>
                <p className="text-xs text-slate-500">
                  Terhubung langsung ke autocomplete form Staff Toko &amp; modal pencari produk
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Cari korner / group / motif..."
                  className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
                <span className="text-xs font-bold font-mono tabular-nums text-slate-700">
                  {filteredGroups.length} / {groups.length} Korner
                </span>
              </div>
            </div>

            <div className="overflow-x-auto flex-1 max-h-[560px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-stone-100 text-slate-700 uppercase border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3 w-20">Korner</th>
                    <th className="py-3 px-3">Nama Group / Kategori</th>
                    <th className="py-3 px-3">Model Barang</th>
                    <th className="py-3 px-3">Contoh Motif Referensi</th>
                    <th className="py-3 px-3">Size Referensi</th>
                    <th className="py-3 px-3 text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredGroups.map(({ group, idx }) => (
                    <tr key={`${group.code}-${idx}`} className="hover:bg-stone-50">
                      <td className="py-3 px-3 font-mono font-bold text-orange-800">
                        {group.code}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{group.name}</td>
                      <td className="py-3 px-3 font-semibold text-slate-700">
                        {(group.models || []).slice(0, 4).join(', ') || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {(group.motifs || []).slice(0, 4).join(', ') || '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {(group.sizes || []).slice(0, 6).join(', ') || '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditGroupIdx(idx);
                              setGroupCodeInp(group.code);
                              setGroupNameInp(group.name);
                              setGroupModelsInp((group.models || []).join(', '));
                              setGroupMotifsInp((group.motifs || []).join(', '));
                              setGroupSizesInp((group.sizes || []).join(', '));
                            }}
                            title="Edit"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm(
                                'Hapus Korner?',
                                `Hapus Korner ${group.code} - ${group.name}?`,
                                () => onDeleteGroup(idx),
                              )
                            }
                            title="Hapus"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: INTEGRASI GOOGLE SHEETS */}
      {activeTab === 'gsheet' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                <Sheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Koneksi Google Sheets Real-Time &amp; Rotasi Tanggal 1
                </h3>
                <p className="text-xs text-slate-500">
                  1 Toko = 1 Sheet (Append data) + Otomatis generate file baru setiap tanggal 1
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveGSheetForm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Google Apps Script Web App URL
                </label>
                <input
                  type="url"
                  value={gsheetUrlInp}
                  onChange={(e) => setGsheetUrlInp(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono focus:ring-2 focus:ring-orange-600 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Tempel URL Web App dari Google Apps Script Anda untuk mengaktifkan sinkronisasi cloud otomatis.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Interval Auto-Refresh Berkala
                </label>
                <select
                  value={refreshIntervalInp}
                  onChange={(e) => setRefreshIntervalInp(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm bg-white focus:ring-2 focus:ring-orange-600 focus:outline-none"
                >
                  <option value="10">Setiap 10 Detik</option>
                  <option value="15">Setiap 15 Detik (Direkomendasikan)</option>
                  <option value="30">Setiap 30 Detik</option>
                  <option value="60">Setiap 60 Detik</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Konfigurasi</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTestGSheetConnection(activeMonth)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-800 text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Wifi className="w-4 h-4 text-orange-600" />
                  <span>Uji Tarik Data (GET)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSyncPinDatabase(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Key className="w-4 h-4" />
                  <span>Sinkronkan Hash PIN</span>
                </button>
              </div>
            </form>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 text-xs text-slate-700 space-y-1.5">
              <p className="font-bold text-slate-900">
                Cara Kerja Otomatisasi File Excel / Google Sheets per Tanggal 1:
              </p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Setiap input dikelompokkan berdasarkan <strong>Bulan Input (YYYY-MM)</strong>. Saat tanggal berganti ke tanggal 1 bulan baru, periode baru aktif otomatis tanpa menghapus data bulan lalu.
                </li>
                <li>
                  Pada Google Apps Script, trigger <code>setupMonthlyRotationTrigger()</code> otomatis membuat file baru tiap tanggal 1 pukul 00:05, dan map per-bulan menjaga agar push bulan lama tidak menimpa bulan aktif.
                </li>
                <li>
                  Setiap toko memiliki tab sheet tersendiri (<code>KodeToko - NamaToko</code>) dengan mode append baris.
                </li>
              </ol>
            </div>
          </div>

          <div className="bg-slate-900 text-slate-100 rounded-2xl p-5 flex flex-col justify-between border border-slate-800">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 font-mono text-xs font-bold">
                    Code.gs
                  </span>
                  <span className="text-xs text-slate-400">
                    Apps Script (1 Toko = 1 Sheet + Auto File Baru Tgl 1)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCodeGs}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Code.gs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyAppsScript}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Kode</span>
                  </button>
                </div>
              </div>
              <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3.5 overflow-x-auto max-h-[390px] text-orange-300 leading-relaxed">
                {APPS_SCRIPT_TEMPLATE}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: DATABASE USER & PIN */}
      {activeTab === 'security' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Keamanan &amp; PIN Admin Utama</h3>
                  <p className="text-xs text-slate-500">Zero Plaintext PIN di GitHub (SHA-256 Salted)</p>
                </div>
              </div>

              <form onSubmit={handleUpdateAdminPinForm} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN Login Admin Utama Baru
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,10}"
                    required
                    value={newAdminPinInp}
                    onChange={(e) => setNewAdminPinInp(e.target.value)}
                    placeholder="Masukkan 4-10 digit PIN baru"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    PIN dienkripsi menggunakan SHA-256 sebelum disimpan.
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Perbarui PIN Admin Utama</span>
                </button>
              </form>

              <hr className="border-stone-200" />

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Upload / Export Database User &amp; PIN
                </h4>
                <p className="text-xs text-slate-500">
                  Upload file <code className="bg-stone-100 px-1 rounded">Database_User_PIN_BK.xlsx</code>{' '}
                  untuk memperbarui PIN toko secara massal.
                </p>
                <label className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 text-slate-800 text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition">
                  <FileUp className="w-4 h-4 text-orange-600" />
                  <span>Upload Excel Database User &amp; PIN</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportPinsFile}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => exportPinDatabaseToExcel(stores, pinDatabase)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Excel Database User &amp; PIN</span>
                </button>
              </div>
            </div>

            {/* Kartu Tambah & Kelola User Admin Tambahan */}
            <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">User Admin Tambahan</h3>
                  <p className="text-xs text-slate-500">
                    PIN admin utama tetap aktif; akun tambahan memakai hash SHA-256
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateExtraAdminForm} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Admin Tambahan
                  </label>
                  <input
                    type="text"
                    required
                    value={extraAdminNameInp}
                    onChange={(e) => setExtraAdminNameInp(e.target.value)}
                    placeholder="Contoh: Admin Merchandising 2"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN Login Admin Tambahan (4-10 digit)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,10}"
                    maxLength={10}
                    required
                    value={extraAdminPinInp}
                    onChange={(e) => setExtraAdminPinInp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Masukkan 4-10 digit PIN"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono font-bold tracking-widest focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={extraAdminSubmitting || !onAddAdminUser}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{extraAdminSubmitting ? 'Menyimpan...' : 'Tambah User Admin'}</span>
                </button>
              </form>

              <div className="divide-y divide-stone-100 border-t border-stone-200 pt-2">
                {adminUsers.length === 0 ? (
                  <p className="py-2 text-xs text-slate-400">
                    Belum ada user admin tambahan. Login admin masih memakai PIN utama.
                  </p>
                ) : (
                  adminUsers.map((adm) => (
                    <div
                      key={adm.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 truncate">{adm.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              adm.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-100 text-slate-500'
                            }`}
                          >
                            {adm.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 font-mono">
                          Dibuat: {formatDisplayTimestamp(adm.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {onToggleAdminUser && (
                          <button
                            type="button"
                            onClick={() => onToggleAdminUser(adm.id)}
                            className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-700 font-semibold"
                          >
                            {adm.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        )}
                        {onDeleteAdminUser && (
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm(
                                'Hapus User Admin?',
                                `Hapus akun admin tambahan "${adm.name}"?`,
                                () => onDeleteAdminUser(adm.id),
                              )
                            }
                            title="Hapus User Admin"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col">
            <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 bg-stone-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Database User &amp; PIN Toko ({stores.length} Gerai)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Status enkripsi SHA-256 aktif — tidak ada plaintext PIN pada source code GitHub
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" /> SHA-256 Protected
              </span>
            </div>

            <div className="overflow-x-auto flex-1 max-h-[560px]">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-slate-900 text-white text-xs uppercase">
                  <tr>
                    <th className="py-3 px-4">Kode Toko</th>
                    <th className="py-3 px-4">Nama Toko</th>
                    <th className="py-3 px-4">Wilayah</th>
                    <th className="py-3 px-4">Status Keamanan PIN</th>
                    <th className="py-3 px-4">Diubah Oleh</th>
                    <th className="py-3 px-4">Waktu Update</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {stores.map((s) => {
                    const rec = pinDatabase[s.code] || {
                      isCustom: false,
                      updatedBy: 'Default',
                      updatedAt: '-',
                    };
                    return (
                      <tr key={s.code} className="hover:bg-stone-50">
                        <td className="py-3 px-4 font-mono font-bold text-orange-800">{s.code}</td>
                        <td className="py-3 px-4 font-medium">{s.name}</td>
                        <td className="py-3 px-4 text-slate-500">{s.region}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                              rec.isCustom
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-100 text-slate-700'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            <span>{rec.isCustom ? 'PIN Kustom (SHA-256)' : 'PIN Awal (SHA-256)'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4">{rec.updatedBy || '-'}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {formatDisplayTimestamp(rec.updatedAt)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPinEditTarget(s);
                                setPinEditValue('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-800 font-semibold whitespace-nowrap shrink-0"
                            >
                              Atur PIN
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestConfirm(
                                  'Reset PIN Toko?',
                                  `Kembalikan PIN toko ${s.code} ke PIN standar awal?`,
                                  () => onResetStorePin(s.code),
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold whitespace-nowrap shrink-0"
                            >
                              Reset Awal
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {pinEditTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Atur PIN Toko"
            >
              <div className="bg-white rounded-2xl shadow-xl border border-stone-200 max-w-sm w-full p-6 space-y-4">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    Atur PIN Toko {pinEditTarget.code}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">{pinEditTarget.name}</p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await onSetStorePin(pinEditTarget.code, pinEditValue.trim());
                    if (ok) {
                      setPinEditTarget(null);
                      setPinEditValue('');
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PIN Baru (4-10 digit angka)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]{4,10}"
                      maxLength={10}
                      required
                      autoFocus
                      value={pinEditValue}
                      onChange={(e) => setPinEditValue(e.target.value)}
                      placeholder="Masukkan PIN baru"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono tracking-widest focus:ring-2 focus:ring-orange-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPinEditTarget(null);
                        setPinEditValue('');
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 bg-stone-100 hover:bg-stone-200"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700"
                    >
                      Simpan PIN
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
