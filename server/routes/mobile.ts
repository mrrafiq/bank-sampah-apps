import { Router } from 'express';
import { db } from '../db.ts';
import { type AuthedRequest, requireMember } from '../security.ts';

export const mobileRouter = Router();

/**
 * Public read-only endpoint for mobile apps to display current waste buying prices.
 */
mobileRouter.get('/catalogs', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.waste_category_id, wc.name as category_name, c.name, c.unit, c.price_per_unit
       FROM waste_catalogs c
       JOIN waste_categories wc ON wc.id = c.waste_category_id
       WHERE c.deleted_at IS NULL AND wc.deleted_at IS NULL
       ORDER BY wc.name ASC, c.name ASC`
    )
    .all();

  res.json({ data: rows });
});

/**
 * Authenticated member profile & live balance (strictly scoped to req.auth.sub).
 */
mobileRouter.get('/profile', requireMember, (req: AuthedRequest, res) => {
  const memberId = req.auth!.sub;
  const member = db
    .prepare(
      `SELECT id, member_code, name, phone, address, balance, created_at
       FROM members
       WHERE id = ? AND deleted_at IS NULL`
    )
    .get(memberId);

  if (!member) {
    res.status(404).json({ error: 'Profil anggota tidak ditemukan.' });
    return;
  }

  const summary = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM deposits WHERE member_id = ? AND deleted_at IS NULL) as deposits_count,
        (SELECT COALESCE(SUM(total_amount), 0) FROM deposits WHERE member_id = ? AND deleted_at IS NULL) as total_deposited,
        (SELECT COALESCE(SUM(amount), 0) FROM withdrawals WHERE member_id = ? AND deleted_at IS NULL) as total_withdrawn`
    )
    .get(memberId, memberId, memberId);

  res.json({ data: member, summary });
});

/**
 * Authenticated member's Buku Tabungan (balance mutation ledger).
 */
mobileRouter.get('/mutations', requireMember, (req: AuthedRequest, res) => {
  const memberId = req.auth!.sub;
  const rows = db
    .prepare(
      `SELECT id, type, reference_code, description, amount, balance_before, balance_after, created_at
       FROM balance_mutations
       WHERE member_id = ? AND deleted_at IS NULL
       ORDER BY id DESC
       LIMIT 100`
    )
    .all(memberId);

  res.json({ data: rows });
});

/**
 * Authenticated member's deposit history with items.
 */
mobileRouter.get('/deposits', requireMember, (req: AuthedRequest, res) => {
  const memberId = req.auth!.sub;
  const deposits = db
    .prepare(
      `SELECT id, transaction_code, deposit_date, total_amount, notes, created_at
       FROM deposits
       WHERE member_id = ? AND deleted_at IS NULL
       ORDER BY id DESC
       LIMIT 50`
    )
    .all(memberId) as Array<{ id: number } & Record<string, unknown>>;

  const getItems = db.prepare(
    `SELECT di.id, c.name as catalog_name, c.unit, di.weight, di.price_per_unit, di.subtotal
     FROM deposit_items di
     JOIN waste_catalogs c ON c.id = di.waste_catalog_id
     WHERE di.deposit_id = ? AND di.deleted_at IS NULL`
  );

  const enriched = deposits.map((dep) => ({
    ...dep,
    items: getItems.all(dep.id),
  }));

  res.json({ data: enriched });
});

/**
 * Authenticated member's withdrawal history.
 */
mobileRouter.get('/withdrawals', requireMember, (req: AuthedRequest, res) => {
  const memberId = req.auth!.sub;
  const rows = db
    .prepare(
      `SELECT id, withdrawal_code, withdrawal_date, amount, payment_method, notes, created_at
       FROM withdrawals
       WHERE member_id = ? AND deleted_at IS NULL
       ORDER BY id DESC
       LIMIT 50`
    )
    .all(memberId);

  res.json({ data: rows });
});
