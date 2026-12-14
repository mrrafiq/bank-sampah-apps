import { Router } from 'express';
import { z } from 'zod';
import { db, nowIso } from '../db.ts';
import {
  type AuthedRequest,
  hashSecret,
  requireAuth,
  signToken,
  timingSafeCompareString,
  verifySecret,
} from '../security.ts';

export const authRouter = Router();

function getEnvAdminConfig(): { email: string; password: string } | null {
  const pwd = process.env.ADMIN_PASSWORD?.trim();
  if (!pwd) return null;
  const email = process.env.ADMIN_EMAIL?.trim() || 'admin@banksampah.local';
  return { email, password: pwd };
}

function getAdminCount(): number {
  const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as {
    count: number;
  };
  return row.count;
}

authRouter.get('/status', (_req, res) => {
  const envAdmin = getEnvAdminConfig();
  const hasDbAdmin = getAdminCount() > 0;
  res.json({
    needsSetup: !envAdmin && !hasDbAdmin,
    envPasswordActive: Boolean(envAdmin),
    adminEmailHint: envAdmin ? envAdmin.email : undefined,
  });
});

const setupSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').max(160),
  password: z.string().min(8, 'Password minimal 8 karakter').max(128),
});

authRouter.post('/setup', (req, res, next) => {
  try {
    if (getEnvAdminConfig()) {
      res.status(409).json({
        error: 'Kredensial admin dikelola lewat environment variable ADMIN_PASSWORD.',
      });
      return;
    }

    const parsed = setupSchema.parse(req.body);
    const normalizedEmail = parsed.email.toLowerCase();
    const passwordHash = hashSecret(parsed.password);
    const ts = nowIso();

    const created = db
      .transaction(() => {
        const count = getAdminCount();
        if (count > 0) {
          return null;
        }
        const info = db
          .prepare(
            `INSERT INTO users (name, email, password_hash, role, created_at, updated_at)
             VALUES (?, ?, ?, 'admin', ?, ?)`
          )
          .run(parsed.name, normalizedEmail, passwordHash, ts, ts);
        return {
          id: Number(info.lastInsertRowid),
          name: parsed.name,
          email: normalizedEmail,
          role: 'admin' as const,
        };
      })
      .immediate();

    if (!created) {
      res.status(409).json({ error: 'Akun administrator sudah terdaftar. Silakan masuk.' });
      return;
    }

    const token = signToken({
      sub: created.id,
      role: 'admin',
      name: created.name,
      email: created.email,
    });

    res.status(201).json({
      token,
      tokenType: 'Bearer',
      user: created,
    });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

authRouter.post('/login', (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const normalizedEmail = parsed.email.toLowerCase();
    const envAdmin = getEnvAdminConfig();

    if (envAdmin) {
      const emailOk = timingSafeCompareString(normalizedEmail, envAdmin.email.toLowerCase());
      const passOk = timingSafeCompareString(parsed.password, envAdmin.password);
      if (!emailOk || !passOk) {
        res.status(401).json({ error: 'Email atau password administrator salah.' });
        return;
      }
      const token = signToken({
        sub: 0,
        role: 'admin',
        name: 'Administrator',
        email: envAdmin.email,
      });
      res.json({
        token,
        tokenType: 'Bearer',
        user: {
          id: 0,
          name: 'Administrator',
          email: envAdmin.email,
          role: 'admin',
        },
      });
      return;
    }

    const user = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE LOWER(email) = ?')
      .get(normalizedEmail) as
      | { id: number; name: string; email: string; password_hash: string; role: 'admin' }
      | undefined;

    if (!user || !verifySecret(parsed.password, user.password_hash)) {
      res.status(401).json({ error: 'Email atau password administrator salah.' });
      return;
    }

    const token = signToken({
      sub: user.id,
      role: 'admin',
      name: user.name,
      email: user.email,
    });

    res.json({
      token,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

const mobileLoginSchema = z.object({
  member_code: z.string().trim().min(3, 'Kode anggota wajib diisi').max(40),
  pin: z.string().min(4, 'PIN minimal 4 karakter').max(64),
});

authRouter.post('/mobile/login', (req, res, next) => {
  try {
    const parsed = mobileLoginSchema.parse(req.body);
    const member = db
      .prepare(
        `SELECT id, member_code, name, phone, address, balance, mobile_pin_hash
         FROM members
         WHERE UPPER(member_code) = UPPER(?) AND deleted_at IS NULL`
      )
      .get(parsed.member_code) as
      | {
          id: number;
          member_code: string;
          name: string;
          phone: string | null;
          address: string | null;
          balance: number;
          mobile_pin_hash: string | null;
        }
      | undefined;

    if (!member || !member.mobile_pin_hash || !verifySecret(parsed.pin, member.mobile_pin_hash)) {
      res.status(401).json({
        error: 'Kode anggota atau PIN mobile salah (atau akses mobile belum diaktifkan oleh admin).',
      });
      return;
    }

    const token = signToken({
      sub: member.id,
      role: 'member',
      name: member.name,
      memberCode: member.member_code,
    });

    res.json({
      token,
      tokenType: 'Bearer',
      member: {
        id: member.id,
        member_code: member.member_code,
        name: member.name,
        phone: member.phone,
        address: member.address,
        balance: Number(member.balance),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.auth });
});
