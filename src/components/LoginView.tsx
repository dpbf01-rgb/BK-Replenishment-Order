import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Boxes, KeyRound, Lock, Shield, ShieldCheck, Store } from 'lucide-react';
import type { StoreInfo } from '../types';

interface LoginViewProps {
  stores: StoreInfo[];
  onStoreLogin: (storeCode: string, pin: string) => Promise<boolean>;
  onAdminLogin: (pin: string) => Promise<boolean>;
}

export function LoginView({ stores, onStoreLogin, onAdminLogin }: LoginViewProps) {
  const [activeTab, setActiveTab] = useState<'store' | 'admin'>('store');
  const [selectedStoreCode, setSelectedStoreCode] = useState(stores[0]?.code || '');
  const [storePin, setStorePin] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (stores.length > 0 && !stores.some((s) => s.code === selectedStoreCode)) {
      setSelectedStoreCode(stores[0].code);
    }
  }, [stores, selectedStoreCode]);

  const handleStoreSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const ok = await onStoreLogin(selectedStoreCode, storePin);
      if (ok) setStorePin('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const ok = await onAdminLogin(adminPin);
      if (ok) setAdminPin('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-900 via-stone-900 to-orange-950">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden">
        <div className="bg-orange-700 px-6 py-7 text-white text-center">
          <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-white/25">
            <Boxes className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-balance">
            BK Replenishment Order
          </h1>
          <p className="text-orange-100 text-xs mt-1">
            Sistem Permintaan Barang Toko &amp; Sinkronisasi Excel Bulanan
          </p>
        </div>

        <div className="grid grid-cols-2 bg-stone-100 p-1 m-6 mb-0 rounded-xl border border-stone-200">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`py-2 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'store'
                ? 'bg-white text-orange-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Login Staff Toko</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`py-2 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'admin'
                ? 'bg-white text-orange-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Login Admin</span>
          </button>
        </div>

        {activeTab === 'store' ? (
          <form onSubmit={handleStoreSubmit} className="p-6 space-y-4">
            <div>
              <label
                htmlFor="login-store-select"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Pilih Identitas Toko ({stores.length} Gerai)
              </label>
              <select
                id="login-store-select"
                required
                value={selectedStoreCode}
                onChange={(e) => setSelectedStoreCode(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-600"
              >
                {stores.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} - {s.name} ({s.region})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="login-store-pin"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                PIN Keamanan Toko
              </label>
              <div className="relative">
                <input
                  id="login-store-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  autoComplete="off"
                  value={storePin}
                  onChange={(e) => setStorePin(e.target.value)}
                  placeholder="Masukkan PIN Toko"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 pr-10 text-sm tracking-widest font-semibold focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              <span>Masuk ke Menu Staff Toko</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-slate-700 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-900">Keamanan PIN Terenkripsi (SHA-256):</span>{' '}
                PIN tidak disimpan dalam teks terbuka di kode halaman. Hubungi Admin toko/pusat jika membutuhkan informasi PIN akses.
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAdminSubmit} className="p-6 space-y-4">
            <div>
              <label
                htmlFor="login-admin-pin"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                PIN Administrator
              </label>
              <div className="relative">
                <input
                  id="login-admin-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  autoComplete="off"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Masukkan PIN Admin"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 pr-10 text-sm tracking-widest font-semibold focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              <span>Masuk Dashboard Admin</span>
              <Shield className="w-4 h-4" />
            </button>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Akses Terbatas:</span> PIN Administrator diverifikasi secara kriptografi (SHA-256) dan terhubung dengan file Excel{' '}
                <code className="font-mono bg-white px-1 rounded">Database_User_PIN_BK.xlsx</code>.
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
