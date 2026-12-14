import { Router } from 'express';
import { z } from 'zod';
import { db, formatDateCode, nowIso } from '../db.ts';
import { requireAdmin } from '../security.ts';
import { DomainError, LedgerService } from '../services/ledger.ts';
import { StockService } from '../services/stock.ts';

export const transactionsRouter = Router();
transactionsRouter.use(requireAdmin);

function parseId(raw: string | string[]): number {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(str);
  if (!Number.isInteger(n) || n <= 0) {
    throw new DomainError('ID tidak valid.', 400);
  }
  return n;
}

function randomSuffix(): number {
  return Math.floor(100 + Math.random() * 900);
}

// ---------------------------------------------------------------------------
// DEPOSITS (SETOR SAMPAH)
// ---------------------------------------------------------------------------
const depositCreateSchema = z.object({
  transaction_code: z.string().trim().min(4).max(50).optional(),
  member_id: z.coerce.number().int().positive('Anggota wajib dipilih'),
  deposit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD'),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        waste_catalog_id: z.coerce.number().int().positive('Item sampah wajib dipilih'),
        weight: z.coerce.number().positive('Berat/jumlah harus lebih dari 0'),
      })
    )
    .min(1, 'Minimal 1 item sampah harus ditambahkan'),
});

transactionsRouter.get('/deposits', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('d.deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('d.deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(d.transaction_code LIKE ? OR m.name LIKE ? OR m.member_code LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT d.id, d.transaction_code, d.member_id, m.name as member_name, m.member_code,
              d.deposit_date, d.total_amount, d.notes, d.deleted_at, d.created_at,
              COUNT(di.id) as items_count
       FROM deposits d
       JOIN members m ON m.id = d.member_id
       LEFT JOIN deposit_items di ON di.deposit_id = d.id AND di.deleted_at IS NULL
       ${whereSql}
       GROUP BY d.id
       ORDER BY d.created_at DESC, d.id DESC`
    )
    .all(...params);

  res.json({ data: rows });
});

transactionsRouter.get('/deposits/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const deposit = db
      .prepare(
        `SELECT d.*, m.name as member_name, m.member_code
         FROM deposits d
         JOIN members m ON m.id = d.member_id
         WHERE d.id = ?`
      )
      .get(id);
    if (!deposit) throw new DomainError('Transaksi setoran tidak ditemukan.', 404);

    const items = db
      .prepare(
        `SELECT di.*, c.name as catalog_name, c.unit
         FROM deposit_items di
         JOIN waste_catalogs c ON c.id = di.waste_catalog_id
         WHERE di.deposit_id = ?`
      )
      .all(id);

    res.json({ data: { ...(deposit as object), items } });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.post('/deposits', (req, res, next) => {
  try {
    const parsed = depositCreateSchema.parse(req.body);
    const code =
      parsed.transaction_code && parsed.transaction_code.length > 0
        ? parsed.transaction_code.toUpperCase()
        : `TRX-${formatDateCode()}-${randomSuffix()}`;

    const createdId = db
      .transaction(() => {
        const member = db
          .prepare('SELECT id, name FROM members WHERE id = ? AND deleted_at IS NULL')
          .get(parsed.member_id) as { id: number; name: string } | undefined;
        if (!member) throw new DomainError('Anggota tidak ditemukan atau sudah diarsipkan.', 404);

        const ts = nowIso();
        let totalAmount = 0;
        const resolvedItems: Array<{
          catalogId: number;
          weight: number;
          pricePerUnit: number;
          subtotal: number;
        }> = [];

        for (const item of parsed.items) {
          const catalog = db
            .prepare(
              'SELECT id, name, price_per_unit FROM waste_catalogs WHERE id = ? AND deleted_at IS NULL'
            )
            .get(item.waste_catalog_id) as
            | { id: number; name: string; price_per_unit: number }
            | undefined;

          if (!catalog) {
            throw new DomainError(`Item katalog #${item.waste_catalog_id} tidak ditemukan.`, 404);
          }

          const pricePerUnit = Number(catalog.price_per_unit);
          const weight = Math.round(item.weight * 100) / 100;
          const subtotal = Math.round(weight * pricePerUnit * 100) / 100;
          totalAmount = Math.round((totalAmount + subtotal) * 100) / 100;

          resolvedItems.push({
            catalogId: catalog.id,
            weight,
            pricePerUnit,
            subtotal,
          });
        }

        const depInfo = db
          .prepare(
            `INSERT INTO deposits (transaction_code, member_id, deposit_date, total_amount, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(code, member.id, parsed.deposit_date, totalAmount, parsed.notes || null, ts, ts);

        const depositId = Number(depInfo.lastInsertRowid);
        const insertItem = db.prepare(
          `INSERT INTO deposit_items (deposit_id, waste_catalog_id, weight, price_per_unit, subtotal, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );

        for (const item of resolvedItems) {
          insertItem.run(
            depositId,
            item.catalogId,
            item.weight,
            item.pricePerUnit,
            item.subtotal,
            ts,
            ts
          );
          StockService.stockIn(item.catalogId, item.weight, code, `Setoran Anggota (${code})`);
        }

        LedgerService.credit(member.id, totalAmount, code, `Setoran Sampah (${code})`);
        return depositId;
      })
      .immediate();

    const created = db
      .prepare(
        `SELECT d.*, m.name as member_name, m.member_code
         FROM deposits d JOIN members m ON m.id = d.member_id WHERE d.id = ?`
      )
      .get(createdId);

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.delete('/deposits/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);

    db.transaction(() => {
      const deposit = db
        .prepare('SELECT * FROM deposits WHERE id = ? AND deleted_at IS NULL')
        .get(id) as
        | { id: number; transaction_code: string; member_id: number; total_amount: number }
        | undefined;
      if (!deposit) throw new DomainError('Transaksi setoran tidak ditemukan atau sudah dibatalkan.', 404);

      const items = db
        .prepare('SELECT * FROM deposit_items WHERE deposit_id = ? AND deleted_at IS NULL')
        .all(id) as Array<{ id: number; waste_catalog_id: number; weight: number }>;

      const ts = nowIso();
      // Reverse stock for each item
      for (const item of items) {
        StockService.stockOut(
          item.waste_catalog_id,
          Number(item.weight),
          `REV-${deposit.transaction_code}`,
          `Pembatalan Item Setoran (${deposit.transaction_code})`
        );
      }
      // Reverse member balance
      LedgerService.debit(
        deposit.member_id,
        Number(deposit.total_amount),
        `REV-${deposit.transaction_code}`,
        `Pembatalan Setoran (${deposit.transaction_code})`
      );

      db.prepare('UPDATE deposit_items SET deleted_at = ?, updated_at = ? WHERE deposit_id = ?').run(
        ts,
        ts,
        id
      );
      db.prepare('UPDATE deposits SET deleted_at = ?, updated_at = ? WHERE id = ?').run(ts, ts, id);
    }).immediate();

    res.json({ message: 'Setoran dibatalkan. Saldo anggota dan stok gudang telah dikembalikan.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// WITHDRAWALS (PENARIKAN SALDO)
// ---------------------------------------------------------------------------
const withdrawalCreateSchema = z.object({
  withdrawal_code: z.string().trim().min(4).max(50).optional(),
  member_id: z.coerce.number().int().positive('Anggota wajib dipilih'),
  withdrawal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD'),
  amount: z.coerce.number().min(1000, 'Nominal penarikan minimal Rp 1.000'),
  payment_method: z.enum(['cash', 'transfer']),
  notes: z.string().trim().max(500).optional().nullable(),
});

transactionsRouter.get('/withdrawals', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('w.deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('w.deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(w.withdrawal_code LIKE ? OR m.name LIKE ? OR m.member_code LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT w.id, w.withdrawal_code, w.member_id, m.name as member_name, m.member_code,
              w.withdrawal_date, w.amount, w.payment_method, w.notes, w.deleted_at, w.created_at
       FROM withdrawals w
       JOIN members m ON m.id = w.member_id
       ${whereSql}
       ORDER BY w.created_at DESC, w.id DESC`
    )
    .all(...params);

  res.json({ data: rows });
});

transactionsRouter.post('/withdrawals', (req, res, next) => {
  try {
    const parsed = withdrawalCreateSchema.parse(req.body);
    const code =
      parsed.withdrawal_code && parsed.withdrawal_code.length > 0
        ? parsed.withdrawal_code.toUpperCase()
        : `WDR-${formatDateCode()}-${randomSuffix()}`;

    const createdId = db
      .transaction(() => {
        const member = db
          .prepare('SELECT id, name, balance FROM members WHERE id = ? AND deleted_at IS NULL')
          .get(parsed.member_id) as { id: number; name: string; balance: number } | undefined;
        if (!member) throw new DomainError('Anggota tidak ditemukan.', 404);

        const ts = nowIso();
        const info = db
          .prepare(
            `INSERT INTO withdrawals
              (withdrawal_code, member_id, withdrawal_date, amount, payment_method, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            code,
            member.id,
            parsed.withdrawal_date,
            parsed.amount,
            parsed.payment_method,
            parsed.notes || null,
            ts,
            ts
          );

        LedgerService.debit(member.id, parsed.amount, code, `Penarikan Saldo (${code})`);
        return Number(info.lastInsertRowid);
      })
      .immediate();

    const created = db
      .prepare(
        `SELECT w.*, m.name as member_name, m.member_code
         FROM withdrawals w JOIN members m ON m.id = w.member_id WHERE w.id = ?`
      )
      .get(createdId);

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.delete('/withdrawals/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);

    db.transaction(() => {
      const withdrawal = db
        .prepare('SELECT * FROM withdrawals WHERE id = ? AND deleted_at IS NULL')
        .get(id) as
        | { id: number; withdrawal_code: string; member_id: number; amount: number }
        | undefined;
      if (!withdrawal) {
        throw new DomainError('Transaksi penarikan tidak ditemukan atau sudah dibatalkan.', 404);
      }

      const ts = nowIso();
      LedgerService.credit(
        withdrawal.member_id,
        Number(withdrawal.amount),
        `REV-${withdrawal.withdrawal_code}`,
        `Pembatalan Penarikan (${withdrawal.withdrawal_code})`
      );

      db.prepare('UPDATE withdrawals SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
        ts,
        ts,
        id
      );
    }).immediate();

    res.json({ message: 'Penarikan saldo dibatalkan dan saldo telah dikembalikan ke anggota.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// SALES (PENJUALAN KE PENGEPUL)
// ---------------------------------------------------------------------------
const saleCreateSchema = z.object({
  sale_code: z.string().trim().min(4).max(50).optional(),
  collector_id: z.coerce.number().int().positive('Pengepul wajib dipilih'),
  sale_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD'),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        waste_catalog_id: z.coerce.number().int().positive('Item sampah wajib dipilih'),
        weight: z.coerce.number().positive('Berat jual harus lebih dari 0'),
        sell_price_per_unit: z.coerce.number().min(0, 'Harga jual tidak boleh negatif'),
      })
    )
    .min(1, 'Minimal 1 item sampah harus dijual'),
});

transactionsRouter.get('/sales', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('s.deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('s.deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(s.sale_code LIKE ? OR c.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT s.id, s.sale_code, s.collector_id, c.name as collector_name,
              s.sale_date, s.total_amount, s.total_profit, s.notes, s.deleted_at, s.created_at,
              COUNT(si.id) as items_count
       FROM sales s
       JOIN collectors c ON c.id = s.collector_id
       LEFT JOIN sale_items si ON si.sale_id = s.id AND si.deleted_at IS NULL
       ${whereSql}
       GROUP BY s.id
       ORDER BY s.created_at DESC, s.id DESC`
    )
    .all(...params);

  res.json({ data: rows });
});

transactionsRouter.get('/sales/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const sale = db
      .prepare(
        `SELECT s.*, c.name as collector_name, c.phone as collector_phone
         FROM sales s
         JOIN collectors c ON c.id = s.collector_id
         WHERE s.id = ?`
      )
      .get(id);
    if (!sale) throw new DomainError('Transaksi penjualan tidak ditemukan.', 404);

    const items = db
      .prepare(
        `SELECT si.*, cat.name as catalog_name, cat.unit
         FROM sale_items si
         JOIN waste_catalogs cat ON cat.id = si.waste_catalog_id
         WHERE si.sale_id = ?`
      )
      .all(id);

    res.json({ data: { ...(sale as object), items } });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.post('/sales', (req, res, next) => {
  try {
    const parsed = saleCreateSchema.parse(req.body);
    const code =
      parsed.sale_code && parsed.sale_code.length > 0
        ? parsed.sale_code.toUpperCase()
        : `SLS-${formatDateCode()}-${randomSuffix()}`;

    const createdId = db
      .transaction(() => {
        const collector = db
          .prepare('SELECT id, name FROM collectors WHERE id = ? AND deleted_at IS NULL')
          .get(parsed.collector_id) as { id: number; name: string } | undefined;
        if (!collector) throw new DomainError('Data pengepul tidak ditemukan.', 404);

        const ts = nowIso();
        let totalAmount = 0;
        let totalProfit = 0;

        const resolvedItems: Array<{
          catalogId: number;
          weight: number;
          buyPrice: number;
          sellPrice: number;
          subtotal: number;
          profit: number;
        }> = [];

        for (const item of parsed.items) {
          const catalog = db
            .prepare(
              'SELECT id, name, price_per_unit FROM waste_catalogs WHERE id = ? AND deleted_at IS NULL'
            )
            .get(item.waste_catalog_id) as
            | { id: number; name: string; price_per_unit: number }
            | undefined;

          if (!catalog) {
            throw new DomainError(`Item katalog #${item.waste_catalog_id} tidak ditemukan.`, 404);
          }

          const buyPrice = Number(catalog.price_per_unit);
          const sellPrice = Math.round(item.sell_price_per_unit * 100) / 100;
          const weight = Math.round(item.weight * 100) / 100;
          const subtotal = Math.round(weight * sellPrice * 100) / 100;
          const profit = Math.round((sellPrice - buyPrice) * weight * 100) / 100;

          totalAmount = Math.round((totalAmount + subtotal) * 100) / 100;
          totalProfit = Math.round((totalProfit + profit) * 100) / 100;

          resolvedItems.push({
            catalogId: catalog.id,
            weight,
            buyPrice,
            sellPrice,
            subtotal,
            profit,
          });
        }

        const saleInfo = db
          .prepare(
            `INSERT INTO sales (sale_code, collector_id, sale_date, total_amount, total_profit, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            code,
            collector.id,
            parsed.sale_date,
            totalAmount,
            totalProfit,
            parsed.notes || null,
            ts,
            ts
          );

        const saleId = Number(saleInfo.lastInsertRowid);
        const insertItem = db.prepare(
          `INSERT INTO sale_items
            (sale_id, waste_catalog_id, weight, buy_price_per_unit, sell_price_per_unit, subtotal, profit, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        for (const item of resolvedItems) {
          insertItem.run(
            saleId,
            item.catalogId,
            item.weight,
            item.buyPrice,
            item.sellPrice,
            item.subtotal,
            item.profit,
            ts,
            ts
          );
          StockService.stockOut(
            item.catalogId,
            item.weight,
            code,
            `Penjualan ke ${collector.name} (${code})`
          );
        }

        return saleId;
      })
      .immediate();

    const created = db
      .prepare(
        `SELECT s.*, c.name as collector_name
         FROM sales s JOIN collectors c ON c.id = s.collector_id WHERE s.id = ?`
      )
      .get(createdId);

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.delete('/sales/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);

    db.transaction(() => {
      const sale = db
        .prepare('SELECT * FROM sales WHERE id = ? AND deleted_at IS NULL')
        .get(id) as { id: number; sale_code: string } | undefined;
      if (!sale) throw new DomainError('Transaksi penjualan tidak ditemukan atau sudah dibatalkan.', 404);

      const items = db
        .prepare('SELECT * FROM sale_items WHERE sale_id = ? AND deleted_at IS NULL')
        .all(id) as Array<{ id: number; waste_catalog_id: number; weight: number }>;

      const ts = nowIso();
      for (const item of items) {
        StockService.stockIn(
          item.waste_catalog_id,
          Number(item.weight),
          `REV-${sale.sale_code}`,
          `Pembatalan Item Penjualan (${sale.sale_code})`
        );
      }

      db.prepare('UPDATE sale_items SET deleted_at = ?, updated_at = ? WHERE sale_id = ?').run(
        ts,
        ts,
        id
      );
      db.prepare('UPDATE sales SET deleted_at = ?, updated_at = ? WHERE id = ?').run(ts, ts, id);
    }).immediate();

    res.json({ message: 'Penjualan dibatalkan dan stok gudang telah dikembalikan.' });
  } catch (err) {
    next(err);
  }
});
