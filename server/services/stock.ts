import { db, formatDateTimeCode, nowIso } from '../db.ts';
import { DomainError } from './ledger.ts';

/**
 * StockService — Atomic warehouse stock mutations for waste catalog items.
 */
export const StockService = {
  stockIn(catalogId: number, quantity: number, referenceCode: string, description: string): void {
    const cleanQty = Math.round(quantity * 100) / 100;
    if (cleanQty <= 0) return;

    const run = () => {
      const catalog = db
        .prepare('SELECT id, name, unit, stock FROM waste_catalogs WHERE id = ?')
        .get(catalogId) as { id: number; name: string; unit: string; stock: number } | undefined;

      if (!catalog) {
        throw new DomainError('Item katalog sampah tidak ditemukan.', 404);
      }

      const stockBefore = Number(catalog.stock) || 0;
      const stockAfter = Math.round((stockBefore + cleanQty) * 100) / 100;
      const ts = nowIso();

      db.prepare(
        `INSERT INTO stock_mutations
          (waste_catalog_id, type, reference_code, description, quantity, stock_before, stock_after, created_at, updated_at)
         VALUES (?, 'in', ?, ?, ?, ?, ?, ?, ?)`
      ).run(catalog.id, referenceCode, description, cleanQty, stockBefore, stockAfter, ts, ts);

      db.prepare('UPDATE waste_catalogs SET stock = ?, updated_at = ? WHERE id = ?').run(
        stockAfter,
        ts,
        catalog.id
      );
    };

    if (db.inTransaction) {
      run();
    } else {
      db.transaction(run).immediate();
    }
  },

  stockOut(catalogId: number, quantity: number, referenceCode: string, description: string): void {
    const cleanQty = Math.round(quantity * 100) / 100;
    if (cleanQty <= 0) return;

    const run = () => {
      const catalog = db
        .prepare('SELECT id, name, unit, stock FROM waste_catalogs WHERE id = ?')
        .get(catalogId) as { id: number; name: string; unit: string; stock: number } | undefined;

      if (!catalog) {
        throw new DomainError('Item katalog sampah tidak ditemukan.', 404);
      }

      const stockBefore = Number(catalog.stock) || 0;
      if (stockBefore + 1e-9 < cleanQty) {
        throw new DomainError(
          `Stok ${catalog.name} tidak mencukupi. Stok tersedia: ${stockBefore.toFixed(2)} ${catalog.unit}`,
          422
        );
      }

      const stockAfter = Math.max(0, Math.round((stockBefore - cleanQty) * 100) / 100);
      const ts = nowIso();

      db.prepare(
        `INSERT INTO stock_mutations
          (waste_catalog_id, type, reference_code, description, quantity, stock_before, stock_after, created_at, updated_at)
         VALUES (?, 'out', ?, ?, ?, ?, ?, ?, ?)`
      ).run(catalog.id, referenceCode, description, cleanQty, stockBefore, stockAfter, ts, ts);

      db.prepare('UPDATE waste_catalogs SET stock = ?, updated_at = ? WHERE id = ?').run(
        stockAfter,
        ts,
        catalog.id
      );
    };

    if (db.inTransaction) {
      run();
    } else {
      db.transaction(run).immediate();
    }
  },

  adjust(catalogId: number, actualStock: number, notes: string): { difference: number; referenceCode: string } {
    const cleanActual = Math.round(actualStock * 100) / 100;
    if (cleanActual < 0) {
      throw new DomainError('Stok fisik aktual tidak boleh bernilai negatif.', 422);
    }

    let result = { difference: 0, referenceCode: '' };

    const run = () => {
      const catalog = db
        .prepare('SELECT id, name, unit, stock FROM waste_catalogs WHERE id = ?')
        .get(catalogId) as { id: number; name: string; unit: string; stock: number } | undefined;

      if (!catalog) {
        throw new DomainError('Item katalog sampah tidak ditemukan.', 404);
      }

      const stockBefore = Number(catalog.stock) || 0;
      const difference = Math.round((cleanActual - stockBefore) * 100) / 100;
      if (difference === 0) {
        result = { difference: 0, referenceCode: '' };
        return;
      }

      const referenceCode = `OPN-${formatDateTimeCode()}`;
      const ts = nowIso();

      db.prepare(
        `INSERT INTO stock_mutations
          (waste_catalog_id, type, reference_code, description, quantity, stock_before, stock_after, created_at, updated_at)
         VALUES (?, 'adjustment', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        catalog.id,
        referenceCode,
        `Stock Opname: ${notes}`,
        difference,
        stockBefore,
        cleanActual,
        ts,
        ts
      );

      db.prepare('UPDATE waste_catalogs SET stock = ?, updated_at = ? WHERE id = ?').run(
        cleanActual,
        ts,
        catalog.id
      );

      result = { difference, referenceCode };
    };

    if (db.inTransaction) {
      run();
    } else {
      db.transaction(run).immediate();
    }

    return result;
  },
};
