import { Check, Copy, Play } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { apiRequest } from '../lib/api.ts';

interface EndpointSpec {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  scope: 'Publik' | 'Mobile Nasabah' | 'Admin';
  summary: string;
}

const ENDPOINTS: EndpointSpec[] = [
  {
    method: 'GET',
    path: '/api/v1/health',
    scope: 'Publik',
    summary: 'Cek status server & database SQLite.',
  },
  {
    method: 'GET',
    path: '/api/v1/mobile/catalogs',
    scope: 'Publik',
    summary: 'Daftar harga beli sampah terkini untuk layar katalog aplikasi mobile.',
  },
  {
    method: 'POST',
    path: '/api/v1/auth/mobile/login',
    scope: 'Publik',
    summary: 'Login nasabah mobile memakai { member_code, pin } → mengembalikan Bearer JWT.',
  },
  {
    method: 'GET',
    path: '/api/v1/mobile/profile',
    scope: 'Mobile Nasabah',
    summary: 'Profil nasabah, saldo tabungan live, dan ringkasan total setoran/penarikan.',
  },
  {
    method: 'GET',
    path: '/api/v1/mobile/mutations',
    scope: 'Mobile Nasabah',
    summary: 'Buku Tabungan (riwayat kredit/debit saldo milik nasabah yang sedang login).',
  },
  {
    method: 'GET',
    path: '/api/v1/mobile/deposits',
    scope: 'Mobile Nasabah',
    summary: 'Riwayat setoran sampah nasabah lengkap beserta rincian item & berat.',
  },
  {
    method: 'GET',
    path: '/api/v1/mobile/withdrawals',
    scope: 'Mobile Nasabah',
    summary: 'Riwayat pencairan saldo nasabah (tunai / transfer).',
  },
  {
    method: 'POST',
    path: '/api/v1/auth/login',
    scope: 'Publik',
    summary: 'Login pengurus/petugas mobile atau web → mengembalikan Admin Bearer JWT.',
  },
  {
    method: 'GET',
    path: '/api/v1/members · /waste-catalogs · /deposits · /withdrawals · /sales',
    scope: 'Admin',
    summary: 'Operasi penuh CRUD, Setor Sampah, Penarikan, Opname Stok, dan Penjualan Pengepul.',
  },
];

export function MobileApiView() {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Interactive Mobile API Tester state
  const [memberCode, setMemberCode] = useState('AGT-1001');
  const [memberPin, setMemberPin] = useState('');
  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [memberLabel, setMemberLabel] = useState<string | null>(null);
  const [responsePreview, setResponsePreview] = useState<string>('');
  const [lastEndpoint, setLastEndpoint] = useState<string>('');
  const [testing, setTesting] = useState(false);
  const [testerError, setTesterError] = useState<string | null>(null);

  function copyBaseUrl() {
    navigator.clipboard?.writeText(`${baseUrl}/api/v1`);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function runGetTest(path: string, useMemberToken: boolean) {
    setTesting(true);
    setTesterError(null);
    setLastEndpoint(`GET ${path}`);
    try {
      const data = await apiRequest(path, {
        token: useMemberToken ? memberToken : undefined,
      });
      setResponsePreview(JSON.stringify(data, null, 2));
    } catch (err) {
      setTesterError(err instanceof Error ? err.message : 'Request gagal.');
      setResponsePreview('');
    } finally {
      setTesting(false);
    }
  }

  async function handleMobileLogin(e: FormEvent) {
    e.preventDefault();
    setTesting(true);
    setTesterError(null);
    setLastEndpoint('POST /api/v1/auth/mobile/login');
    try {
      const res = await apiRequest<{
        token: string;
        member: { name: string; member_code: string };
      }>('/api/v1/auth/mobile/login', {
        method: 'POST',
        body: { member_code: memberCode, pin: memberPin },
      });
      setMemberToken(res.token);
      setMemberLabel(`${res.member.name} (${res.member.member_code})`);
      setResponsePreview(JSON.stringify(res, null, 2));
    } catch (err) {
      setTesterError(err instanceof Error ? err.message : 'Login mobile gagal.');
      setResponsePreview('');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Base URL & Auth Info */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Konfigurasi Koneksi Aplikasi Mobile (Flutter / React Native / Android / iOS)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Semua endpoint menggunakan format JSON dengan autentikasi header{' '}
              <code className="font-mono text-slate-900">Authorization: Bearer &lt;token&gt;</code>.
              Untuk mengaktifkan login nasabah di aplikasi mobile, atur PIN anggota lewat menu{' '}
              <span className="font-medium text-slate-900">Anggota</span>.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <code className="font-mono text-xs text-slate-900">{baseUrl}/api/v1</code>
            <button
              type="button"
              onClick={copyBaseUrl}
              className="p-1 text-slate-500 hover:text-slate-900 rounded"
              aria-label="Salin Base URL"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border-t border-slate-200 pt-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-4 font-medium">Method</th>
                <th className="py-2 pr-4 font-medium">Endpoint</th>
                <th className="py-2 pr-4 font-medium">Akses</th>
                <th className="py-2 font-medium">Fungsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`}>
                  <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-emerald-700 whitespace-nowrap">
                    {ep.method}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-900">{ep.path}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                    {ep.scope}
                  </td>
                  <td className="py-2.5 text-xs text-slate-600">{ep.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Interactive API Tester */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Uji Langsung Endpoint Mobile</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tes respons JSON nyata dari backend SQLite tanpa keluar dari panel.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">1. Endpoint Publik (Tanpa Login)</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={testing}
                onClick={() => runGetTest('/api/v1/health', false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg"
              >
                <Play className="w-3 h-3" /> GET /health
              </button>
              <button
                type="button"
                disabled={testing}
                onClick={() => runGetTest('/api/v1/mobile/catalogs', false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg"
              >
                <Play className="w-3 h-3" /> GET /mobile/catalogs
              </button>
            </div>
          </div>

          <form onSubmit={handleMobileLogin} className="space-y-3 pt-4 border-t border-slate-200">
            <p className="text-xs font-medium text-slate-700">
              2. Login Nasabah Mobile (POST /auth/mobile/login)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                placeholder="Kode (AGT-1001)"
                className="font-mono rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
              <input
                type="password"
                required
                value={memberPin}
                onChange={(e) => setMemberPin(e.target.value)}
                placeholder="PIN Mobile anggota"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={testing}
              className="w-full py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              Dapatkan Bearer Token Nasabah
            </button>
            {memberLabel && (
              <p className="text-xs text-emerald-700 font-medium">
                Token aktif untuk: {memberLabel}
              </p>
            )}
          </form>

          <div className="space-y-2 pt-4 border-t border-slate-200">
            <p className="text-xs font-medium text-slate-700">
              3. Endpoint Terproteksi Nasabah (Memakai Token)
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={testing || !memberToken}
                onClick={() => runGetTest('/api/v1/mobile/profile', true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg disabled:opacity-40"
              >
                <Play className="w-3 h-3" /> /profile
              </button>
              <button
                type="button"
                disabled={testing || !memberToken}
                onClick={() => runGetTest('/api/v1/mobile/mutations', true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg disabled:opacity-40"
              >
                <Play className="w-3 h-3" /> /mutations
              </button>
              <button
                type="button"
                disabled={testing || !memberToken}
                onClick={() => runGetTest('/api/v1/mobile/deposits', true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg disabled:opacity-40"
              >
                <Play className="w-3 h-3" /> /deposits
              </button>
              <button
                type="button"
                disabled={testing || !memberToken}
                onClick={() => runGetTest('/api/v1/mobile/withdrawals', true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg disabled:opacity-40"
              >
                <Play className="w-3 h-3" /> /withdrawals
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-slate-900 text-slate-100 rounded-xl p-6 flex flex-col min-h-[340px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <span className="font-mono text-xs text-slate-300">
              {lastEndpoint || 'Respons JSON akan tampil di sini'}
            </span>
            {testing && <span className="text-xs text-emerald-400">Memuat...</span>}
          </div>
          {testerError ? (
            <div className="mt-4 rounded-lg bg-rose-950/60 border border-rose-800 p-4 text-xs text-rose-200 font-mono">
              {testerError}
            </div>
          ) : (
            <pre className="mt-4 flex-1 overflow-auto font-mono text-xs leading-relaxed text-slate-200 max-h-[420px]">
              {responsePreview ||
                '// Klik salah satu tombol uji di sebelah kiri untuk melihat respons JSON langsung dari SQLite.'}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
