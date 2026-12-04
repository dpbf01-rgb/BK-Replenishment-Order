import * as XLSX from 'xlsx';
import type { CatalogItem, PinRecord, ProductGroup, ReportRecord, StoreInfo } from '../types';
import { formatDisplayTimestamp, getMonthKeyFromDateStr, getTodayISO } from './dateAndStorage';

function sanitizeSheetBaseName(raw: string): string {
  return raw.replace(/[\\/?*[\]:]/g, '').trim() || 'Sheet';
}

function makeUniqueSheetName(base: string, usedNames: Set<string>): string {
  const clean = sanitizeSheetBaseName(base);
  let candidate = clean.substring(0, 31);
  let counter = 2;
  while (usedNames.has(candidate.toUpperCase())) {
    const suffix = `_${counter}`;
    candidate = clean.substring(0, 31 - suffix.length) + suffix;
    counter++;
  }
  usedNames.add(candidate.toUpperCase());
  return candidate;
}

export function formatReportRowForExcel(r: ReportRecord) {
  return {
    'No. Dokumen': r.docNumber || '-',
    'Kriteria RO': r.roCriteria || 'RO Monthly',
    'Timestamp': formatDisplayTimestamp(r.timestamp),
    'Tgl Permintaan': r.requestDate,
    'Periode Bulan': r.monthKey || getMonthKeyFromDateStr(r.requestDate),
    'Nama Staff Toko': r.staffName,
    'Kode Toko': r.storeCode,
    'Nama Toko': r.storeName,
    'Wilayah': r.storeRegion,
    'Kode Korner': r.kornerCode,
    'Group Brg': r.groupName,
    'Model': r.model || '',
    'Motif': r.motif || r.description || '',
    'Size': r.size || '',
    'Stock Fisik saat ini': r.stockAwal,
    'Brg Akan Diterima Toko': r.qtyPenerimaan,
    'QTY Penjualan': r.qtyPenjualan,
    'QTY Return': r.qtyReturn,
    'Est.Stock Akhir': r.stockAkhir,
    'Qty Permintaan': Number(r.qtyPermintaan) || 0,
    'Note': r.note || '',
    'Status': r.status,
  };
}

const REPORT_EXCEL_HEADERS = [
  'No. Dokumen',
  'Kriteria RO',
  'Timestamp',
  'Tgl Permintaan',
  'Periode Bulan',
  'Nama Staff Toko',
  'Kode Toko',
  'Nama Toko',
  'Wilayah',
  'Kode Korner',
  'Group Brg',
  'Model',
  'Motif',
  'Size',
  'Stock Fisik saat ini',
  'Brg Akan Diterima Toko',
  'QTY Penjualan',
  'QTY Return',
  'Est.Stock Akhir',
  'Qty Permintaan',
  'Note',
  'Status',
];

export function exportStoreReportsToExcel(
  storeCode: string,
  storeName: string,
  selectedMonth: string,
  rows: ReportRecord[],
): boolean {
  if (rows.length === 0) return false;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.map(formatReportRowForExcel));
  const used = new Set<string>();
  const sheetName = makeUniqueSheetName(`${storeCode} - ${storeName}`, used);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `BK_RO_${storeCode}_${selectedMonth}.xlsx`);
  return true;
}

export function exportAllStoresMultiSheetExcel(
  targetMonth: string,
  monthRows: ReportRecord[],
  stores: StoreInfo[],
): boolean {
  if (monthRows.length === 0) return false;
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  const wsAll = XLSX.utils.json_to_sheet(monthRows.map(formatReportRowForExcel));
  const rekapName = makeUniqueSheetName('Rekap_Semua_Toko', usedNames);
  XLSX.utils.book_append_sheet(wb, wsAll, rekapName);

  stores.forEach((s) => {
    const sRows = monthRows.filter((r) => r.storeCode === s.code);
    const ws =
      sRows.length > 0
        ? XLSX.utils.json_to_sheet(sRows.map(formatReportRowForExcel))
        : XLSX.utils.aoa_to_sheet([REPORT_EXCEL_HEADERS]);
    const safeName = makeUniqueSheetName(`${s.code}-${s.name}`, usedNames);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  XLSX.writeFile(wb, `BK_Replenishment_Order_${targetMonth}.xlsx`);
  return true;
}

export function exportPinDatabaseToExcel(
  stores: StoreInfo[],
  pinDatabase: Record<string, PinRecord>,
): void {
  const rows = stores.map((s, idx) => {
    const rec = pinDatabase[s.code] || { pinHash: '', isCustom: false, updatedBy: 'Default', updatedAt: '' };
    return {
      'No.': idx + 1,
      'Kode Toko': s.code,
      'Nama Toko': s.name,
      'Wilayah': s.region,
      'Status Keamanan': rec.isCustom ? 'PIN Kustom (SHA-256)' : 'PIN Awal (SHA-256)',
      'SHA256_Hash': rec.pinHash || '',
      'Terakhir Diubah Oleh': rec.updatedBy,
      'Waktu Update': formatDisplayTimestamp(rec.updatedAt),
    };
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Database_User_PIN');
  XLSX.writeFile(wb, `Database_User_PIN_BK_${getTodayISO()}.xlsx`);
}

export function downloadStoreMasterExcel(stores: StoreInfo[]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    stores.map((s, i) => ({
      'No.': i + 1,
      'Wilayah': s.region,
      'Toko': s.code,
      'Nama Toko': s.name,
    })),
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Store');
  XLSX.writeFile(wb, `Master_Database_Store_${getTodayISO()}.xlsx`);
}

export function downloadGroupMasterExcel(groups: ProductGroup[]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    groups.map((g) => ({
      'Kode Korner': g.code,
      'Nama Group': g.name,
      'Model Referensi': (g.models || []).join(', '),
      'Motif Referensi': (g.motifs || []).join(', '),
      'Size Referensi': (g.sizes || []).join(', '),
    })),
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Master_Korner_Product');
  XLSX.writeFile(wb, `Master_Database_Product_${getTodayISO()}.xlsx`);
}

function getCaseInsensitiveField(row: Record<string, unknown>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const target = cand.toLowerCase();
    const foundKey = keys.find((k) => k.trim().toLowerCase() === target);
    if (foundKey !== undefined && row[foundKey] !== undefined && row[foundKey] !== null) {
      return String(row[foundKey]).trim();
    }
  }
  return '';
}

export async function parseStoresFromExcelFile(file: File): Promise<StoreInfo[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const sheetName = wb.SheetNames.includes('Store') ? 'Store' : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);

  const parsed: StoreInfo[] = [];
  rows.forEach((r) => {
    const code = getCaseInsensitiveField(r, ['Toko', 'Kode Toko', 'code', 'Store Code']).toUpperCase();
    const name = getCaseInsensitiveField(r, ['Nama Toko', 'name', 'Store Name']);
    const region = getCaseInsensitiveField(r, ['Wilayah', 'region']).toUpperCase();
    if (code && name) {
      parsed.push({ code, name, region: region || '-' });
    }
  });
  return parsed;
}

export async function parseProductsFromExcelFile(
  file: File,
  existingGroups: ProductGroup[],
  mode: 'upsert' | 'replace',
): Promise<{ groups: ProductGroup[]; catalogItems: CatalogItem[] }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });

  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, rawMatrix.length); i++) {
    const row = rawMatrix[i];
    if (
      Array.isArray(row) &&
      row.some((c) => {
        const val = String(c || '').trim().toLowerCase();
        return val === 'korner' || val === 'kode korner' || val === 'sku';
      })
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { range: headerRowIdx });
  const kornerMap: Record<
    string,
    {
      code: string;
      name: string;
      motifs: Set<string>;
      sizes: Set<string>;
      models: Set<string>;
    }
  > = {};
  const newCatalog: CatalogItem[] = [];

  rows.forEach((r) => {
    const k = getCaseInsensitiveField(r, ['Korner', 'Kode Korner', 'code']).toUpperCase();
    if (!k || k === '-') return;

    const directGroup = getCaseInsensitiveField(r, ['Nama Group', 'Group Brg', 'Group']);
    const cat = getCaseInsensitiveField(r, ['Kategori Produk', 'Kategori']);
    const model = getCaseInsensitiveField(r, ['Model Barang', 'Model', 'Model Referensi']);
    const motif = getCaseInsensitiveField(r, ['Motif Batik', 'Motif', 'Motif Referensi']);
    const size = getCaseInsensitiveField(r, ['Size', 'Size Referensi']).toUpperCase();
    const bahan = getCaseInsensitiveField(r, ['Bahan']);
    const warna = getCaseInsensitiveField(r, ['Warna']);
    const proses = getCaseInsensitiveField(r, ['Proses Batik', 'Proses']);
    const sku = getCaseInsensitiveField(r, ['SKU']);
    const desc = getCaseInsensitiveField(r, ['Deskripsi']);

    if (!kornerMap[k]) {
      const existing = existingGroups.find((g) => g.code.toUpperCase() === k);
      kornerMap[k] = {
        code: k,
        name: directGroup || (existing ? existing.name : cat || `Korner ${k}`),
        motifs: new Set(mode === 'upsert' && existing ? existing.motifs || [] : []),
        sizes: new Set(mode === 'upsert' && existing ? existing.sizes || [] : []),
        models: new Set(mode === 'upsert' && existing ? existing.models || [] : []),
      };
    }

    if (directGroup) kornerMap[k].name = directGroup;
    if (motif && motif !== '-') {
      motif.split(',').forEach((m) => {
        if (m.trim()) kornerMap[k].motifs.add(m.trim());
      });
    }
    if (size && size !== '-') {
      size.split(',').forEach((sz) => {
        if (sz.trim()) kornerMap[k].sizes.add(sz.trim().toUpperCase());
      });
    }
    if (model && model !== '-') {
      model.split(',').forEach((md) => {
        if (md.trim()) kornerMap[k].models.add(md.trim().toUpperCase());
      });
    }

    if ((sku || desc || motif) && newCatalog.length < 1500) {
      newCatalog.push({
        k,
        sku: sku || '-',
        desc: desc || model,
        model: model || '-',
        motif: motif || '-',
        bahan: bahan || '-',
        proses: proses || '-',
        warna: warna || '-',
        size: size || '-',
        cat: cat || '-',
      });
    }
  });

  const parsedGroups: ProductGroup[] = Object.values(kornerMap).map((item) => ({
    code: item.code,
    name: item.name,
    motifs: Array.from(item.motifs).slice(0, 30),
    sizes: Array.from(item.sizes).slice(0, 25),
    models: Array.from(item.models).slice(0, 15),
    bahans: [],
    warnas: [],
  }));

  return { groups: parsedGroups, catalogItems: newCatalog };
}

export interface ParsedPinEntry {
  code: string;
  rawPin?: string;
  pinHash?: string;
  updatedBy: string;
}

export async function parsePinsFromExcelFile(file: File): Promise<ParsedPinEntry[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const sheetName = wb.SheetNames.includes('Database_User_PIN') ? 'Database_User_PIN' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });

  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(6, rawMatrix.length); i++) {
    const row = rawMatrix[i];
    if (
      Array.isArray(row) &&
      row.some((c) => String(c || '').trim().toLowerCase() === 'kode toko')
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { range: headerRowIdx });
  const result: ParsedPinEntry[] = [];

  rows.forEach((r) => {
    const code = getCaseInsensitiveField(r, ['Kode Toko', 'Toko']).toUpperCase();
    const rawPin = getCaseInsensitiveField(r, ['PIN Aktif Saat Ini', 'PIN Aktif', 'PIN Baru', 'PIN']);
    const pinHash = getCaseInsensitiveField(r, ['SHA256_Hash', 'SHA256 Hash', 'PIN Hash']).toLowerCase();
    const updatedBy = getCaseInsensitiveField(r, ['Terakhir Diubah Oleh', 'Diubah Oleh']) || 'Admin Excel Upload';
    if (!code) return;
    if (rawPin && /^[0-9]{4,10}$/.test(rawPin)) {
      result.push({ code, rawPin, updatedBy });
    } else if (pinHash && /^[a-f0-9]{64}$/.test(pinHash)) {
      result.push({ code, pinHash, updatedBy });
    }
  });

  return result;
}
