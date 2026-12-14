import { BookOpen, Pencil, RotateCcw, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import { apiRequest, formatDateTimeId, formatRupiah } from '../lib/api.ts';
import type { BalanceMutation, Member } from '../types.ts';

interface MembersViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function MembersView({ token, createTrigger, onNotify }: MembersViewProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [memberCode, setMemberCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [mobilePin, setMobilePin] = useState('');
  const [saving, setSaving] = useState(false);

  const [ledgerMember, setLedgerMember] = useState<Member | null>(null);
  const [mutations, setMutations] = useState<BalanceMutation[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const [confirmArchiveId, setConfirmArchiveId] = useState<number | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ data: Member[] }>(`/api/v1/members?${qs.toString()}`, {
        token,
      });
      setMembers(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data anggota.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, trashed, onNotify]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (createTrigger > 0) {
      openCreateModal();
    }
  }, [createTrigger]);

  function openCreateModal() {
    setEditing(null);
    setMemberCode(`AGT-${Math.floor(1000 + Math.random() * 9000)}`);
    setName('');
    setPhone('');
    setAddress('');
    setMobilePin('');
    setFormOpen(true);
  }

  function openEditModal(m: Member) {
    setEditing(m);
    setMemberCode(m.member_code);
    setName(m.name);
    setPhone(m.phone || '');
    setAddress(m.address || '');
    setMobilePin('');
    setFormOpen(true);
  }

  async function openLedger(m: Member) {
    setLedgerMember(m);
    setLedgerLoading(true);
    setMutations([]);
    try {
      const res = await apiRequest<{ member: Member; data: BalanceMutation[] }>(
        `/api/v1/members/${m.id}/mutations`,
        { token }
      );
      setLedgerMember(res.member);
      setMutations(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat mutasi rekening.', 'error');
    } finally {
      setLedgerLoading(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        member_code: memberCode,
        name,
        phone: phone || null,
        address: address || null,
        mobile_pin: mobilePin.trim() || undefined,
      };
      if (editing) {
        await apiRequest(`/api/v1/members/${editing.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('Data anggota berhasil diperbarui.');
      } else {
        await apiRequest('/api/v1/members', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('Anggota baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadMembers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan data anggota.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: number) {
    try {
      await apiRequest(`/api/v1/members/${id}`, { method: 'DELETE', token });
      setConfirmArchiveId(null);
      onNotify('Anggota dipindahkan ke arsip.');
      await loadMembers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengarsipkan anggota.', 'error');
    }
  }

  async function handleRestore(id: number) {
    try {
      await apiRequest(`/api/v1/members/${id}/restore`, { method: 'POST', token });
      onNotify('Anggota berhasil dipulihkan.');
      await loadMembers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memulihkan anggota.', 'error');
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama, atau nomor HP..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTrashed('active')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              trashed === 'active'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Anggota Aktif
          </button>
          <button
            type="button"
            onClick={() => setTrashed('trashed')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              trashed === 'trashed'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Arsip Terhapus
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="px-5 py-3 font-medium">Kode Anggota</th>
                <th className="px-4 py-3 font-medium">Nama & Alamat</th>
                <th className="px-4 py-3 font-medium">Telepon / WA</th>
                <th className="px-4 py-3 font-medium">Akses Mobile</th>
                <th className="px-4 py-3 font-medium text-right">Saldo Tabungan</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat data anggota...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada data anggota yang sesuai.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {m.member_code}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{m.name}</p>
                      {m.address && (
                        <p className="text-xs text-slate-500 truncate max-w-xs">{m.address}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {m.phone || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      {m.mobile_enabled ? (
                        <span className="font-medium text-emerald-700">PIN Aktif</span>
                      ) : (
                        <span className="text-slate-400">Belum diatur</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiah(m.balance)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {trashed === 'active' ? (
                        confirmArchiveId === m.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-600">Arsipkan?</span>
                            <button
                              type="button"
                              onClick={() => handleArchive(m.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(null)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openLedger(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Buku Tabungan
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              aria-label={`Ubah ${m.name}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(m.id)}
                              aria-label={`Arsipkan ${m.name}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Pulihkan
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Member Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Ubah Data Anggota (${editing.member_code})` : 'Tambah Anggota Baru'}
        subtitle="Atur PIN Mobile opsional agar nasabah dapat masuk melalui REST API aplikasi mobile."
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kode Anggota
              </label>
              <input
                type="text"
                required
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nomor HP / WhatsApp
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Nama Lengkap</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap anggota"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alamat Lengkap
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat rumah / RT / RW"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              PIN Akses Aplikasi Mobile {editing ? '(Kosongkan jika tidak diubah)' : '(Opsional)'}
            </label>
            <input
              type="password"
              minLength={4}
              value={mobilePin}
              onChange={(e) => setMobilePin(e.target.value)}
              placeholder="Minimal 4 karakter (contoh: 123456)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Buku Tabungan (Balance Mutations) Modal */}
      <Modal
        open={Boolean(ledgerMember)}
        title={
          ledgerMember ? `Buku Tabungan · ${ledgerMember.name}` : 'Riwayat Mutasi Rekening'
        }
        subtitle={
          ledgerMember
            ? `${ledgerMember.member_code} · Saldo aktif: ${formatRupiah(ledgerMember.balance)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        onClose={() => setLedgerMember(null)}
      >
        {ledgerLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Memuat riwayat mutasi...</p>
        ) : mutations.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Belum ada mutasi saldo untuk anggota ini.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Referensi & Keterangan</th>
                  <th className="py-2.5 pr-4 font-medium">Jenis</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Nominal</th>
                  <th className="py-2.5 font-medium text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mutations.map((mut) => (
                  <tr key={mut.id}>
                    <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap font-mono">
                      {formatDateTimeId(mut.created_at)}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-mono text-xs font-medium text-slate-900">
                        {mut.reference_code}
                      </p>
                      <p className="text-xs text-slate-600">{mut.description}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium whitespace-nowrap">
                      {mut.type === 'credit' ? (
                        <span className="text-emerald-700">Masuk (Kredit)</span>
                      ) : (
                        <span className="text-rose-700">Keluar (Debit)</span>
                      )}
                    </td>
                    <td
                      className={`py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap ${
                        mut.type === 'credit' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mut.type === 'credit' ? '+' : '-'}
                      {formatRupiah(mut.amount)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiah(mut.balance_after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
