import { Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import { apiRequest, formatDateId, formatRupiah, todayInputDate } from '../lib/api.ts';
import type { Member, Withdrawal } from '../types.ts';

interface WithdrawalsViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function WithdrawalsView({ token, createTrigger, onNotify }: WithdrawalsViewProps) {
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [memberId, setMemberId] = useState<number>(0);
  const [withdrawalDate, setWithdrawalDate] = useState(todayInputDate());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const [wRes, mRes] = await Promise.all([
        apiRequest<{ data: Withdrawal[] }>(`/api/v1/withdrawals?${qs.toString()}`, { token }),
        apiRequest<{ data: Member[] }>('/api/v1/members?trashed=active', { token }),
      ]);
      setWithdrawals(wRes.data);
      setMembers(mRes.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data penarikan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, trashed, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (createTrigger > 0) {
      setMemberId(members[0]?.id ?? 0);
      setWithdrawalDate(todayInputDate());
      setAmount('');
      setPaymentMethod('cash');
      setNotes('');
      setFormOpen(true);
    }
  }, [createTrigger, members]);

  const selectedMember = members.find((m) => m.id === memberId) ?? null;
  const availableBalance = selectedMember ? Number(selectedMember.balance) : 0;
  const amountNum = Number(amount) || 0;
  const exceedsBalance = selectedMember !== null && amountNum > availableBalance;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (exceedsBalance) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/withdrawals', {
        method: 'POST',
        token,
        body: {
          member_id: memberId,
          withdrawal_date: withdrawalDate,
          amount: amountNum,
          payment_method: paymentMethod,
          notes: notes || null,
        },
      });
      onNotify('Penarikan saldo berhasil diproses dan saldo anggota telah didebit.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses penarikan saldo.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(id: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/api/v1/withdrawals/${id}`, {
        method: 'DELETE',
        token,
      });
      setConfirmCancelId(null);
      onNotify(res.message);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membatalkan penarikan.', 'error');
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
            placeholder="Cari kode penarikan atau nama anggota..."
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
                <th className="px-5 py-3 font-medium">Kode Penarikan</th>
                <th className="px-4 py-3 font-medium">Tanggal</th>
                <th className="px-4 py-3 font-medium">Anggota</th>
                <th className="px-4 py-3 font-medium">Metode Pencairan</th>
                <th className="px-4 py-3 font-medium">Catatan</th>
                <th className="px-4 py-3 font-medium text-right">Nominal</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat data penarikan saldo...
                  </td>
                </tr>
              ) : withdrawals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada transaksi penarikan saldo.
                  </td>
                </tr>
              ) : (
                withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {w.withdrawal_code}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateId(w.withdrawal_date)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{w.member_name}</p>
                      <p className="font-mono text-xs text-slate-500">{w.member_code}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {w.payment_method === 'cash' ? 'Tunai (Cash)' : 'Transfer Bank / E-Wallet'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 max-w-xs truncate">
                      {w.notes || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                      {formatRupiah(w.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {trashed === 'active' ? (
                        confirmCancelId === w.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-600">Kembalikan saldo?</span>
                            <button
                              type="button"
                              onClick={() => handleCancel(w.id)}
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
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(w.id)}
                            aria-label={`Batalkan ${w.withdrawal_code}`}
                            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">Dibatalkan</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Withdrawal Modal */}
      <Modal
        open={formOpen}
        title="Formulir Penarikan Saldo"
        subtitle="Nominal penarikan minimal Rp 1.000 dan tidak boleh melebihi saldo aktif anggota."
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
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
                Tanggal Penarikan
              </label>
              <input
                type="date"
                required
                value={withdrawalDate}
                onChange={(e) => setWithdrawalDate(e.target.value)}
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Saldo Tersedia Saat Ini</span>
            <span className="font-mono tabular-nums text-base font-semibold text-emerald-700">
              {selectedMember ? formatRupiah(availableBalance) : 'Pilih anggota'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nominal Penarikan (Rp)
              </label>
              <input
                type="number"
                min={1000}
                max={availableBalance}
                step={500}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Minimal 1000"
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
              {exceedsBalance && (
                <p className="mt-1 text-xs text-rose-700">
                  Nominal penarikan melebihi saldo tersedia anggota.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Metode Pencairan
              </label>
              <select
                required
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'transfer')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                <option value="cash">Tunai (Cash)</option>
                <option value="transfer">Transfer Bank / E-Wallet</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan (Opsional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Nomor rekening / nomor e-wallet atau penerima tunai"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || exceedsBalance || amountNum < 1000}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Memproses...' : 'Cairkan Saldo'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
