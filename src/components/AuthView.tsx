import { Lock, Recycle, ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AuthStatus, AuthUser } from '../types.ts';

interface AuthViewProps {
  status: AuthStatus;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function AuthView({ status, onAuthenticated }: AuthViewProps) {
  const [name, setName] = useState('Pengurus Bank Sampah');
  const [email, setEmail] = useState(status.adminEmailHint || 'admin@banksampah.local');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = status.needsSetup;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetup && password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/v1/auth/setup' : '/api/v1/auth/login';
      const payload = isSetup ? { name, email, password } : { email, password };
      const res = await apiRequest<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left Operational Brand Overview */}
      <div className="hidden lg:flex lg:col-span-6 bg-slate-900 text-slate-100 p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
            <Recycle className="w-5 h-5" />
          </div>
          <span className="font-semibold text-base tracking-tight text-white">
            Bank Sampah Digital
          </span>
        </div>

        <div className="max-w-lg space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight text-white leading-tight">
            Pembukuan tabungan sampah, stok gudang, dan API mobile dalam satu server.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Kelola setoran anggota, pencairan saldo, stock opname gudang, hingga penjualan ke
            pengepul dengan pencatatan ledger atomik berbasis SQLite yang siap diakses aplikasi
            mobile.
          </p>

          <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-6 text-sm">
            <div>
              <p className="font-medium text-white">Ledger & Stok Atomik</p>
              <p className="text-xs text-slate-400 mt-1">
                Setiap setoran, penarikan, penjualan, dan pembatalan tercatat otomatis beserta jejak
                mutasinya.
              </p>
            </div>
            <div>
              <p className="font-medium text-white">REST API v1 Siap Mobile</p>
              <p className="text-xs text-slate-400 mt-1">
                Autentikasi Bearer Token terpisah untuk pengurus dan nasabah aplikasi mobile.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Arsitektur Monolitik · SQLite WAL · REST API v1
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2.5 lg:hidden mb-6">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 flex items-center justify-center text-white">
              <Recycle className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm text-slate-900">Bank Sampah Digital</span>
          </div>

          <div className="space-y-1.5 mb-6">
            <h2 className="text-xl font-semibold text-slate-900">
              {isSetup ? 'Buat Akun Administrator Pertama' : 'Masuk Panel Administrator'}
            </h2>
            <p className="text-sm text-slate-600">
              {isSetup
                ? 'Pengaturan satu kali untuk mengunci akses panel pengurus sebelum mulai mencatat transaksi.'
                : 'Masukkan email dan password administrator untuk mengelola operasional Bank Sampah.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSetup && (
              <div>
                <label htmlFor="setup-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Administrator
                </label>
                <input
                  id="setup-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  placeholder="Contoh: Pengurus Bank Sampah"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Administrator
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                placeholder="admin@banksampah.local"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={isSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                placeholder={isSetup ? 'Minimal 8 karakter' : 'Masukkan password'}
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Konfirmasi Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  placeholder="Ulangi password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {isSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {submitting
                ? 'Memproses...'
                : isSetup
                  ? 'Simpan & Masuk Panel'
                  : 'Masuk Panel'}
            </button>
          </form>

          <p className="mt-6 text-xs text-slate-500 leading-relaxed">
            {isSetup
              ? 'Password disimpan dalam bentuk hash terenkripsi di database SQLite. Setelah diklaim, halaman pendaftaran ini terkunci otomatis.'
              : 'Sesi aktif menggunakan Bearer Token di memori browser. Anda juga dapat mengatur ADMIN_PASSWORD pada environment server.'}
          </p>
        </div>
      </div>
    </div>
  );
}
