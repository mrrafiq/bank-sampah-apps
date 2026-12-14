import { Router } from 'express';
import { z } from 'zod';
import { db, nowIso } from '../db.ts';
import { hashSecret, requireAdmin } from '../security.ts';
import { DomainError } from '../services/ledger.ts';
import { StockService } from '../services/stock.ts';

export const masterRouter = Router();
masterRouter.use(requireAdmin);

function parseId(raw: string | string[]): number {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(str);
  if (!Number.isInteger(n) || n <= 0) {
    throw new DomainError('ID tidak valid.', 400);
  }
  return n;
}

// ---------------------------------------------------------------------------
// DASHBOARD ANALYTICS
// ---------------------------------------------------------------------------
masterRouter.get('/dashboard', (_req, res) => {
  const memberStats = db
    .prepare(
      `SELECT COUNT(*) as total_members, COALESCE(SUM(balance), 0) as total_balance
       FROM members WHERE deleted_at IS NULL`
    )
    .get() as { total_members: number; total_balance: number };

  const stockStats = db
    .prepare(
      `SELECT COUNT(*) as total_items, COALESCE(SUM(stock), 0) as total_stock,
              COALESCE(SUM(stock * price_per_unit), 0) as inventory_buy_value,
              COALESCE(SUM(stock * sell_price_per_unit), 0) as inventory_sell_value
       FROM waste_catalogs WHERE deleted_at IS NULL`
    )
    .get() as {
    total_items: number;
    total_stock: number;
    inventory_buy_value: number;
    inventory_sell_value: number;
  };

  const depositStats = db
    .prepare(
      `SELECT COUNT(*) as total_count, COALESCE(SUM(total_amount), 0) as total_amount
       FROM deposits WHERE deleted_at IS NULL`
    )
    .get() as { total_count: number; total_amount: number };

  const withdrawalStats = db
    .prepare(
      `SELECT COUNT(*) as total_count, COALESCE(SUM(amount), 0) as total_amount
       FROM withdrawals WHERE deleted_at IS NULL`
    )
    .get() as { total_count: number; total_amount: number };

  const saleStats = db
    .prepare(
      `SELECT COUNT(*) as total_count,
              COALESCE(SUM(total_amount), 0) as total_revenue,
              COALESCE(SUM(total_profit), 0) as total_profit
       FROM sales WHERE deleted_at IS NULL`
    )
    .get() as { total_count: number; total_revenue: number; total_profit: number };

  const stockByCategory = db
    .prepare(
      `SELECT wc.name as category,
              COALESCE(SUM(cat.stock), 0) as total_stock,
              COUNT(cat.id) as item_count
       FROM waste_categories wc
       LEFT JOIN waste_catalogs cat ON cat.waste_category_id = wc.id AND cat.deleted_at IS NULL
       WHERE wc.deleted_at IS NULL
       GROUP BY wc.id, wc.name
       ORDER BY total_stock DESC`
    )
    .all();

  const dailyFlow = db
    .prepare(
      `SELECT d.dt as date,
              COALESCE((SELECT SUM(total_amount) FROM deposits WHERE deposit_date = d.dt AND deleted_at IS NULL), 0) as deposits,
              COALESCE((SELECT SUM(total_amount) FROM sales WHERE sale_date = d.dt AND deleted_at IS NULL), 0) as sales,
              COALESCE((SELECT SUM(amount) FROM withdrawals WHERE withdrawal_date = d.dt AND deleted_at IS NULL), 0) as withdrawals
       FROM (
         SELECT deposit_date as dt FROM deposits WHERE deleted_at IS NULL
         UNION
         SELECT sale_date as dt FROM sales WHERE deleted_at IS NULL
         UNION
         SELECT withdrawal_date as dt FROM withdrawals WHERE deleted_at IS NULL
       ) d
       ORDER BY d.dt ASC
       LIMIT 14`
    )
    .all();

  const recentDeposits = db
    .prepare(
      `SELECT dep.id, dep.transaction_code, dep.deposit_date, dep.total_amount, m.name as member_name
       FROM deposits dep
       JOIN members m ON m.id = dep.member_id
       WHERE dep.deleted_at IS NULL
       ORDER BY dep.created_at DESC, dep.id DESC
       LIMIT 5`
    )
    .all();

  const recentSales = db
    .prepare(
      `SELECT s.id, s.sale_code, s.sale_date, s.total_amount, s.total_profit, c.name as collector_name
       FROM sales s
       JOIN collectors c ON c.id = s.collector_id
       WHERE s.deleted_at IS NULL
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT 5`
    )
    .all();

  res.json({
    kpis: {
      totalMembers: memberStats.total_members,
      totalMemberBalance: Number(memberStats.total_balance),
      totalCatalogItems: stockStats.total_items,
      totalWarehouseStock: Number(stockStats.total_stock),
      inventorySellValue: Number(stockStats.inventory_sell_value),
      totalDepositsAmount: Number(depositStats.total_amount),
      totalDepositsCount: depositStats.total_count,
      totalWithdrawalsAmount: Number(withdrawalStats.total_amount),
      totalWithdrawalsCount: withdrawalStats.total_count,
      totalSalesRevenue: Number(saleStats.total_revenue),
      totalSalesProfit: Number(saleStats.total_profit),
      totalSalesCount: saleStats.total_count,
    },
    stockByCategory,
    dailyFlow,
    recentDeposits,
    recentSales,
  });
});

// ---------------------------------------------------------------------------
// MEMBERS (ANGGOTA) & BUKU TABUNGAN
// ---------------------------------------------------------------------------
const memberCreateSchema = z.object({
  member_code: z.string().trim().min(3).max(40).optional(),
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(255),
  phone: z.string().trim().max(25).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  mobile_pin: z.string().trim().min(4, 'PIN mobile minimal 4 karakter').max(32).optional().or(z.literal('')),
});

const memberUpdateSchema = z.object({
  member_code: z.string().trim().min(3).max(40),
  name: z.string().trim().min(2).max(255),
  phone: z.string().trim().max(25).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  mobile_pin: z.string().trim().min(4).max(32).optional().or(z.literal('')),
});

masterRouter.get('/members', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(member_code LIKE ? OR name LIKE ? OR phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT id, member_code, name, phone, address, balance,
              CASE WHEN mobile_pin_hash IS NOT NULL THEN 1 ELSE 0 END as mobile_enabled,
              deleted_at, created_at, updated_at
       FROM members
       ${whereSql}
       ORDER BY created_at DESC, id DESC`
    )
    .all(...params);

  res.json({ data: rows });
});

masterRouter.post('/members', (req, res, next) => {
  try {
    const parsed = memberCreateSchema.parse(req.body);
    const code =
      parsed.member_code && parsed.member_code.length > 0
        ? parsed.member_code.toUpperCase()
        : `AGT-${Math.floor(1000 + Math.random() * 9000)}`;
    const pinHash = parsed.mobile_pin ? hashSecret(parsed.mobile_pin) : null;
    const ts = nowIso();

    const info = db
      .prepare(
        `INSERT INTO members (member_code, name, phone, address, balance, mobile_pin_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(code, parsed.name, parsed.phone || null, parsed.address || null, pinHash, ts, ts);

    const created = db
      .prepare(
        `SELECT id, member_code, name, phone, address, balance,
                CASE WHEN mobile_pin_hash IS NOT NULL THEN 1 ELSE 0 END as mobile_enabled,
                deleted_at, created_at, updated_at
         FROM members WHERE id = ?`
      )
      .get(info.lastInsertRowid);

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

masterRouter.put('/members/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = memberUpdateSchema.parse(req.body);
    const ts = nowIso();

    const existing = db.prepare('SELECT id, mobile_pin_hash FROM members WHERE id = ?').get(id) as
      | { id: number; mobile_pin_hash: string | null }
      | undefined;
    if (!existing) throw new DomainError('Anggota tidak ditemukan.', 404);

    const nextPinHash = parsed.mobile_pin ? hashSecret(parsed.mobile_pin) : existing.mobile_pin_hash;

    db.prepare(
      `UPDATE members
       SET member_code = ?, name = ?, phone = ?, address = ?, mobile_pin_hash = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      parsed.member_code.toUpperCase(),
      parsed.name,
      parsed.phone || null,
      parsed.address || null,
      nextPinHash,
      ts,
      id
    );

    const updated = db
      .prepare(
        `SELECT id, member_code, name, phone, address, balance,
                CASE WHEN mobile_pin_hash IS NOT NULL THEN 1 ELSE 0 END as mobile_enabled,
                deleted_at, created_at, updated_at
         FROM members WHERE id = ?`
      )
      .get(id);

    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

masterRouter.delete('/members/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare('UPDATE members SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
      .run(ts, ts, id);
    if (info.changes === 0) throw new DomainError('Anggota tidak ditemukan.', 404);
    res.json({ message: 'Anggota berhasil diarsipkan.' });
  } catch (err) {
    next(err);
  }
});

masterRouter.post('/members/:id/restore', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare('UPDATE members SET deleted_at = NULL, updated_at = ? WHERE id = ?')
      .run(ts, id);
    if (info.changes === 0) throw new DomainError('Anggota tidak ditemukan.', 404);
    res.json({ message: 'Anggota berhasil dipulihkan.' });
  } catch (err) {
    next(err);
  }
});

masterRouter.get('/members/:id/mutations', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const member = db
      .prepare('SELECT id, member_code, name, phone, address, balance FROM members WHERE id = ?')
      .get(id);
    if (!member) throw new DomainError('Anggota tidak ditemukan.', 404);

    const mutations = db
      .prepare(
        `SELECT id, type, reference_code, description, amount, balance_before, balance_after, created_at
         FROM balance_mutations
         WHERE member_id = ? AND deleted_at IS NULL
         ORDER BY id DESC`
      )
      .all(id);

    res.json({ member, data: mutations });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// WASTE CATEGORIES (KATEGORI SAMPAH)
// ---------------------------------------------------------------------------
const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

masterRouter.get('/waste-categories', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('wc.deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('wc.deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(wc.name LIKE ? OR wc.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT wc.id, wc.name, wc.description, wc.deleted_at, wc.created_at, wc.updated_at,
              COUNT(cat.id) as waste_catalogs_count
       FROM waste_categories wc
       LEFT JOIN waste_catalogs cat ON cat.waste_category_id = wc.id AND cat.deleted_at IS NULL
       ${whereSql}
       GROUP BY wc.id
       ORDER BY wc.name ASC`
    )
    .all(...params);

  res.json({ data: rows });
});

masterRouter.post('/waste-categories', (req, res, next) => {
  try {
    const parsed = categorySchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare(
        'INSERT INTO waste_categories (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)'
      )
      .run(parsed.name, parsed.description || null, ts, ts);
    const created = db
      .prepare('SELECT * FROM waste_categories WHERE id = ?')
      .get(info.lastInsertRowid);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

masterRouter.put('/waste-categories/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = categorySchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare('UPDATE waste_categories SET name = ?, description = ?, updated_at = ? WHERE id = ?')
      .run(parsed.name, parsed.description || null, ts, id);
    if (info.changes === 0) throw new DomainError('Kategori sampah tidak ditemukan.', 404);
    const updated = db.prepare('SELECT * FROM waste_categories WHERE id = ?').get(id);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

masterRouter.delete('/waste-categories/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare(
        'UPDATE waste_categories SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
      )
      .run(ts, ts, id);
    if (info.changes === 0) throw new DomainError('Kategori sampah tidak ditemukan.', 404);
    res.json({ message: 'Kategori berhasil diarsipkan.' });
  } catch (err) {
    next(err);
  }
});

masterRouter.post('/waste-categories/:id/restore', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare('UPDATE waste_categories SET deleted_at = NULL, updated_at = ? WHERE id = ?')
      .run(ts, id);
    if (info.changes === 0) throw new DomainError('Kategori sampah tidak ditemukan.', 404);
    res.json({ message: 'Kategori berhasil dipulihkan.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// WASTE CATALOGS (KATALOG SAMPAH) + OPNAME + KARTU STOK
// ---------------------------------------------------------------------------
const catalogSchema = z.object({
  waste_category_id: z.coerce.number().int().positive('Kategori sampah wajib dipilih'),
  name: z.string().trim().min(2, 'Nama item minimal 2 karakter').max(255),
  unit: z.enum(['kg', 'pcs', 'liter']),
  price_per_unit: z.coerce.number().min(0, 'Harga beli tidak boleh negatif'),
  sell_price_per_unit: z.coerce.number().min(0, 'Harga jual tidak boleh negatif'),
});

const opnameSchema = z.object({
  actual_stock: z.coerce.number().min(0, 'Stok aktual tidak boleh negatif'),
  notes: z.string().trim().min(3, 'Alasan penyesuaian wajib diisi').max(500),
});

masterRouter.get('/waste-catalogs', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const categoryId = typeof req.query.category_id === 'string' ? Number(req.query.category_id) : 0;
  const inStockOnly = req.query.in_stock === '1' || req.query.in_stock === 'true';

  const whereClauses: string[] = ['c.deleted_at IS NULL'];
  const params: unknown[] = [];

  if (categoryId > 0) {
    whereClauses.push('c.waste_category_id = ?');
    params.push(categoryId);
  }
  if (inStockOnly) {
    whereClauses.push('c.stock > 0');
  }
  if (search) {
    whereClauses.push('(c.name LIKE ? OR wc.name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const rows = db
    .prepare(
      `SELECT c.id, c.waste_category_id, wc.name as category_name, c.name, c.unit,
              c.price_per_unit, c.sell_price_per_unit, c.stock, c.created_at, c.updated_at
       FROM waste_catalogs c
       JOIN waste_categories wc ON wc.id = c.waste_category_id
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY wc.name ASC, c.name ASC`
    )
    .all(...params);

  res.json({ data: rows });
});

masterRouter.post('/waste-catalogs', (req, res, next) => {
  try {
    const parsed = catalogSchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare(
        `INSERT INTO waste_catalogs
          (waste_category_id, name, unit, price_per_unit, sell_price_per_unit, stock, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        parsed.waste_category_id,
        parsed.name,
        parsed.unit,
        parsed.price_per_unit,
        parsed.sell_price_per_unit,
        ts,
        ts
      );
    const created = db
      .prepare(
        `SELECT c.*, wc.name as category_name
         FROM waste_catalogs c
         JOIN waste_categories wc ON wc.id = c.waste_category_id
         WHERE c.id = ?`
      )
      .get(info.lastInsertRowid);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

masterRouter.put('/waste-catalogs/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = catalogSchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare(
        `UPDATE waste_catalogs
         SET waste_category_id = ?, name = ?, unit = ?, price_per_unit = ?, sell_price_per_unit = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`
      )
      .run(
        parsed.waste_category_id,
        parsed.name,
        parsed.unit,
        parsed.price_per_unit,
        parsed.sell_price_per_unit,
        ts,
        id
      );
    if (info.changes === 0) throw new DomainError('Item katalog tidak ditemukan.', 404);
    const updated = db
      .prepare(
        `SELECT c.*, wc.name as category_name
         FROM waste_catalogs c
         JOIN waste_categories wc ON wc.id = c.waste_category_id
         WHERE c.id = ?`
      )
      .get(id);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

masterRouter.delete('/waste-catalogs/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare(
        'UPDATE waste_catalogs SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
      )
      .run(ts, ts, id);
    if (info.changes === 0) throw new DomainError('Item katalog tidak ditemukan.', 404);
    res.json({ message: 'Item katalog berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

masterRouter.post('/waste-catalogs/:id/opname', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = opnameSchema.parse(req.body);
    const result = StockService.adjust(id, parsed.actual_stock, parsed.notes);
    const updated = db
      .prepare(
        `SELECT c.*, wc.name as category_name
         FROM waste_catalogs c
         JOIN waste_categories wc ON wc.id = c.waste_category_id
         WHERE c.id = ?`
      )
      .get(id);
    res.json({
      message:
        result.difference === 0
          ? 'Stok fisik sudah sesuai dengan catatan sistem.'
          : 'Stok gudang berhasil diperbarui melalui Stock Opname.',
      adjustment: result,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
});

masterRouter.get('/waste-catalogs/:id/mutations', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const catalog = db
      .prepare(
        `SELECT c.id, c.name, c.unit, c.stock, c.price_per_unit, c.sell_price_per_unit, wc.name as category_name
         FROM waste_catalogs c
         JOIN waste_categories wc ON wc.id = c.waste_category_id
         WHERE c.id = ?`
      )
      .get(id);
    if (!catalog) throw new DomainError('Item katalog tidak ditemukan.', 404);

    const mutations = db
      .prepare(
        `SELECT id, type, reference_code, description, quantity, stock_before, stock_after, created_at
         FROM stock_mutations
         WHERE waste_catalog_id = ? AND deleted_at IS NULL
         ORDER BY id DESC`
      )
      .all(id);

    res.json({ catalog, data: mutations });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// COLLECTORS (DATA PENGEPUL)
// ---------------------------------------------------------------------------
const collectorSchema = z.object({
  name: z.string().trim().min(2, 'Nama pengepul wajib diisi').max(255),
  phone: z.string().trim().max(25).optional().nullable(),
  specialty: z.string().trim().max(255).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
});

masterRouter.get('/collectors', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = typeof req.query.trashed === 'string' ? req.query.trashed : 'active';

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filter === 'active') whereClauses.push('c.deleted_at IS NULL');
  else if (filter === 'trashed') whereClauses.push('c.deleted_at IS NOT NULL');

  if (search) {
    whereClauses.push('(c.name LIKE ? OR c.phone LIKE ? OR c.specialty LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.phone, c.specialty, c.address, c.deleted_at, c.created_at,
              COUNT(s.id) as sales_count,
              COALESCE(SUM(s.total_amount), 0) as total_sales_amount
       FROM collectors c
       LEFT JOIN sales s ON s.collector_id = c.id AND s.deleted_at IS NULL
       ${whereSql}
       GROUP BY c.id
       ORDER BY c.name ASC`
    )
    .all(...params);

  res.json({ data: rows });
});

masterRouter.post('/collectors', (req, res, next) => {
  try {
    const parsed = collectorSchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare(
        `INSERT INTO collectors (name, phone, specialty, address, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        parsed.name,
        parsed.phone || null,
        parsed.specialty || null,
        parsed.address || null,
        ts,
        ts
      );
    const created = db.prepare('SELECT * FROM collectors WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

masterRouter.put('/collectors/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = collectorSchema.parse(req.body);
    const ts = nowIso();
    const info = db
      .prepare(
        `UPDATE collectors
         SET name = ?, phone = ?, specialty = ?, address = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        parsed.name,
        parsed.phone || null,
        parsed.specialty || null,
        parsed.address || null,
        ts,
        id
      );
    if (info.changes === 0) throw new DomainError('Data pengepul tidak ditemukan.', 404);
    const updated = db.prepare('SELECT * FROM collectors WHERE id = ?').get(id);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

masterRouter.delete('/collectors/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare(
        'UPDATE collectors SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
      )
      .run(ts, ts, id);
    if (info.changes === 0) throw new DomainError('Data pengepul tidak ditemukan.', 404);
    res.json({ message: 'Data pengepul berhasil diarsipkan.' });
  } catch (err) {
    next(err);
  }
});

masterRouter.post('/collectors/:id/restore', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const ts = nowIso();
    const info = db
      .prepare('UPDATE collectors SET deleted_at = NULL, updated_at = ? WHERE id = ?')
      .run(ts, id);
    if (info.changes === 0) throw new DomainError('Data pengepul tidak ditemukan.', 404);
    res.json({ message: 'Data pengepul berhasil dipulihkan.' });
  } catch (err) {
    next(err);
  }
});
