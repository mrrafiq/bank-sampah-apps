import { ClipboardList, Pencil, RotateCcw, Scale, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import { apiRequest, formatDateTimeId, formatNumber, formatRupiah } from '../lib/api.ts';
import type { StockMutation, WasteCatalog, WasteCategory } from '../types.ts';

interface WasteCategoriesViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function WasteCategoriesView({
  token,
  createTrigger,
  onNotify,
}: WasteCategoriesViewProps) {
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [trashed, setTrashed] = useState<'active' | 'trashed'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WasteCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ trashed });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ data: WasteCategory[] }>(
        `/api/v1/waste-categories?${qs.toString()}`,
        { token }
      );
      setCategories(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat kategori sampah.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, trashed, onNotify]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (createTrigger > 0) {
      setEditing(null);
      setName('');
      setDescription('');
      setFormOpen(true);
    }
  }, [createTrigger]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { name, description: description || null };
      if (editing) {
        await apiRequest(`/api/v1/waste-categories/${editing.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('Kategori sampah berhasil diperbarui.');
      } else {
        await apiRequest('/api/v1/waste-categories', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('Kategori sampah berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadCategories();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan kategori.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: number) {
    try {
      await apiRequest(`/api/v1/waste-categories/${id}`, { method: 'DELETE', token });
      setConfirmId(null);
      onNotify('Kategori sampah dipindahkan ke arsip.');
      await loadCategories();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengarsipkan kategori.', 'error');
    }
  }

  async function handleRestore(id: number) {
    try {
      await apiRequest(`/api/v1/waste-categories/${id}/restore`, { method: 'POST', token });
      onNotify('Kategori sampah dipulihkan.');
      await loadCategories();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memulihkan kategori.', 'error');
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
            placeholder="Cari nama kategori..."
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
                <th className="px-5 py-3 font-medium">Nama Kategori</th>
                <th className="px-4 py-3 font-medium">Keterangan</th>
                <th className="px-4 py-3 font-medium text-right">Jumlah Item Katalog</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat kategori sampah...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada kategori sampah.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{cat.name}</td>
                    <td className="px-4 py-3.5 text-slate-600 text-xs">{cat.description || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">
                      {cat.waste_catalogs_count}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {trashed === 'active' ? (
                        confirmId === cat.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-600">Arsipkan?</span>
                            <button
                              type="button"
                              onClick={() => handleArchive(cat.id)}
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
                                setEditing(cat);
                                setName(cat.name);
                                setDescription(cat.description || '');
                                setFormOpen(true);
                              }}
                              aria-label={`Ubah ${cat.name}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(cat.id)}
                              aria-label={`Arsipkan ${cat.name}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(cat.id)}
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
        title={editing ? 'Ubah Kategori Sampah' : 'Tambah Kategori Sampah'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Kategori
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Plastik, Kertas, Logam"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Keterangan</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat jenis sampah dalam kategori ini..."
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
// WASTE CATALOGS + OPNAME + KARTU STOK
// ---------------------------------------------------------------------------
interface WasteCatalogsViewProps {
  token: string;
  createTrigger: number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function WasteCatalogsView({ token, createTrigger, onNotify }: WasteCatalogsViewProps) {
  const [catalogs, setCatalogs] = useState<WasteCatalog[]>([]);
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<number>(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WasteCatalog | null>(null);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<'kg' | 'pcs' | 'liter'>('kg');
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [saving, setSaving] = useState(false);

  const [opnameItem, setOpnameItem] = useState<WasteCatalog | null>(null);
  const [actualStock, setActualStock] = useState('');
  const [opnameNotes, setOpnameNotes] = useState('');
  const [opnameSaving, setOpnameSaving] = useState(false);

  const [stockCardItem, setStockCardItem] = useState<WasteCatalog | null>(null);
  const [mutations, setMutations] = useState<StockMutation[]>([]);
  const [mutationsLoading, setMutationsLoading] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter > 0) qs.set('category_id', String(categoryFilter));
      const [catRes, itemRes] = await Promise.all([
        apiRequest<{ data: WasteCategory[] }>('/api/v1/waste-categories?trashed=active', { token }),
        apiRequest<{ data: WasteCatalog[] }>(`/api/v1/waste-catalogs?${qs.toString()}`, { token }),
      ]);
      setCategories(catRes.data);
      setCatalogs(itemRes.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat katalog sampah.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, categoryFilter, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (createTrigger > 0) {
      setEditing(null);
      setCategoryId(categories[0]?.id ?? 0);
      setName('');
      setUnit('kg');
      setBuyPrice('');
      setSellPrice('');
      setFormOpen(true);
    }
  }, [createTrigger, categories]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        waste_category_id: categoryId,
        name,
        unit,
        price_per_unit: Number(buyPrice),
        sell_price_per_unit: Number(sellPrice),
      };
      if (editing) {
        await apiRequest(`/api/v1/waste-catalogs/${editing.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('Item katalog berhasil diperbarui.');
      } else {
        await apiRequest('/api/v1/waste-catalogs', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('Item katalog berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan katalog.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleOpname(e: FormEvent) {
    e.preventDefault();
    if (!opnameItem) return;
    setOpnameSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/v1/waste-catalogs/${opnameItem.id}/opname`,
        {
          method: 'POST',
          token,
          body: { actual_stock: Number(actualStock), notes: opnameNotes },
        }
      );
      onNotify(res.message);
      setOpnameItem(null);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal melakukan Stock Opname.', 'error');
    } finally {
      setOpnameSaving(false);
    }
  }

  async function openStockCard(item: WasteCatalog) {
    setStockCardItem(item);
    setMutationsLoading(true);
    setMutations([]);
    try {
      const res = await apiRequest<{ catalog: WasteCatalog; data: StockMutation[] }>(
        `/api/v1/waste-catalogs/${item.id}/mutations`,
        { token }
      );
      setStockCardItem(res.catalog);
      setMutations(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat kartu stok.', 'error');
    } finally {
      setMutationsLoading(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/v1/waste-catalogs/${id}`, { method: 'DELETE', token });
      setConfirmDeleteId(null);
      onNotify('Item katalog berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus item katalog.', 'error');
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
            placeholder="Cari nama item sampah..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setCategoryFilter(0)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryFilter === 0
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === cat.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="px-5 py-3 font-medium">Item & Kategori</th>
                <th className="px-4 py-3 font-medium text-right">Harga Beli</th>
                <th className="px-4 py-3 font-medium text-right">Harga Jual</th>
                <th className="px-4 py-3 font-medium text-right">Margin / Unit</th>
                <th className="px-4 py-3 font-medium text-right">Stok Gudang</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                    Memuat katalog sampah...
                  </td>
                </tr>
              ) : catalogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada item katalog sampah.
                  </td>
                </tr>
              ) : (
                catalogs.map((item) => {
                  const margin = Number(item.sell_price_per_unit) - Number(item.price_per_unit);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {item.category_name} · Satuan {item.unit}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatRupiah(item.price_per_unit)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(item.sell_price_per_unit)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                          margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatRupiah(margin)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          item.stock > 0 ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {formatNumber(item.stock)} {item.unit}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-600">Hapus?</span>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-md"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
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
                                setOpnameItem(item);
                                setActualStock(String(item.stock));
                                setOpnameNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                            >
                              <Scale className="w-3.5 h-3.5" />
                              Opname
                            </button>
                            <button
                              type="button"
                              onClick={() => openStockCard(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                              Kartu Stok
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(item);
                                setCategoryId(item.waste_category_id);
                                setName(item.name);
                                setUnit(item.unit);
                                setBuyPrice(String(item.price_per_unit));
                                setSellPrice(String(item.sell_price_per_unit));
                                setFormOpen(true);
                              }}
                              aria-label={`Ubah ${item.name}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Hapus ${item.name}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Catalog Modal */}
      <Modal
        open={formOpen}
        title={editing ? 'Ubah Item Katalog Sampah' : 'Tambah Item Katalog Sampah'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kategori Sampah
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                <option value={0} disabled>
                  Pilih kategori
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Satuan</label>
              <select
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'kg' | 'pcs' | 'liter')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                <option value="kg">Kilogram (kg)</option>
                <option value="pcs">Buah / Pcs</option>
                <option value="liter">Liter</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Item Sampah
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Botol PET Bening, Kardus Bekas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Harga Beli dari Anggota (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={50}
                required
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Harga Jual ke Pengepul (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={50}
                required
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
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

      {/* Stock Opname Modal */}
      <Modal
        open={Boolean(opnameItem)}
        title={opnameItem ? `Stock Opname · ${opnameItem.name}` : 'Stock Opname'}
        subtitle={
          opnameItem
            ? `Stok sistem saat ini: ${formatNumber(opnameItem.stock)} ${opnameItem.unit}`
            : undefined
        }
        onClose={() => setOpnameItem(null)}
      >
        <form onSubmit={handleOpname} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Stok Fisik Aktual di Gudang ({opnameItem?.unit})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={actualStock}
              onChange={(e) => setActualStock(e.target.value)}
              className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alasan Penyesuaian
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={opnameNotes}
              onChange={(e) => setOpnameNotes(e.target.value)}
              placeholder="Contoh: Penyusutan kadar air / pemilahan ulang"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpnameItem(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={opnameSaving}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-60"
            >
              {opnameSaving ? 'Menyimpan...' : 'Simpan Opname'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Kartu Stok Modal */}
      <Modal
        open={Boolean(stockCardItem)}
        title={stockCardItem ? `Kartu Stok · ${stockCardItem.name}` : 'Kartu Stok'}
        subtitle={
          stockCardItem
            ? `${stockCardItem.category_name} · Stok terkini: ${formatNumber(stockCardItem.stock)} ${stockCardItem.unit}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        onClose={() => setStockCardItem(null)}
      >
        {mutationsLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Memuat riwayat kartu stok...</p>
        ) : mutations.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Belum ada pergerakan stok untuk item ini.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Referensi & Keterangan</th>
                  <th className="py-2.5 pr-4 font-medium">Jenis</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Perubahan</th>
                  <th className="py-2.5 font-medium text-right">Stok Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mutations.map((mut) => (
                  <tr key={mut.id}>
                    <td className="py-3 pr-4 text-xs text-slate-600 font-mono whitespace-nowrap">
                      {formatDateTimeId(mut.created_at)}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-mono text-xs font-medium text-slate-900">
                        {mut.reference_code}
                      </p>
                      <p className="text-xs text-slate-600">{mut.description}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium whitespace-nowrap">
                      {mut.type === 'in' && <span className="text-emerald-700">Masuk</span>}
                      {mut.type === 'out' && <span className="text-rose-700">Keluar</span>}
                      {mut.type === 'adjustment' && <span className="text-amber-700">Opname</span>}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {mut.type === 'in' ? '+' : mut.type === 'out' ? '-' : mut.quantity > 0 ? '+' : ''}
                      {formatNumber(mut.quantity)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatNumber(mut.stock_after)} {stockCardItem?.unit}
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
