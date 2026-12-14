import { ArrowRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateId, formatNumber, formatRupiah } from '../lib/api.ts';
import type { DashboardData, NavSection } from '../types.ts';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ data, loading, onNavigate }: DashboardViewProps) {
  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Saldo Nasabah</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatRupiah(kpis.totalMemberBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {kpis.totalMembers} anggota aktif · {kpis.totalWithdrawalsCount} penarikan
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Stok Gudang</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatNumber(kpis.totalWarehouseStock)} <span className="text-sm font-sans font-normal text-slate-500">unit</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {kpis.totalCatalogItems} item katalog · Estimasi jual {formatRupiah(kpis.inventorySellValue)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Omzet Penjualan Pengepul</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatRupiah(kpis.totalSalesRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {kpis.totalSalesCount} transaksi penjualan tercatat
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Margin Keuntungan</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatRupiah(kpis.totalSalesProfit)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Total setoran masuk {formatRupiah(kpis.totalDepositsAmount)}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Arus Transaksi Harian</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan nilai Setoran Anggota, Penjualan Pengepul, dan Penarikan Saldo
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="font-medium text-emerald-700">Setoran</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-medium text-slate-800">Penjualan</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-medium text-amber-700">Penarikan</span>
            </div>
          </div>

          <div className="h-64 w-full">
            {data.dailyFlow.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada riwayat transaksi untuk ditampilkan.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailyFlow} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: string) => v.slice(5)}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatRupiah(Number(val))}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="deposits" name="Setoran" fill="#047857" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sales" name="Penjualan" fill="#1e293b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="withdrawals" name="Penarikan" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Stok per Kategori</h2>
              <p className="text-xs text-slate-500 mt-0.5">Akumulasi stok gudang saat ini</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('waste-catalogs')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Katalog <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {data.stockByCategory.map((row) => (
              <div key={row.category} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">{row.category}</p>
                  <p className="text-xs text-slate-500">{row.item_count} item katalog</p>
                </div>
                <p className="text-sm font-mono tabular-nums font-medium text-slate-900">
                  {formatNumber(row.total_stock)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Transactions Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Setoran Sampah Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('deposits')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Lihat semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 bg-slate-50/70">
                  <th className="px-6 py-2.5 font-medium">Kode / Tanggal</th>
                  <th className="px-4 py-2.5 font-medium">Anggota</th>
                  <th className="px-6 py-2.5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentDeposits.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-xs text-slate-500">
                      Belum ada transaksi setoran.
                    </td>
                  </tr>
                ) : (
                  data.recentDeposits.map((dep) => (
                    <tr key={dep.id} className="hover:bg-slate-50/80">
                      <td className="px-6 py-3">
                        <p className="font-mono text-xs font-medium text-slate-900">
                          {dep.transaction_code}
                        </p>
                        <p className="text-xs text-slate-500">{formatDateId(dep.deposit_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-800">{dep.member_name}</td>
                      <td className="px-6 py-3 text-right font-mono tabular-nums font-medium text-emerald-700">
                        {formatRupiah(dep.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Penjualan Pengepul Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Lihat semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 bg-slate-50/70">
                  <th className="px-6 py-2.5 font-medium">Kode / Tanggal</th>
                  <th className="px-4 py-2.5 font-medium">Pengepul</th>
                  <th className="px-6 py-2.5 font-medium text-right">Omzet / Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-xs text-slate-500">
                      Belum ada transaksi penjualan.
                    </td>
                  </tr>
                ) : (
                  data.recentSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50/80">
                      <td className="px-6 py-3">
                        <p className="font-mono text-xs font-medium text-slate-900">
                          {sale.sale_code}
                        </p>
                        <p className="text-xs text-slate-500">{formatDateId(sale.sale_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-800">{sale.collector_name}</td>
                      <td className="px-6 py-3 text-right font-mono tabular-nums">
                        <p className="text-slate-900 font-medium">{formatRupiah(sale.total_amount)}</p>
                        <p className="text-xs text-emerald-700">
                          +{formatRupiah(sale.total_profit)}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
