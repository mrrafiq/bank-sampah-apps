import { Eye, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import {
  apiRequest,
  formatDateId,
  formatNumber,
  formatRupiah,
  todayInputDate,
} from '../lib/api.ts';
import type { Collector, Sale, SaleDetail, WasteCatalog } from '../types.ts';

// ---------------------------------------------------------------------------
// COLLECTORS VIEW (DATA PENGEPUL)
// ---------------------------------------------------------------------------
interface CollectorsViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function CollectorsView({ token, createTrigger, onNotify }: CollectorsViewProps) {
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Collector | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ data: Collector[] }>(`/api/v1/collectors?${qs.toString()}`, {
        token,
      });
      setCollectors(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data pengepul.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, trashed, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (createTrigger > 0) {
      setEditing(null);
      setName('');
      setPhone('');
      setSpecialty('');
      setAddress('');
      setFormOpen(true);
    }
  }, [createTrigger]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        phone: phone || null,
        specialty: specialty || null,
        address: address || null,
      };
      if (editing) {
        await apiRequest(`/api/v1/collectors/${editing.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('Data pengepul berhasil diperbarui.');
      } else {
        await apiRequest('/api/v1/collectors', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('Pengepul baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan data pengepul.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: number) {
    try {
      await apiRequest(`/api/v1/collectors/${id}`, { method: 'DELETE', token });
      setConfirmId(null);
      onNotify('Data pengepul dipindahkan ke arsip.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengarsipkan pengepul.', 'error');
    }
  }

  async function handleRestore(id: number) {
    try {
      await apiRequest(`/api/v1/collectors/${id}/restore`, { method: 'POST', token });
      onNotify('Data pengepul berhasil dipulihkan.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memulihkan pengepul.', 'error');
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
            placeholder="Cari nama, telepon, atau spesialisasi..."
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
            Arsip
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="px-5 py-3 font-medium">Nama Pengepul / Pelapak</th>
                <th className="px-4 py-3 font-medium">Telepon</th>
                <th className="px-4 py-3 font-medium">Spesialisasi</th>
                <th className="px-4 py-3 font-medium text-right">Total Transaksi</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat data pengepul...
                  </td>
                </tr>
              ) : collectors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada data pengepul.
                  </td>
                </tr>
              ) : (
                collectors.map((col) => (
                  <tr key={col.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{col.name}</p>
                      {col.address && (
                        <p className="text-xs text-slate-500 truncate max-w-xs">{col.address}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {col.phone || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{col.specialty || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <p className="font-medium text-slate-900">
                        {formatRupiah(col.total_sales_amount)}
                      </p>
                      <p className="text-xs text-slate-500 font-sans">
                        {col.sales_count} penjualan
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {trashed === 'active' ? (
                        confirmId === col.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-600">Arsipkan?</span>
                            <button
                              type="button"
                              onClick={() => handleArchive(col.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-md"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="px-2 py-1 text-xs text-slate-600"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(col);
                                setName(col.name);
                                setPhone(col.phone || '');
                                setSpecialty(col.specialty || '');
                                setAddress(col.address || '');
                                setFormOpen(true);
                              }}
                              aria-label={`Ubah ${col.name}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(col.id)}
                              aria-label={`Arsipkan ${col.name}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(col.id)}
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

      <Modal
        open={formOpen}
        title={editing ? 'Ubah Data Pengepul' : 'Tambah Data Pengepul'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Pengepul / Perusahaan
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="CV. Maju Jaya / Pak Budi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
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
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Spesialisasi Barang
            </label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Contoh: Plastik PET, Kardus, Logam"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alamat Gudang / Lokasi
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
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
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SALES VIEW (PENJUALAN KE PENGEPUL + QUICK CREATE COLLECTOR)
// ---------------------------------------------------------------------------
interface SalesViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface SaleDraftItem {
  key: string;
  waste_catalog_id: number;
  sell_price_per_unit: string;
  weight: string;
}

export function SalesView({ token, createTrigger, onNotify }: SalesViewProps) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [inStockCatalogs, setInStockCatalogs] = useState<WasteCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [collectorId, setCollectorId] = useState<number>(0);
  const [saleDate, setSaleDate] = useState(todayInputDate());
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<SaleDraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  // Quick-create collector inline panel
  const [quickCollectorOpen, setQuickCollectorOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcSpecialty, setQcSpecialty] = useState('');
  const [qcSaving, setQcSaving] = useState(false);

  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const [salesRes, colRes, catRes] = await Promise.all([
        apiRequest<{ data: Sale[] }>(`/api/v1/sales?${qs.toString()}`, { token }),
        apiRequest<{ data: Collector[] }>('/api/v1/collectors?trashed=active', { token }),
        apiRequest<{ data: WasteCatalog[] }>('/api/v1/waste-catalogs?in_stock=1', { token }),
      ]);
      setSales(salesRes.data);
      setCollectors(colRes.data);
      setInStockCatalogs(catRes.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data penjualan.', 'error');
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
    setCollectorId(collectors[0]?.id ?? 0);
    setSaleDate(todayInputDate());
    setNotes('');
    setQuickCollectorOpen(false);
    const first = inStockCatalogs[0];
    setItems([
      {
        key: String(Date.now()),
        waste_catalog_id: first?.id ?? 0,
        sell_price_per_unit: first ? String(first.sell_price_per_unit || first.price_per_unit) : '',
        weight: '1',
      },
    ]);
    setFormOpen(true);
  }

  const catalogById = new Map(inStockCatalogs.map((c) => [c.id, c]));

  function addItemRow() {
    const first = inStockCatalogs[0];
    setItems((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        waste_catalog_id: first?.id ?? 0,
        sell_price_per_unit: first ? String(first.sell_price_per_unit || first.price_per_unit) : '',
        weight: '1',
      },
    ]);
  }

  function handleSelectCatalog(key: string, nextCatId: number) {
    const cat = catalogById.get(nextCatId);
    setItems((prev) =>
      prev.map((row) =>
        row.key === key
          ? {
              ...row,
              waste_catalog_id: nextCatId,
              sell_price_per_unit: cat ? String(cat.sell_price_per_unit || cat.price_per_unit) : '',
            }
          : row
      )
    );
  }

  function updateItemRow(key: string, patch: Partial<SaleDraftItem>) {
    setItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function removeItemRow(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  }

  async function handleQuickCreateCollector() {
    if (qcName.trim().length < 2) return;
    setQcSaving(true);
    try {
      const res = await apiRequest<{ data: Collector }>('/api/v1/collectors', {
        method: 'POST',
        token,
        body: { name: qcName, phone: qcPhone || null, specialty: qcSpecialty || null },
      });
      setCollectors((prev) => [...prev, res.data]);
      setCollectorId(res.data.id);
      setQcName('');
      setQcPhone('');
      setQcSpecialty('');
      setQuickCollectorOpen(false);
      onNotify(`Pengepul "${res.data.name}" ditambahkan dan langsung dipilih.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah pengepul.', 'error');
    } finally {
      setQcSaving(false);
    }
  }

  let totalRevenue = 0;
  let totalProfit = 0;
  let hasStockOverflow = false;

  for (const row of items) {
    const cat = catalogById.get(row.waste_catalog_id);
    const weight = Number(row.weight) || 0;
    const sellPrice = Number(row.sell_price_per_unit) || 0;
    const buyPrice = cat ? Number(cat.price_per_unit) : 0;
    if (cat && weight > cat.stock) hasStockOverflow = true;
    totalRevenue += weight * sellPrice;
    totalProfit += (sellPrice - buyPrice) * weight;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (hasStockOverflow) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/sales', {
        method: 'POST',
        token,
        body: {
          collector_id: collectorId,
          sale_date: saleDate,
          notes: notes || null,
          items: items.map((row) => ({
            waste_catalog_id: row.waste_catalog_id,
            weight: Number(row.weight),
            sell_price_per_unit: Number(row.sell_price_per_unit),
          })),
        },
      });
      onNotify('Penjualan ke pengepul berhasil dicatat. Stok gudang berkurang otomatis.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mencatat penjualan.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    try {
      const res = await apiRequest<{ data: SaleDetail }>(`/api/v1/sales/${id}`, { token });
      setDetail(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat detail penjualan.', 'error');
    }
  }

  async function handleCancel(id: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/api/v1/sales/${id}`, {
        method: 'DELETE',
        token,
      });
      setConfirmCancelId(null);
      onNotify(res.message);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membatalkan penjualan.', 'error');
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
            placeholder="Cari kode penjualan atau nama pengepul..."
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
                <th className="px-5 py-3 font-medium">Kode Penjualan</th>
                <th className="px-4 py-3 font-medium">Tanggal</th>
                <th className="px-4 py-3 font-medium">Pengepul</th>
                <th className="px-4 py-3 font-medium text-right">Total Penjualan</th>
                <th className="px-4 py-3 font-medium text-right">Keuntungan (Margin)</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat transaksi penjualan...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada transaksi penjualan ke pengepul.
                  </td>
                </tr>
              ) : (
                sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {sale.sale_code}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateId(sale.sale_date)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {sale.collector_name}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatRupiah(sale.total_amount)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        sale.total_profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {sale.total_profit >= 0 ? '+' : ''}
                      {formatRupiah(sale.total_profit)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {confirmCancelId === sale.id ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-xs text-slate-600">Kembalikan stok?</span>
                          <button
                            type="button"
                            onClick={() => handleCancel(sale.id)}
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
                            onClick={() => openDetail(sale.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Rincian
                          </button>
                          {trashed === 'active' && (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(sale.id)}
                              aria-label={`Batalkan ${sale.sale_code}`}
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

      {/* Create Sale Modal */}
      <Modal
        open={formOpen}
        title="Catat Penjualan Sampah ke Pengepul"
        subtitle="Hanya item dengan stok gudang > 0 yang dapat dijual. Margin dihitung otomatis."
        maxWidthClass="max-w-4xl"
        onClose={() => setFormOpen(false)}
      >
        {inStockCatalogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-600">
            Saat ini belum ada item sampah dengan stok gudang tersedia. Catat setoran anggota
            terlebih dahulu.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Nama Pengepul / Pelapak
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickCollectorOpen((v) => !v)}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    {quickCollectorOpen ? 'Tutup form cepat' : '+ Pengepul baru'}
                  </button>
                </div>
                <select
                  required
                  value={collectorId}
                  onChange={(e) => setCollectorId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  <option value={0} disabled>
                    Pilih pengepul
                  </option>
                  {collectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tanggal Penjualan
                </label>
                <input
                  type="date"
                  required
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            {quickCollectorOpen && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  Tambah Pengepul Cepat (tanpa pindah halaman)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={qcName}
                    onChange={(e) => setQcName(e.target.value)}
                    placeholder="Nama pengepul *"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    value={qcPhone}
                    onChange={(e) => setQcPhone(e.target.value)}
                    placeholder="No. HP / WA"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    value={qcSpecialty}
                    onChange={(e) => setQcSpecialty(e.target.value)}
                    placeholder="Spesialisasi"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={qcSaving || qcName.trim().length < 2}
                    onClick={handleQuickCreateCollector}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-50"
                  >
                    {qcSaving ? 'Menyimpan...' : 'Simpan & Pilih Pengepul'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Rincian Sampah Dijual</p>
                <button
                  type="button"
                  onClick={addItemRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Item
                </button>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {items.map((row) => {
                  const cat = catalogById.get(row.waste_catalog_id);
                  const weight = Number(row.weight) || 0;
                  const sellPrice = Number(row.sell_price_per_unit) || 0;
                  const buyPrice = cat ? cat.price_per_unit : 0;
                  const subtotal = weight * sellPrice;
                  const overflow = cat ? weight > cat.stock : false;
                  return (
                    <div key={row.key} className="p-3 grid grid-cols-12 gap-2.5 items-end bg-white">
                      <div className="col-span-12 sm:col-span-4">
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Item Sampah (Stok Tersedia)
                        </label>
                        <select
                          required
                          value={row.waste_catalog_id}
                          onChange={(e) => handleSelectCatalog(row.key, Number(e.target.value))}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-emerald-700 focus:outline-none"
                        >
                          {inStockCatalogs.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} (Stok: {formatNumber(c.stock)} {c.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">Modal (HPP)</label>
                        <p className="py-1.5 font-mono tabular-nums text-xs text-slate-600">
                          {formatRupiah(buyPrice)}
                        </p>
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">Harga Jual</label>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          required
                          value={row.sell_price_per_unit}
                          onChange={(e) =>
                            updateItemRow(row.key, { sell_price_per_unit: e.target.value })
                          }
                          className="w-full font-mono rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Berat ({cat?.unit || 'unit'})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={cat?.stock}
                          required
                          value={row.weight}
                          onChange={(e) => updateItemRow(row.key, { weight: e.target.value })}
                          className={`w-full font-mono rounded-md border px-2 py-1.5 text-sm focus:outline-none ${
                            overflow
                              ? 'border-rose-500 text-rose-700'
                              : 'border-slate-300 focus:border-emerald-700'
                          }`}
                        />
                        {overflow && (
                          <span className="text-[10px] text-rose-700">Melebihi stok</span>
                        )}
                      </div>
                      <div className="col-span-10 sm:col-span-1 text-right">
                        <label className="block text-[11px] text-slate-500 mb-1">Sub</label>
                        <p className="py-1.5 font-mono tabular-nums text-xs font-semibold text-slate-900">
                          {formatRupiah(subtotal)}
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeItemRow(row.key)}
                          disabled={items.length <= 1}
                          aria-label="Hapus item"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-3 border-t border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Nomor surat jalan / kendaraan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-slate-500">Total Uang Diterima</p>
                <p className="text-xl font-mono tabular-nums font-semibold text-slate-900">
                  {formatRupiah(totalRevenue)}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-slate-500">Estimasi Keuntungan (Margin)</p>
                <p
                  className={`text-xl font-mono tabular-nums font-semibold ${
                    totalProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {totalProfit >= 0 ? '+' : ''}
                  {formatRupiah(totalProfit)}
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
                disabled={saving || hasStockOverflow || collectorId <= 0}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Penjualan'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Sale Detail Modal */}
      <Modal
        open={Boolean(detail)}
        title={detail ? `Rincian Penjualan · ${detail.sale_code}` : 'Rincian Penjualan'}
        subtitle={
          detail
            ? `${detail.collector_name} · ${formatDateId(detail.sale_date)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        onClose={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium text-right">Berat</th>
                  <th className="py-2 font-medium text-right">HPP</th>
                  <th className="py-2 font-medium text-right">Harga Jual</th>
                  <th className="py-2 font-medium text-right">Subtotal</th>
                  <th className="py-2 font-medium text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 text-slate-900">{it.catalog_name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(it.weight)} {it.unit}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {formatRupiah(it.buy_price_per_unit)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-800">
                      {formatRupiah(it.sell_price_per_unit)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatRupiah(it.subtotal)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      +{formatRupiah(it.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200">
                  <td colSpan={4} className="pt-3 text-right text-xs font-medium text-slate-600">
                    Total Penjualan & Margin
                  </td>
                  <td className="pt-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatRupiah(detail.total_amount)}
                  </td>
                  <td className="pt-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    +{formatRupiah(detail.total_profit)}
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
