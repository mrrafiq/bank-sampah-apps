import { db, nowIso } from '../db.ts';

export class DomainError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.name = 'DomainError';
    this.status = status;
  }
}

/**
 * LedgerService — Atomic financial balance mutations for Bank Sampah members.
 * Must be invoked inside an active SQLite transaction or runs its own transaction.
 */
export const LedgerService = {
  credit(memberId: number, amount: number, referenceCode: string, description: string): void {
    const cleanAmount = Math.round(amount * 100) / 100;
    if (cleanAmount <= 0) return;

    const run = () => {
      const member = db
        .prepare('SELECT id, name, balance FROM members WHERE id = ?')
        .get(memberId) as { id: number; name: string; balance: number } | undefined;

      if (!member) {
        throw new DomainError('Anggota tidak ditemukan.', 404);
      }

      const balanceBefore = Number(member.balance) || 0;
      const balanceAfter = Math.round((balanceBefore + cleanAmount) * 100) / 100;
      const ts = nowIso();

      db.prepare(
        `INSERT INTO balance_mutations
          (member_id, type, reference_code, description, amount, balance_before, balance_after, created_at, updated_at)
         VALUES (?, 'credit', ?, ?, ?, ?, ?, ?, ?)`
      ).run(member.id, referenceCode, description, cleanAmount, balanceBefore, balanceAfter, ts, ts);

      db.prepare('UPDATE members SET balance = ?, updated_at = ? WHERE id = ?').run(
        balanceAfter,
        ts,
        member.id
      );
    };

    if (db.inTransaction) {
      run();
    } else {
      db.transaction(run).immediate();
    }
  },

  debit(memberId: number, amount: number, referenceCode: string, description: string): void {
    const cleanAmount = Math.round(amount * 100) / 100;
    if (cleanAmount <= 0) return;

    const run = () => {
      const member = db
        .prepare('SELECT id, name, balance FROM members WHERE id = ?')
        .get(memberId) as { id: number; name: string; balance: number } | undefined;

      if (!member) {
        throw new DomainError('Anggota tidak ditemukan.', 404);
      }

      const balanceBefore = Number(member.balance) || 0;
      if (balanceBefore + 1e-9 < cleanAmount) {
        const formatted = new Intl.NumberFormat('id-ID').format(balanceBefore);
        throw new DomainError(
          `Saldo anggota ${member.name} tidak mencukupi. Saldo saat ini: Rp ${formatted}`,
          422
        );
      }

      const balanceAfter = Math.max(0, Math.round((balanceBefore - cleanAmount) * 100) / 100);
      const ts = nowIso();

      db.prepare(
        `INSERT INTO balance_mutations
          (member_id, type, reference_code, description, amount, balance_before, balance_after, created_at, updated_at)
         VALUES (?, 'debit', ?, ?, ?, ?, ?, ?, ?)`
      ).run(member.id, referenceCode, description, cleanAmount, balanceBefore, balanceAfter, ts, ts);

      db.prepare('UPDATE members SET balance = ?, updated_at = ? WHERE id = ?').run(
        balanceAfter,
        ts,
        member.id
      );
    };

    if (db.inTransaction) {
      run();
    } else {
      db.transaction(run).immediate();
    }
  },
};
