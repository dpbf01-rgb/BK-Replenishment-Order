import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { CatalogItem, ProductGroup } from '../types';

export interface SelectedProductPayload {
  kornerCode: string;
  groupName: string;
  model: string;
  motif: string;
  size: string;
}

interface ProductPickerModalProps {
  open: boolean;
  initialKorner: string;
  groups: ProductGroup[];
  catalogItems: CatalogItem[];
  onSelect: (payload: SelectedProductPayload) => void;
  onClose: () => void;
}

export function ProductPickerModal({
  open,
  initialKorner,
  groups,
  catalogItems,
  onSelect,
  onClose,
}: ProductPickerModalProps) {
  const [kornerFilter, setKornerFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const upper = initialKorner.trim().toUpperCase();
    const exists = groups.some((g) => g.code.toUpperCase() === upper);
    setKornerFilter(exists ? upper : '');
    setSearchQuery('');
  }, [open, initialKorner, groups]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredItems = useMemo(() => {
    const kFilter = kornerFilter.trim().toUpperCase();
    const q = searchQuery.trim().toUpperCase();
    return catalogItems
      .filter((item) => {
        if (kFilter && String(item.k).toUpperCase() !== kFilter) return false;
        if (!q) return true;
        return (
          String(item.motif).toUpperCase().includes(q) ||
          String(item.model).toUpperCase().includes(q) ||
          String(item.desc).toUpperCase().includes(q) ||
          String(item.sku).toUpperCase().includes(q) ||
          String(item.size).toUpperCase().includes(q) ||
          String(item.bahan).toUpperCase().includes(q)
        );
      })
      .slice(0, 80);
  }, [catalogItems, kornerFilter, searchQuery]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Referensi Database Product"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-4xl w-full p-6 flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Referensi Database Product (Korner / Model / Motif / Size)
              </h3>
              <p className="text-xs text-slate-500">
                Pilih produk dari Database Product untuk mengisi otomatis baris form
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Filter Korner
            </label>
            <select
              value={kornerFilter}
              onChange={(e) => setKornerFilter(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-orange-600 focus:outline-none"
            >
              <option value="">Semua Korner ({groups.length})</option>
              {groups.map((g) => (
                <option key={g.code} value={g.code}>
                  Korner {g.code} - {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Cari Motif / Model / Deskripsi / SKU / Size
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ketik motif (misal: PARANG, KAWUNG, SEKAR), model, atau SKU..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-xs focus:ring-2 focus:ring-orange-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-auto flex-1 border border-stone-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-900 text-white uppercase">
              <tr>
                <th className="py-2.5 px-3">Korner</th>
                <th className="py-2.5 px-3">Group / Kategori</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Motif Batik</th>
                <th className="py-2.5 px-3">Bahan</th>
                <th className="py-2.5 px-3">Size</th>
                <th className="py-2.5 px-3 text-center">Pilih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Tidak ada produk yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const grp = groups.find(
                    (g) => g.code.toUpperCase() === String(item.k).toUpperCase(),
                  );
                  const grpLabel = grp ? grp.name : item.cat || '-';
                  const modelVal = item.model && item.model !== '-' ? item.model : '';
                  const motifVal = item.motif && item.motif !== '-' ? item.motif : '';
                  const subMeta = [
                    item.proses !== '-' ? item.proses : '',
                    item.warna !== '-' ? item.warna : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={`${item.sku}-${idx}`} className="hover:bg-orange-50/50">
                      <td className="py-2 px-3 font-mono font-bold text-orange-800">{item.k}</td>
                      <td className="py-2 px-3 text-slate-700">{grpLabel}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{modelVal || '-'}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{motifVal || '-'}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          SKU: {item.sku}
                          {subMeta ? ` · ${subMeta}` : ''}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{item.bahan}</td>
                      <td className="py-2 px-3 font-mono font-bold">{item.size}</td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onSelect({
                              kornerCode: item.k,
                              groupName: grpLabel,
                              model: modelVal,
                              motif: motifVal,
                              size: item.size === '-' ? '' : item.size,
                            })
                          }
                          className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold whitespace-nowrap shrink-0 transition"
                        >
                          Pilih
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
