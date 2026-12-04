import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, X } from 'lucide-react';

interface ChangePinModalProps {
  open: boolean;
  storeCode: string;
  storeName: string;
  defaultStaffName: string;
  onSubmit: (staffName: string, oldPin: string, newPin: string, retypePin: string) => Promise<boolean>;
  onClose: () => void;
}

export function ChangePinModal({
  open,
  storeCode,
  storeName,
  defaultStaffName,
  onSubmit,
  onClose,
}: ChangePinModalProps) {
  const [staffName, setStaffName] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [retypePin, setRetypePin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setStaffName(defaultStaffName);
      setOldPin('');
      setNewPin('');
      setRetypePin('');
    }
  }, [open, defaultStaffName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const ok = await onSubmit(staffName.trim(), oldPin.trim(), newPin.trim(), retypePin.trim());
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Perubahan PIN Toko"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-md w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Perubahan PIN Toko</h3>
              <p className="text-xs text-slate-500">
                {storeCode} - {storeName}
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

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Staff Toko Pengubah
            </label>
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Masukkan nama Anda..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              PIN Lama (Verifikasi)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={10}
              required
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
              placeholder="Masukkan PIN saat ini"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">PIN Baru</label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4,10}"
              maxLength={10}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Minimal 4 digit angka"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Retype PIN Baru
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4,10}"
              maxLength={10}
              required
              value={retypePin}
              onChange={(e) => setRetypePin(e.target.value)}
              placeholder="Ketik ulang PIN baru"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-600"
            />
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              PIN baru dienkripsi (SHA-256) di browser dan disinkronkan ke{' '}
              <strong>Database PIN</strong> Google Sheets yang hanya dapat diakses oleh{' '}
              <strong>Admin</strong>.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-stone-100 hover:bg-stone-200 transition whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 transition flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Simpan PIN Baru</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
