import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CalendarRange,
  CheckCircle,
  ClipboardPaste,
  Clock,
  CopyPlus,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FolderClock,
  Hash,
  KeyRound,
  Layers,
  ListOrdered,
  Plus,
  PlusCircle,
  Search,
  Send,
  Store,
  Trash2,
  User,
  UserCheck,
  Zap,
} from 'lucide-react';
import type {
  CatalogItem,
  OrderRowDraft,
  ProductGroup,
  ReportRecord,
  RoCriteria,
  Session,
  ToastType,
} from '../types';
import {
  formatDisplayTimestamp,
  formatMonthLabel,
  getMonthKeyFromDateStr,
  getTodayISO,
} from '../utils/dateAndStorage';
import { exportStoreReportsToExcel } from '../utils/excel';
import { ChangePinModal } from './ChangePinModal';
import { PasteExcelModal } from './PasteExcelModal';
import { ProductPickerModal, type SelectedProductPayload } from './ProductPickerModal';

interface StoreDashboardProps {
  session: Session;
  groups: ProductGroup[];
  catalogItems: CatalogItem[];
  globalModels: string[];
  globalMotifs: string[];
  globalSizes: string[];
  reports: ReportRecord[];
  availableMonths: string[];
  onSubmitOrders: (records: ReportRecord[]) => Promise<void>;
  onChangeStorePin: (
    staffName: string,
    oldPin: string,
    newPin: string,
    retypePin: string,
  ) => Promise<boolean>;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onToast: (message: string, type?: ToastType) => void;
}

function createEmptyRow(): OrderRowDraft {
  return {
    uid: `row-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    kornerCode: '',
    groupName: '',
    model: '',
    motif: '',
    size: '',
    stockAwal: '',
    qtyPenerimaan: '',
    qtyPenjualan: '',
    qtyReturn: '',
    qtyPermintaan: '',
    note: '',
  };
}

export function StoreDashboard({
  session,
  groups,
  catalogItems,
  globalModels,
  globalMotifs,
  globalSizes,
  reports,
  availableMonths,
  onSubmitOrders,
  onChangeStorePin,
  onRequestConfirm,
  onToast,
}: StoreDashboardProps) {
  const storeCode = session.storeCode || '';
  const storeName = session.storeName || '';
  const storeRegion = session.storeRegion || '';

  const [roCriteria, setRoCriteria] = useState<RoCriteria>('RO Monthly');
  const [requestDate, setRequestDate] = useState<string>(() => getTodayISO());
  const [staffName, setStaffName] = useState<string>('');
  const [rows, setRows] = useState<OrderRowDraft[]>(() => [
    createEmptyRow(),
    createEmptyRow(),
    createEmptyRow(),
  ]);
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>(() =>
    getTodayISO().substring(0, 7),
  );
  const [submitting, setSubmitting] = useState(false);

  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [changePinModalOpen, setChangePinModalOpen] = useState(false);
  const [pickerTargetUid, setPickerTargetUid] = useState<string | null>(null);

  const activeMonthFilter = availableMonths.includes(selectedMonthFilter)
    ? selectedMonthFilter
    : availableMonths[0] || getTodayISO().substring(0, 7);

  // Auto-number per store per month (resets to 001 on the 1st of every month)
  const docNumber = useMemo(() => {
    const monthKey = getMonthKeyFromDateStr(requestDate);
    const yyyymm = monthKey.replace('-', '');
    const prefix = `RO-${storeCode}-${yyyymm}-`;
    let maxSeq = 0;
    reports.forEach((r) => {
      if (r.storeCode === storeCode && r.docNumber && r.docNumber.startsWith(prefix)) {
        const parts = r.docNumber.split('-');
        const seqNum = parseInt(parts[parts.length - 1], 10);
        if (!Number.isNaN(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  }, [storeCode, requestDate, reports]);

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const awal = parseFloat(row.stockAwal) || 0;
      const terima = parseFloat(row.qtyPenerimaan) || 0;
      const jual = parseFloat(row.qtyPenjualan) || 0;
      const ret = parseFloat(row.qtyReturn) || 0;
      const akhir = awal + terima - (jual + ret);
      const isUrgent = akhir < 2 * jual;
      const hasContent = Boolean(
        row.kornerCode.trim() || row.groupName.trim() || row.model.trim() || row.motif.trim(),
      );
      return { row, awal, terima, jual, ret, akhir, isUrgent, hasContent };
    });
  }, [rows]);

  const summaryStats = useMemo(() => {
    let validCount = 0;
    let urgentCount = 0;
    computedRows.forEach((item) => {
      if (item.hasContent) {
        validCount++;
        if (item.isUrgent) urgentCount++;
      }
    });
    return { validCount, urgentCount };
  }, [computedRows]);

  const storeMonthReports = useMemo(() => {
    return reports.filter(
      (r) =>
        r.storeCode === storeCode &&
        (r.monthKey || getMonthKeyFromDateStr(r.requestDate)) === activeMonthFilter,
    );
  }, [reports, storeCode, activeMonthFilter]);

  const docHistoryList = useMemo(() => {
    const docMap = new Map<
      string,
      {
        docNumber: string;
        roCriteria: RoCriteria;
        requestDate: string;
        timestamp: string;
        staffName: string;
        totalItems: number;
        urgentCount: number;
        allSynced: boolean;
      }
    >();

    storeMonthReports.forEach((r) => {
      const docNo = r.docNumber || `LEGACY-${r.requestDate || 'UNKNOWN'}`;
      if (!docMap.has(docNo)) {
        docMap.set(docNo, {
          docNumber: docNo,
          roCriteria: r.roCriteria || 'RO Monthly',
          requestDate: r.requestDate,
          timestamp: r.timestamp,
          staffName: r.staffName,
          totalItems: 0,
          urgentCount: 0,
          allSynced: true,
        });
      }
      const entry = docMap.get(docNo)!;
      entry.totalItems += 1;
      if (r.status === 'Urgent') entry.urgentCount += 1;
      if (!r.synced) entry.allSynced = false;
    });

    return Array.from(docMap.values()).reverse();
  }, [storeMonthReports]);

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  const updateRowField = (uid: string, field: keyof OrderRowDraft, value: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        if (field === 'kornerCode') {
          const upper = value.toUpperCase();
          const matched = groups.find((g) => g.code.toUpperCase() === upper.trim());
          return {
            ...row,
            kornerCode: upper,
            groupName: matched ? matched.name : row.groupName,
          };
        }
        return { ...row, [field]: value };
      }),
    );
  };

  const addRows = (count = 1) => {
    setRows((prev) => [...prev, ...Array.from({ length: count }, () => createEmptyRow())]);
  };

  const removeRow = (uid: string) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [createEmptyRow()];
      }
      return prev.filter((r) => r.uid !== uid);
    });
  };

  const handleResetForm = () => {
    onRequestConfirm(
      'Reset Form Input?',
      'Semua baris yang sedang diketik pada form ini akan dikosongkan.',
      () => {
        setRows([createEmptyRow(), createEmptyRow(), createEmptyRow()]);
        onToast('Form input telah direset.', 'info');
      },
    );
  };

  const handleApplyPastedRows = (parsedRows: Omit<OrderRowDraft, 'uid'>[], replaceMode: boolean) => {
    const newDrafts: OrderRowDraft[] = parsedRows.map((item) => ({
      ...item,
      uid: `row-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    }));

    setRows((prev) => {
      if (replaceMode) return newDrafts;
      const nonEmpty = prev.filter(
        (r) => r.kornerCode.trim() || r.groupName.trim() || r.model.trim() || r.motif.trim(),
      );
      return [...nonEmpty, ...newDrafts];
    });
    setPasteModalOpen(false);
    onToast(`Berhasil memuat ${parsedRows.length} baris dari Excel.`, 'success');
  };

  const handleProductPicked = (payload: SelectedProductPayload) => {
    if (!pickerTargetUid) return;
    setRows((prev) =>
      prev.map((r) =>
        r.uid === pickerTargetUid
          ? {
              ...r,
              kornerCode: payload.kornerCode,
              groupName: payload.groupName,
              model: payload.model,
              motif: payload.motif,
              size: payload.size,
            }
          : r,
      ),
    );
    setPickerTargetUid(null);
    onToast('Referensi produk diterapkan ke baris form.', 'success');
  };

  const handleDuplicateDocument = (docNo: string) => {
    const matchedItems = reports.filter((r) => r.docNumber === docNo && r.storeCode === storeCode);
    if (matchedItems.length === 0) return;

    onRequestConfirm(
      'Salin Item Dokumen ke Form',
      `Muat ${matchedItems.length} item dari dokumen ${docNo} ke tabel input saat ini? (Nomor dokumen baru akan tetap digunakan)`,
      () => {
        setRoCriteria(matchedItems[0].roCriteria || 'RO Monthly');
        setRows(
          matchedItems.map((item) => ({
            uid: `row-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            kornerCode: item.kornerCode,
            groupName: item.groupName,
            model: item.model || '',
            motif: item.motif || item.description || '',
            size: item.size || '',
            stockAwal: String(item.stockAkhir ?? 0),
            qtyPenerimaan: '0',
            qtyPenjualan: '0',
            qtyReturn: '0',
            qtyPermintaan: String(item.qtyPermintaan ?? 0),
            note: item.note || '',
          })),
        );
        onToast(`Item dari ${docNo} berhasil dimuat ke form.`, 'success');
      },
    );
  };

  const handleSubmitOrder = async () => {
    if (!requestDate.trim()) {
      onToast('Tgl Permintaan wajib diisi!', 'error');
      return;
    }
    if (!staffName.trim()) {
      onToast('Nama Staff Toko wajib diisi!', 'error');
      return;
    }

    const monthKey = getMonthKeyFromDateStr(requestDate);
    const nowIso = new Date().toISOString();
    const newRecords: ReportRecord[] = [];

    computedRows.forEach(({ row, awal, terima, jual, ret, akhir, isUrgent, hasContent }) => {
      if (!hasContent) return;
      const model = row.model.trim().toUpperCase();
      const motif = row.motif.trim();
      newRecords.push({
        id: `RO-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        docNumber,
        roCriteria,
        timestamp: nowIso,
        requestDate,
        monthKey,
        staffName: staffName.trim(),
        storeCode,
        storeName,
        storeRegion,
        kornerCode: row.kornerCode.trim().toUpperCase(),
        groupName: row.groupName.trim(),
        model,
        motif,
        description: [model, motif].filter(Boolean).join(' | '),
        size: row.size.trim().toUpperCase(),
        stockAwal: awal,
        qtyPenerimaan: terima,
        qtyPenjualan: jual,
        qtyReturn: ret,
        stockAkhir: akhir,
        qtyPermintaan: parseFloat(row.qtyPermintaan) || 0,
        note: row.note.trim(),
        status: isUrgent ? 'Urgent' : 'Normal',
        synced: false,
      });
    });

    if (newRecords.length === 0) {
      onToast('Isi minimal 1 baris barang sebelum mengirim.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitOrders(newRecords);
      setSelectedMonthFilter(monthKey);
      setRoCriteria('RO Monthly');
      setRows([createEmptyRow(), createEmptyRow(), createEmptyRow()]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCurrentStore = () => {
    const ok = exportStoreReportsToExcel(
      storeCode,
      storeName,
      activeMonthFilter,
      storeMonthReports,
    );
    if (!ok) {
      onToast(
        `Belum ada data laporan tersimpan pada bulan ${formatMonthLabel(activeMonthFilter)}.`,
        'warning',
      );
    }
  };

  const pickerInitialKorner =
    rows.find((r) => r.uid === pickerTargetUid)?.kornerCode || '';

  return (
    <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <datalist id="korner-datalist">
        {groups.map((g) => (
          <option key={g.code} value={g.code}>
            {g.name} {g.category ? `(${g.category})` : ''}
          </option>
        ))}
      </datalist>

      {/* Store Identity + KPI Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 flex items-center justify-center shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-bold text-slate-900">{storeCode}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-orange-700">{storeRegion}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">{storeName}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hari Ini: <span className="font-semibold text-slate-700">{todayFormatted}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setChangePinModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs sm:text-sm font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-4 h-4 text-amber-700" />
              <span>Perubahan PIN</span>
            </button>
            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>Paste dari Excel</span>
            </button>
            <button
              type="button"
              onClick={() => addRows(1)}
              className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-800 text-xs sm:text-sm font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Baris</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Total Item Diinput</span>
            <div className="flex items-end justify-between mt-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {summaryStats.validCount}
              </span>
              <span className="p-2 rounded-xl bg-stone-100 text-slate-700">
                <ListOrdered className="w-4 h-4" />
              </span>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-rose-200 p-4 flex flex-col justify-between">
            <span className="text-xs font-semibold text-rose-700">Status Urgent</span>
            <div className="flex items-end justify-between mt-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-rose-600">
                {summaryStats.urgentCount}
              </span>
              <span className="p-2 rounded-xl bg-rose-100 text-rose-600">
                <AlertCircle className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Request Metadata Header */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-orange-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Identitas Pengajuan Permintaan Barang
            </h3>
          </div>
          <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
            <Hash className="w-3.5 h-3.5" /> Auto-Numbering Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label
              htmlFor="input-no-dokumen"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              No. Dokumen Pengajuan
            </label>
            <div className="relative">
              <input
                id="input-no-dokumen"
                type="text"
                readOnly
                value={docNumber}
                className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 pr-9 text-sm font-mono font-bold text-slate-900 cursor-not-allowed focus:outline-none"
              />
              <FileCheck2 className="w-4 h-4 text-orange-600 absolute right-3 top-3" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kriteria / Mode RO <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-2 gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
              <button
                type="button"
                onClick={() => setRoCriteria('RO Monthly')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                  roCriteria === 'RO Monthly'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>RO Monthly</span>
              </button>
              <button
                type="button"
                onClick={() => setRoCriteria('RO Urgent')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                  roCriteria === 'RO Urgent'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-rose-700'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>RO Urgent</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="input-tgl-permintaan"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Tgl Permintaan <span className="text-rose-600">*</span>
            </label>
            <input
              id="input-tgl-permintaan"
              type="date"
              required
              value={requestDate}
              onChange={(e) => setRequestDate(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-600"
            />
          </div>

          <div>
            <label
              htmlFor="input-nama-staff"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Nama Staff Toko <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <input
                id="input-nama-staff"
                type="text"
                required
                autoComplete="off"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Masukkan nama lengkap staff toko..."
                className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 pr-9 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-600"
              />
              <User className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>
          </div>

          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 flex items-center gap-2.5 text-xs text-slate-700">
            <CalendarCheck className="w-4 h-4 text-orange-600 shrink-0" />
            <span>
              Nomor urut otomatis reset ke <strong>001</strong> setiap pergantian bulan (
              <strong>tanggal 1</strong>).
            </span>
          </div>
        </div>
      </div>

      {/* Formula Info Bar */}
      <div className="bg-stone-100 border border-stone-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-orange-600 shrink-0" />
          <span>
            <strong>Referensi Database Product Aktif:</strong> Pilih <strong>Kode Korner</strong>{' '}
            untuk saran otomatis <strong>Model Barang</strong>, <strong>Motif Batik</strong> &amp;{' '}
            <strong>Size</strong>.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[11px]">
            Urgent
          </span>
          <span>
            jika <strong>Est.Stock Akhir &lt; 2 × QTY Penjualan</strong>
          </span>
        </div>
      </div>

      {/* Order Entry Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1550px]">
            <thead>
              <tr className="bg-slate-900 text-white text-xs uppercase tracking-wider">
                <th className="py-3 px-2.5 text-center w-11">No</th>
                <th className="py-3 px-2.5 w-28">Kode Korner</th>
                <th className="py-3 px-2.5 min-w-[175px]">Group Brg</th>
                <th className="py-3 px-2.5 min-w-[155px]">Model</th>
                <th className="py-3 px-2.5 min-w-[185px]">Motif</th>
                <th className="py-3 px-2.5 w-24">Size</th>
                <th className="py-3 px-2.5 w-28 text-right">Stock Fisik saat ini</th>
                <th className="py-3 px-2.5 w-32 text-right">Brg Akan Diterima Toko</th>
                <th className="py-3 px-2.5 w-28 text-right">QTY Penjualan</th>
                <th className="py-3 px-2.5 w-24 text-right">QTY Return</th>
                <th className="py-3 px-2.5 w-28 text-right bg-slate-800">Est.Stock Akhir</th>
                <th className="py-3 px-2.5 w-28 text-right bg-orange-900">Qty Permintaan</th>
                <th className="py-3 px-2.5 min-w-[165px]">Note</th>
                <th className="py-3 px-2.5 w-20 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {computedRows.map(({ row, akhir, isUrgent }, idx) => {
                const matchedGroup = groups.find(
                  (g) => g.code.toUpperCase() === row.kornerCode.trim().toUpperCase(),
                );
                const modelList =
                  matchedGroup && matchedGroup.models?.length > 0
                    ? matchedGroup.models
                    : globalModels.slice(0, 80);
                const motifList =
                  matchedGroup && matchedGroup.motifs?.length > 0
                    ? matchedGroup.motifs
                    : globalMotifs.slice(0, 100);
                const sizeList =
                  matchedGroup && matchedGroup.sizes?.length > 0
                    ? matchedGroup.sizes
                    : globalSizes.slice(0, 40);

                return (
                  <tr
                    key={row.uid}
                    className={`transition-colors ${
                      isUrgent ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-stone-50'
                    }`}
                  >
                    <td className="py-2 px-2.5 text-center font-semibold text-slate-500 font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        list="korner-datalist"
                        value={row.kornerCode}
                        onChange={(e) => updateRowField(row.uid, 'kornerCode', e.target.value)}
                        placeholder="7 / 71"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.groupName}
                        onChange={(e) => updateRowField(row.uid, 'groupName', e.target.value)}
                        placeholder="Nama Group Barang"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <datalist id={`dl-model-${row.uid}`}>
                        {Array.from(new Set(modelList)).map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                      <input
                        type="text"
                        list={`dl-model-${row.uid}`}
                        value={row.model}
                        onChange={(e) => updateRowField(row.uid, 'model', e.target.value)}
                        placeholder="Model (cth: KEMEJA)"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs uppercase focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <datalist id={`dl-motif-${row.uid}`}>
                        {Array.from(new Set(motifList)).map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                      <input
                        type="text"
                        list={`dl-motif-${row.uid}`}
                        value={row.motif}
                        onChange={(e) => updateRowField(row.uid, 'motif', e.target.value)}
                        placeholder="Motif Batik (ketik / pilih)"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <datalist id={`dl-size-${row.uid}`}>
                        {Array.from(new Set(sizeList)).map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                      <input
                        type="text"
                        list={`dl-size-${row.uid}`}
                        value={row.size}
                        onChange={(e) => updateRowField(row.uid, 'size', e.target.value)}
                        placeholder="S/M/L/XL"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs uppercase text-center focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        value={row.stockAwal}
                        onChange={(e) => updateRowField(row.uid, 'stockAwal', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        value={row.qtyPenerimaan}
                        onChange={(e) => updateRowField(row.uid, 'qtyPenerimaan', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        value={row.qtyPenjualan}
                        onChange={(e) => updateRowField(row.uid, 'qtyPenjualan', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        value={row.qtyReturn}
                        onChange={(e) => updateRowField(row.uid, 'qtyReturn', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2.5 text-right bg-stone-50">
                      <div className="flex flex-col items-end">
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            isUrgent ? 'text-rose-600' : 'text-slate-900'
                          }`}
                        >
                          {akhir}
                        </span>
                        {isUrgent && (
                          <span className="mt-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                            Urgent
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 bg-orange-50/40">
                      <input
                        type="number"
                        min="0"
                        value={row.qtyPermintaan}
                        onChange={(e) => updateRowField(row.uid, 'qtyPermintaan', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-orange-300 bg-white px-2.5 py-1.5 text-xs text-right font-mono tabular-nums font-bold text-slate-900 focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.note}
                        onChange={(e) => updateRowField(row.uid, 'note', e.target.value)}
                        placeholder="Catatan tambahan..."
                        className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-orange-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2 text-center">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setPickerTargetUid(row.uid)}
                          title="Cari Produk di Database"
                          className="p-1.5 rounded-lg text-orange-600 hover:bg-orange-100 transition"
                        >
                          <Search className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRow(row.uid)}
                          title="Hapus Baris"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-stone-50 px-4 py-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => addRows(1)}
              className="px-3.5 py-2 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4 text-orange-600" />
              <span>Tambah 1 Baris</span>
            </button>
            <button
              type="button"
              onClick={() => addRows(5)}
              className="px-3.5 py-2 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4 text-orange-600" />
              <span>+5 Baris</span>
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span>Reset Form</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCurrentStore}
              className="px-4 py-2 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-slate-800 text-xs sm:text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-orange-600" />
              <span>Download Excel Bulan Ini</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitOrder}
              className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Simpan &amp; Kirim ke Excel Bulanan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Document History */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <FolderClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Riwayat Dokumen Pengajuan</h3>
              <p className="text-xs text-slate-500">
                Daftar nomor dokumen pengajuan barang yang telah dibuat oleh toko ini
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 font-mono tabular-nums">
            {docHistoryList.length} Dokumen
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[850px] text-xs">
            <thead>
              <tr className="bg-slate-900 text-white uppercase">
                <th className="py-2.5 px-3">No. Dokumen</th>
                <th className="py-2.5 px-3">Kriteria RO</th>
                <th className="py-2.5 px-3">Tgl Permintaan</th>
                <th className="py-2.5 px-3">Waktu Kirim</th>
                <th className="py-2.5 px-3">Nama Staff</th>
                <th className="py-2.5 px-3 text-center">Jumlah Item</th>
                <th className="py-2.5 px-3 text-center">Item Urgent</th>
                <th className="py-2.5 px-3 text-center">Status Sync</th>
                <th className="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {docHistoryList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    Belum ada dokumen pengajuan pada periode {formatMonthLabel(activeMonthFilter)}.
                  </td>
                </tr>
              ) : (
                docHistoryList.map((doc) => (
                  <tr key={doc.docNumber} className="hover:bg-stone-50 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-orange-800">
                      {doc.docNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          doc.roCriteria === 'RO Urgent'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-orange-100 text-orange-800'
                        }`}
                      >
                        {doc.roCriteria}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{doc.requestDate || '-'}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {formatDisplayTimestamp(doc.timestamp)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {doc.staffName || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                      {doc.totalItems} Item
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      {doc.urgentCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                          {doc.urgentCount} Urgent
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {doc.allSynced ? (
                        <span className="text-emerald-700 font-semibold">Terkirim</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Lokal</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleDuplicateDocument(doc.docNumber)}
                        className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-800 font-semibold transition inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                        <span>Salin ke Form</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Store Detailed History */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Detail Riwayat Laporan Terkirim (Toko Ini)
            </h3>
            <p className="text-xs text-slate-500">
              Otomatis dikelompokkan per bulan input (file baru setiap tanggal 1)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="store-month-filter" className="text-xs font-semibold text-slate-600">
              Periode Bulan:
            </label>
            <select
              id="store-month-filter"
              value={activeMonthFilter}
              onChange={(e) => setSelectedMonthFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-600"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
            <span className="text-xs font-semibold text-slate-600 font-mono tabular-nums">
              {storeMonthReports.length} Baris
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1550px] text-xs">
            <thead>
              <tr className="bg-stone-100 text-slate-800 uppercase border-b border-stone-200">
                <th className="py-2.5 px-3">No. Dokumen</th>
                <th className="py-2.5 px-3">Kriteria RO</th>
                <th className="py-2.5 px-3">Waktu Input</th>
                <th className="py-2.5 px-3">Tgl Permintaan</th>
                <th className="py-2.5 px-3">Nama Staff Toko</th>
                <th className="py-2.5 px-3">Kode Korner</th>
                <th className="py-2.5 px-3">Group Brg</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Motif</th>
                <th className="py-2.5 px-3">Size</th>
                <th className="py-2.5 px-3 text-right">Stock Fisik</th>
                <th className="py-2.5 px-3 text-right">Brg Akan Diterima</th>
                <th className="py-2.5 px-3 text-right">Jual</th>
                <th className="py-2.5 px-3 text-right">Return</th>
                <th className="py-2.5 px-3 text-right">Est.Stock Akhir</th>
                <th className="py-2.5 px-3 text-right">Qty Permintaan</th>
                <th className="py-2.5 px-3">Note</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Sync GSheet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {storeMonthReports.length === 0 ? (
                <tr>
                  <td colSpan={19} className="py-8 text-center text-slate-400">
                    Belum ada riwayat laporan terkirim pada bulan{' '}
                    {formatMonthLabel(activeMonthFilter)}.
                  </td>
                </tr>
              ) : (
                storeMonthReports
                  .slice()
                  .reverse()
                  .map((r) => (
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
                      <td className="py-2.5 px-3 font-medium text-slate-800">{r.staffName}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-orange-800">
                        {r.kornerCode}
                      </td>
                      <td className="py-2.5 px-3">{r.groupName}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{r.model || '-'}</td>
                      <td className="py-2.5 px-3">{r.motif || r.description || '-'}</td>
                      <td className="py-2.5 px-3 font-mono">{r.size || '-'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.stockAwal}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {r.qtyPenerimaan}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {r.qtyPenjualan}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.qtyReturn}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                          r.status === 'Urgent' ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {r.stockAkhir}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-orange-800">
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
                        {r.synced ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle className="w-3.5 h-3.5" /> Sync
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Clock className="w-3.5 h-3.5" /> Lokal
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      <ProductPickerModal
        open={pickerTargetUid !== null}
        initialKorner={pickerInitialKorner}
        groups={groups}
        catalogItems={catalogItems}
        onSelect={handleProductPicked}
        onClose={() => setPickerTargetUid(null)}
      />

      <PasteExcelModal
        open={pasteModalOpen}
        groups={groups}
        onApply={handleApplyPastedRows}
        onClose={() => setPasteModalOpen(false)}
        onError={(msg) => onToast(msg, 'warning')}
      />

      <ChangePinModal
        open={changePinModalOpen}
        storeCode={storeCode}
        storeName={storeName}
        defaultStaffName={staffName}
        onSubmit={onChangeStorePin}
        onClose={() => setChangePinModalOpen(false)}
      />
    </main>
  );
}
