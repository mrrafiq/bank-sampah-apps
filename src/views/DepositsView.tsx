import { Eye, Plus, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import {
  apiRequest,
  formatDateId,
  formatNumber,
  formatRupiah,
  todayInputDate,
} from '../lib/api.ts';
import type { Deposit, DepositDetail, Member, WasteCatalog } from '../types.ts';

interface DepositsViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface DepositDraftItem {
  key: string;
  waste_catalog_id: number;
  weight: string;
}

export function DepositsView({ token, createTrigger, onNotify }: DepositsViewProps) {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [catalogs, setCatalogs] = useState<WasteCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [memberId, setMemberId] = useState<number>(0);
  const [depositDate, setDepositDate] = useState(todayInputDate());
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DepositDraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<DepositDetail | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const [depRes, memRes, catRes] = await Promise.all([
        apiRequest<{ data: Deposit[] }>(`/api/v1/deposits?${qs.toString()}`, { token }),
        apiRequest<{ data: Member[] }>('/api/v1/members?trashed=active', { token }),
        apiRequest<{ data: WasteCatalog[] }>('/api/v1/waste-catalogs', { token }),
      ]);
      setDeposits(depRes.data);
      setMembers(memRes.data);
      setCatalogs(catRes.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data setoran.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, trashed, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (createTrigger > 0) {
      openCreateModal();
    }
  }, [createTrigger]);

  function openCreateModal() {
    setMemberId(members[0]?.id ?? 0);
    setDepositDate(todayInputDate());
    setNotes('');
    setItems([
      {
        key: String(Date.now()),
        waste_catalog_id: catalogs[0]?.id ?? 0,
        weight: '1',
      },
    ]);
    setFormOpen(true);
  }

  function addItemRow() {
    setItems((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        waste_catalog_id: catalogs[0]?.id ?? 0,
        weight: '1',
      },
    ]);
  }

  function updateItemRow(key: string, patch: Partial<DepositDraftItem>) {
    setItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function removeItemRow(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  }

  const catalogById = new Map(catalogs.map((c) => [c.id, c]));

  const computedTotal = items.reduce((sum, row) => {
    const cat = catalogById.get(row.waste_catalog_id);
    const weight = Number(row.weight) || 0;
    return sum + (cat ? cat.price_per_unit * weight : 0);
  }, 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/v1/deposits', {
        method: 'POST',
        token,
        body: {
          member_id: memberId,
          deposit_date: depositDate,
          notes: notes || null,
          items: items.map((row) => ({
            waste_catalog_id: row.waste_catalog_id,
            weight: Number(row.weight),
          })),
        },
      });
      onNotify('Setoran sampah berhasil dicatat. Saldo anggota & stok gudang bertambah otomatis.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mencatat setoran.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    try {
      const res = await apiRequest<{ data: DepositDetail }>(`/api/v1/deposits/${id}`, { token });
      setDetail(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat detail setoran.', 'error');
    }
  }

  async function handleCancel(id: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/api/v1/deposits/${id}`, {
        method: 'DELETE',
        token,
      });
      setConfirmCancelId(null);
      onNotify(res.message);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membatalkan setoran.', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode transaksi atau nama anggota..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTrashed('active')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              trashed === 'active'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Aktif
          </button>
          <button
            type="button"
            onClick={() => setTrashed('trashed')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              trashed === 'trashed'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dibatalkan
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="px-5 py-3 font-medium">Kode Transaksi</th>
                <th className="px-4 py-3 font-medium">Tanggal</th>
                <th className="px-4 py-3 font-medium">Anggota</th>
                <th className="px-4 py-3 font-medium text-right">Item</th>
                <th className="px-4 py-3 font-medium text-right">Total Setoran</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat transaksi setoran...
                  </td>
                </tr>
              ) : deposits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada transaksi setoran sampah.
                  </td>
                </tr>
              ) : (
                deposits.map((dep) => (
                  <tr key={dep.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {dep.transaction_code}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateId(dep.deposit_date)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{dep.member_name}</p>
                      <p className="font-mono text-xs text-slate-500">{dep.member_code}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {dep.items_count}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {formatRupiah(dep.total_amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {confirmCancelId === dep.id ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-xs text-slate-600">Batalkan & balik saldo/stok?</span>
                          <button
                            type="button"
                            onClick={() => handleCancel(dep.id)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-md"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="px-2 py-1 text-xs text-slate-600"
                          >
                            Tidak
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(dep.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Rincian
                          </button>
                          {trashed === 'active' && (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(dep.id)}
                              aria-label={`Batalkan ${dep.transaction_code}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Deposit Modal */}
      <Modal
        open={formOpen}
        title="Catat Transaksi Setor Sampah"
        subtitle="Saldo anggota dan stok gudang akan bertambah otomatis secara atomik."
        maxWidthClass="max-w-3xl"
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Anggota
              </label>
              <select
                required
                value={memberId}
                onChange={(e) => setMemberId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                <option value={0} disabled>
                  Pilih anggota
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member_code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tanggal Setor
              </label>
              <input
                type="date"
                required
                value={depositDate}
                onChange={(e) => setDepositDate(e.target.value)}
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">Daftar Item Sampah Disetor</p>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Baris
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {items.map((row) => {
                const cat = catalogById.get(row.waste_catalog_id);
                const weightNum = Number(row.weight) || 0;
                const subtotal = cat ? cat.price_per_unit * weightNum : 0;
                return (
                  <div
                    key={row.key}
                    className="p-3 grid grid-cols-12 gap-2.5 items-end bg-white first:rounded-t-lg last:rounded-b-lg"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <label className="block text-[11px] text-slate-500 mb-1">Item Sampah</label>
                      <select
                        required
                        value={row.waste_catalog_id}
                        onChange={(e) =>
                          updateItemRow(row.key, { waste_catalog_id: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-emerald-700 focus:outline-none"
                      >
                        <option value={0} disabled>
                          Pilih item
                        </option>
                        {catalogs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({formatRupiah(c.price_per_unit)}/{c.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Berat ({cat?.unit || 'unit'})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={row.weight}
                        onChange={(e) => updateItemRow(row.key, { weight: e.target.value })}
                        className="w-full font-mono rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-4 text-right">
                      <span className="block text-[11px] text-slate-500 mb-1">Subtotal</span>
                      <p className="py-1.5 font-mono tabular-nums text-sm font-semibold text-slate-900">
                        {formatRupiah(subtotal)}
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeItemRow(row.key)}
                        disabled={items.length <= 1}
                        aria-label="Hapus baris"
                        className="p-1.5 text-slate-400 hover:text-rose-700 disabled:opacity-30 rounded-md"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan kondisi sampah / lokasi pos..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Total Diterima Anggota</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-emerald-700">
                {formatRupiah(computedTotal)}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || computedTotal <= 0}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Setoran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Deposit Detail Modal */}
      <Modal
        open={Boolean(detail)}
        title={detail ? `Rincian Setoran · ${detail.transaction_code}` : 'Rincian Setoran'}
        subtitle={
          detail
            ? `${detail.member_name} (${detail.member_code}) · ${formatDateId(detail.deposit_date)}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        onClose={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 font-medium">Item Sampah</th>
                  <th className="py-2 font-medium text-right">Berat</th>
                  <th className="py-2 font-medium text-right">Harga Historis</th>
                  <th className="py-2 font-medium text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 text-slate-900">{it.catalog_name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(it.weight)} {it.unit}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatRupiah(it.price_per_unit)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatRupiah(it.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200">
                  <td colSpan={3} className="pt-3 text-right text-xs font-medium text-slate-600">
                    Total Diterima Anggota
                  </td>
                  <td className="pt-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatRupiah(detail.total_amount)}
                  </td>
                </tr>
              </tfoot>
            </table>
            {detail.notes && (
              <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                Catatan: {detail.notes}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
