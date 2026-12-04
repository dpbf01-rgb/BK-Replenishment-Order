import { useEffect, useState } from 'react';
import { Check, ClipboardPaste, X } from 'lucide-react';
import type { OrderRowDraft, ProductGroup } from '../types';

interface PasteExcelModalProps {
  open: boolean;
  groups: ProductGroup[];
  onApply: (rows: Omit<OrderRowDraft, 'uid'>[], replaceMode: boolean) => void;
  onClose: () => void;
  onError: (msg: string) => void;
}

export function PasteExcelModal({
  open,
  groups,
  onApply,
  onClose,
  onError,
}: PasteExcelModalProps) {
  const [rawText, setRawText] = useState('');
  const [replaceMode, setReplaceMode] = useState(false);

  useEffect(() => {
    if (open) {
      setRawText('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleProcess = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      onError('Tempel data Excel terlebih dahulu.');
      return;
    }

    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const parsedRows: Omit<OrderRowDraft, 'uid'>[] = [];

    lines.forEach((line) => {
      const cols = line.split('\t').map((c) => c.trim());
      if (cols.length >= 11) {
        parsedRows.push({
          kornerCode: cols[0].toUpperCase(),
          groupName: cols[1],
          model: cols[2].toUpperCase(),
          motif: cols[3],
          size: cols[4].toUpperCase(),
          stockAwal: String(parseFloat(cols[5]) || 0),
          qtyPenerimaan: String(parseFloat(cols[6]) || 0),
          qtyPenjualan: String(parseFloat(cols[7]) || 0),
          qtyReturn: String(parseFloat(cols[8]) || 0),
          qtyPermintaan: String(parseFloat(cols[9]) || 0),
          note: cols[10],
        });
      } else if (cols.length === 10) {
        const col9Num = parseFloat(cols[9]);
        const isNumericCol9 = cols[9] !== '' && !Number.isNaN(col9Num) && /^-?\d+(\.\d+)?$/.test(cols[9]);
        parsedRows.push({
          kornerCode: cols[0].toUpperCase(),
          groupName: cols[1],
          model: cols[2].toUpperCase(),
          motif: cols[3],
          size: cols[4].toUpperCase(),
          stockAwal: String(parseFloat(cols[5]) || 0),
          qtyPenerimaan: String(parseFloat(cols[6]) || 0),
          qtyPenjualan: String(parseFloat(cols[7]) || 0),
          qtyReturn: String(parseFloat(cols[8]) || 0),
          qtyPermintaan: isNumericCol9 ? String(col9Num) : '0',
          note: isNumericCol9 ? '' : cols[9],
        });
      } else if (cols.length === 9) {
        parsedRows.push({
          kornerCode: cols[0].toUpperCase(),
          groupName: cols[1],
          model: '',
          motif: cols[2],
          size: cols[3].toUpperCase(),
          stockAwal: String(parseFloat(cols[4]) || 0),
          qtyPenerimaan: String(parseFloat(cols[5]) || 0),
          qtyPenjualan: String(parseFloat(cols[6]) || 0),
          qtyReturn: String(parseFloat(cols[7]) || 0),
          qtyPermintaan: '0',
          note: cols[8],
        });
      } else if (cols.length >= 6) {
        parsedRows.push({
          kornerCode: cols[0].toUpperCase(),
          groupName: cols[1],
          model: '',
          motif: '',
          size: '',
          stockAwal: String(parseFloat(cols[2]) || 0),
          qtyPenerimaan: String(parseFloat(cols[3]) || 0),
          qtyPenjualan: String(parseFloat(cols[4]) || 0),
          qtyReturn: String(parseFloat(cols[5]) || 0),
          qtyPermintaan: '0',
          note: cols[6] || '',
        });
      } else if (cols.length === 5) {
        const code = cols[0].toUpperCase();
        const matched = groups.find((g) => g.code.toUpperCase() === code);
        parsedRows.push({
          kornerCode: code,
          groupName: matched ? matched.name : '',
          model: '',
          motif: '',
          size: '',
          stockAwal: String(parseFloat(cols[1]) || 0),
          qtyPenerimaan: String(parseFloat(cols[2]) || 0),
          qtyPenjualan: String(parseFloat(cols[3]) || 0),
          qtyReturn: String(parseFloat(cols[4]) || 0),
          qtyPermintaan: '0',
          note: '',
        });
      }
    });

    if (parsedRows.length === 0) {
      onError('Format kolom tidak dikenali. Pastikan menggunakan pemisah Tab dari Excel.');
      return;
    }

    onApply(parsedRows, replaceMode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Copy-Paste Data dari Excel"
    >
      <div className="bg-white rounded-2xl shadow-xl border border-stone-200 max-w-3xl w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <ClipboardPaste className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Copy-Paste Data dari Excel</h3>
              <p className="text-xs text-slate-500">
                Salin sel dari Excel lalu tempel (Ctrl+V) pada kotak di bawah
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

        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 mb-3 text-xs text-slate-700 space-y-1">
          <p className="font-semibold text-slate-900">Format Urutan Kolom Excel yang Didukung:</p>
          <p>
            · <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-stone-200">Kode Korner | Group Brg | Model | Motif | Size | Stock Fisik | Brg Akan Diterima | QTY Penjualan | QTY Return | Qty Permintaan | Note</code> (11 kolom)
          </p>
          <p>
            · <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-stone-200">Kode Korner | Group Brg | Model | Motif | Size | Stock Fisik | Brg Akan Diterima | QTY Penjualan | QTY Return | Note</code> (10 kolom)
          </p>
          <p>
            · <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-stone-200">Kode Korner | Group Brg | Stock Fisik | Brg Akan Diterima | QTY Penjualan | QTY Return</code> (6 kolom standar)
          </p>
          <p>
            · <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-stone-200">Kode Korner | Stock Fisik | Brg Akan Diterima | QTY Penjualan | QTY Return</code> (5 kolom - Group otomatis)
          </p>
        </div>

        <textarea
          rows={7}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            'Tempel (Ctrl+V) baris data dari Excel di sini...\nContoh (10 kolom):\n5\tKemeja Reguler Fit Print\tKEMEJA\tPARANG\t16\t50\t20\t45\t2\tCepat habis saat weekend'
          }
          className="w-full rounded-xl border border-stone-300 p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-600 focus:border-orange-600"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceMode}
              onChange={(e) => setReplaceMode(e.target.checked)}
              className="rounded border-stone-300 text-orange-600 focus:ring-orange-600"
            />
            <span>Ganti semua baris yang ada di form (kosongkan dulu sebelum menempel)</span>
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-stone-100 hover:bg-stone-200 transition whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleProcess}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 transition flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Check className="w-4 h-4" />
              <span>Proses &amp; Masukkan ke Tabel</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
