import { db, nowIso } from './db.ts';
import { LedgerService } from './services/ledger.ts';
import { StockService } from './services/stock.ts';

/**
 * Seeds initial operational Bank Sampah data once when the database is empty.
 * Admin credentials are NEVER seeded with hardcoded passwords — they are claimed
 * on first run or supplied via process.env.ADMIN_PASSWORD.
 */
export function seedOperationalDataIfEmpty(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM waste_categories').get() as {
    count: number;
  };
  if (existing.count > 0) return;

  db.transaction(() => {
    const ts = nowIso();

    // 1. Kategori Sampah
    const insertCat = db.prepare(
      'INSERT INTO waste_categories (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)'
    );
    const catPlastik = Number(insertCat.run('Plastik', 'Botol PET, gelas PP, plastik HDPE, dan kresek bersih.', ts, ts).lastInsertRowid);
    const catKertas = Number(insertCat.run('Kertas', 'Kardus bekas, koran, buku tulis, dan HVS putih.', ts, ts).lastInsertRowid);
    const catLogam = Number(insertCat.run('Logam', 'Kaleng aluminium, besi tua, tembaga, dan seng.', ts, ts).lastInsertRowid);
    const catKaca = Number(insertCat.run('Kaca', 'Botol beling kecap, sirup, dan kaca bening utuh.', ts, ts).lastInsertRowid);
    const catOrganik = Number(insertCat.run('Organik', 'Minyak jelantah rumah tangga dan bahan kompos kering.', ts, ts).lastInsertRowid);

    // 2. Katalog Sampah
    const insertCatalog = db.prepare(
      `INSERT INTO waste_catalogs
        (waste_category_id, name, unit, price_per_unit, sell_price_per_unit, stock, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
    );
    const petBening = Number(insertCatalog.run(catPlastik, 'Botol PET Bening Bersih', 'kg', 4500, 5800, ts, ts).lastInsertRowid);
    const gelasPP = Number(insertCatalog.run(catPlastik, 'Gelas Plastik PP Bening', 'kg', 5000, 6400, ts, ts).lastInsertRowid);
    const hdpeTutup = Number(insertCatalog.run(catPlastik, 'Plastik HDPE / Tutup Botol', 'kg', 3800, 4900, ts, ts).lastInsertRowid);
    const kardus = Number(insertCatalog.run(catKertas, 'Kardus Bekas Kering', 'kg', 2200, 3000, ts, ts).lastInsertRowid);
    const hvsPutih = Number(insertCatalog.run(catKertas, 'Kertas HVS / Arsip Putih', 'kg', 3200, 4200, ts, ts).lastInsertRowid);
    const kalengAlu = Number(insertCatalog.run(catLogam, 'Kaleng Aluminium Minuman', 'kg', 14000, 17500, ts, ts).lastInsertRowid);
    const besiTua = Number(insertCatalog.run(catLogam, 'Besi Tua Campuran', 'kg', 4200, 5500, ts, ts).lastInsertRowid);
    const botolKaca = Number(insertCatalog.run(catKaca, 'Botol Kaca Sirup / Kecap', 'pcs', 500, 800, ts, ts).lastInsertRowid);
    const jelantah = Number(insertCatalog.run(catOrganik, 'Minyak Jelantah Saring', 'liter', 6000, 8200, ts, ts).lastInsertRowid);

    // 3. Anggota
    const insertMember = db.prepare(
      `INSERT INTO members (member_code, name, phone, address, balance, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`
    );
    const m1 = Number(insertMember.run('AGT-1001', 'Siti Rahmawati', '081234567801', 'Jl. Melati No. 12, RT 02/RW 05', ts, ts).lastInsertRowid);
    const m2 = Number(insertMember.run('AGT-1002', 'Budi Santoso', '081345678902', 'Jl. Kenanga Blok B4, RT 04/RW 05', ts, ts).lastInsertRowid);
    const m3 = Number(insertMember.run('AGT-1003', 'Dewi Lestari', '085678901203', 'Perum Griya Asri No. 18', ts, ts).lastInsertRowid);
    const m4 = Number(insertMember.run('AGT-1004', 'Ahmad Fauzi', '082198765404', 'Jl. Flamboyan Raya No. 7', ts, ts).lastInsertRowid);
    const m5 = Number(insertMember.run('AGT-1005', 'Rina Kartika', '087812345605', 'Komplek Taman Hijau C-09', ts, ts).lastInsertRowid);

    // 4. Pengepul
    const insertCollector = db.prepare(
      `INSERT INTO collectors (name, phone, specialty, address, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const c1 = Number(insertCollector.run('CV. Sinar Daur Ulang', '081122334455', 'Plastik PET, PP & HDPE', 'Kawasan Industri Cikupa Blok D2', ts, ts).lastInsertRowid);
    const c2 = Number(insertCollector.run('UD. Karya Kertas Mandiri', '081299887766', 'Kardus, HVS & Arsip', 'Jl. Raya Serpong Km 8 No. 45', ts, ts).lastInsertRowid);
    const c3 = Number(insertCollector.run('Lapak Logam & Jelantah Pak Hendra', '085233445566', 'Aluminium, Besi & Minyak Jelantah', 'Jl. Veteran No. 102', ts, ts).lastInsertRowid);

    // Helper to create reconciled deposits
    const insertDeposit = db.prepare(
      `INSERT INTO deposits (transaction_code, member_id, deposit_date, total_amount, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const insertDepositItem = db.prepare(
      `INSERT INTO deposit_items (deposit_id, waste_catalog_id, weight, price_per_unit, subtotal, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    const seedDeposit = (
      code: string,
      memberId: number,
      date: string,
      notes: string,
      items: Array<{ catalogId: number; weight: number; price: number }>
    ) => {
      const total = items.reduce((sum, i) => sum + i.weight * i.price, 0);
      const depId = Number(insertDeposit.run(code, memberId, date, total, notes, ts, ts).lastInsertRowid);
      for (const item of items) {
        const sub = item.weight * item.price;
        insertDepositItem.run(depId, item.catalogId, item.weight, item.price, sub, ts, ts);
        StockService.stockIn(item.catalogId, item.weight, code, `Setoran Anggota (${code})`);
      }
      LedgerService.credit(memberId, total, code, `Setoran Sampah (${code})`);
    };

    seedDeposit('TRX-20261208-101', m1, '2026-12-08', 'Setoran mingguan terpilah rapi', [
      { catalogId: petBening, weight: 8.5, price: 4500 },
      { catalogId: kardus, weight: 14, price: 2200 },
    ]);
    seedDeposit('TRX-20261209-102', m2, '2026-12-09', 'Setoran kaleng & kertas kantor', [
      { catalogId: kalengAlu, weight: 4.5, price: 14000 },
      { catalogId: hvsPutih, weight: 12, price: 3200 },
    ]);
    seedDeposit('TRX-20261210-103', m3, '2026-12-10', 'Minyak jelantah & botol kaca', [
      { catalogId: jelantah, weight: 6, price: 6000 },
      { catalogId: botolKaca, weight: 24, price: 500 },
      { catalogId: gelasPP, weight: 7.5, price: 5000 },
    ]);
    seedDeposit('TRX-20261211-104', m4, '2026-12-11', 'Besi tua & plastik rumah tangga', [
      { catalogId: besiTua, weight: 15, price: 4200 },
      { catalogId: hdpeTutup, weight: 9, price: 3800 },
      { catalogId: petBening, weight: 11.5, price: 4500 },
    ]);
    seedDeposit('TRX-20261212-105', m5, '2026-12-12', 'Kardus & jelantah rutin', [
      { catalogId: kardus, weight: 22, price: 2200 },
      { catalogId: jelantah, weight: 5, price: 6000 },
      { catalogId: kalengAlu, weight: 3.5, price: 14000 },
    ]);

    // 5. Penarikan Saldo (reconciled)
    const insertWithdrawal = db.prepare(
      `INSERT INTO withdrawals (withdrawal_code, member_id, withdrawal_date, amount, payment_method, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const seedWithdrawal = (
      code: string,
      memberId: number,
      date: string,
      amount: number,
      method: 'cash' | 'transfer',
      notes: string
    ) => {
      insertWithdrawal.run(code, memberId, date, amount, method, notes, ts, ts);
      LedgerService.debit(memberId, amount, code, `Penarikan Saldo (${code})`);
    };

    seedWithdrawal('WDR-20261211-201', m1, '2026-12-11', 30000, 'cash', 'Pencairan tunai di pos RW 05');
    seedWithdrawal('WDR-20261212-202', m2, '2026-12-12', 50000, 'transfer', 'Transfer ke e-wallet DANA');

    // 6. Penjualan ke Pengepul (reconciled)
    const insertSale = db.prepare(
      `INSERT INTO sales (sale_code, collector_id, sale_date, total_amount, total_profit, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertSaleItem = db.prepare(
      `INSERT INTO sale_items (sale_id, waste_catalog_id, weight, buy_price_per_unit, sell_price_per_unit, subtotal, profit, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const seedSale = (
      code: string,
      collectorId: number,
      collectorName: string,
      date: string,
      notes: string,
      items: Array<{ catalogId: number; weight: number; buy: number; sell: number }>
    ) => {
      const totalAmount = items.reduce((s, i) => s + i.weight * i.sell, 0);
      const totalProfit = items.reduce((s, i) => s + (i.sell - i.buy) * i.weight, 0);
      const saleId = Number(
        insertSale.run(code, collectorId, date, totalAmount, totalProfit, notes, ts, ts).lastInsertRowid
      );
      for (const item of items) {
        const sub = item.weight * item.sell;
        const prof = (item.sell - item.buy) * item.weight;
        insertSaleItem.run(saleId, item.catalogId, item.weight, item.buy, item.sell, sub, prof, ts, ts);
        StockService.stockOut(item.catalogId, item.weight, code, `Penjualan ke ${collectorName} (${code})`);
      }
    };

    seedSale('SLS-20261212-301', c1, 'CV. Sinar Daur Ulang', '2026-12-12', 'Pengangkutan truk batch 1', [
      { catalogId: petBening, weight: 12, buy: 4500, sell: 5800 },
      { catalogId: gelasPP, weight: 5, buy: 5000, sell: 6400 },
    ]);
    seedSale('SLS-20261213-302', c2, 'UD. Karya Kertas Mandiri', '2026-12-13', 'Penjualan kardus & HVS gudang', [
      { catalogId: kardus, weight: 20, buy: 2200, sell: 3000 },
      { catalogId: hvsPutih, weight: 8, buy: 3200, sell: 4200 },
    ]);
    seedSale('SLS-20261213-303', c3, 'Lapak Logam & Jelantah Pak Hendra', '2026-12-13', 'Setor aluminium & jelantah', [
      { catalogId: kalengAlu, weight: 5, buy: 14000, sell: 17500 },
      { catalogId: jelantah, weight: 6, buy: 6000, sell: 8200 },
    ]);
  }).immediate();
}
