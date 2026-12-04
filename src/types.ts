export interface StoreInfo {
  code: string;
  name: string;
  region: string;
  officialName?: string;
  address?: string;
}

export interface ProductGroup {
  code: string;
  name: string;
  family?: string;
  category?: string;
  models: string[];
  motifs: string[];
  sizes: string[];
  bahans?: string[];
  warnas?: string[];
  proses?: string[];
  skuCount?: number;
}

export interface CatalogItem {
  k: string;
  sku: string;
  desc: string;
  model: string;
  motif: string;
  bahan: string;
  proses: string;
  warna: string;
  size: string;
  cat: string;
  fam?: string;
}

export interface MasterDatabase {
  stores: StoreInfo[];
  groups: ProductGroup[];
  globalModels: string[];
  globalMotifs: string[];
  globalSizes: string[];
  globalBahans: string[];
  globalWarnas: string[];
  globalProses: string[];
  catalogItems: CatalogItem[];
}

export type RoCriteria = 'RO Monthly' | 'RO Urgent';

export interface OrderRowDraft {
  uid: string;
  kornerCode: string;
  groupName: string;
  model: string;
  motif: string;
  size: string;
  stockAwal: string;
  qtyPenerimaan: string;
  qtyPenjualan: string;
  qtyReturn: string;
  qtyPermintaan: string;
  note: string;
}

export interface ReportRecord {
  id: string;
  docNumber: string;
  roCriteria: RoCriteria;
  timestamp: string;
  requestDate: string;
  monthKey: string;
  staffName: string;
  storeCode: string;
  storeName: string;
  storeRegion: string;
  kornerCode: string;
  groupName: string;
  model: string;
  motif: string;
  description: string;
  size: string;
  stockAwal: number;
  qtyPenerimaan: number;
  qtyPenjualan: number;
  qtyReturn: number;
  stockAkhir: number;
  qtyPermintaan: number;
  note: string;
  status: 'Urgent' | 'Normal';
  synced: boolean;
}

export interface PinRecord {
  pinHash: string;
  isCustom: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface AppSettings {
  adminPinHash: string;
  gsheetUrl: string;
  refreshInterval: number;
}

export interface Session {
  role: 'store' | 'admin';
  storeCode?: string;
  storeName?: string;
  storeRegion?: string;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface AdminUserAccount {
  id: string;
  name: string;
  pinHash: string;
  active: boolean;
  createdAt: string;
}
