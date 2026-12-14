import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { initializeSchema } from './server/db.ts';
import { authRouter } from './server/routes/auth.ts';
import { masterRouter } from './server/routes/master.ts';
import { mobileRouter } from './server/routes/mobile.ts';
import { transactionsRouter } from './server/routes/transactions.ts';
import { mobileCorsMiddleware } from './server/security.ts';
import { seedOperationalDataIfEmpty } from './server/seed.ts';
import { DomainError } from './server/services/ledger.ts';

async function startServer(): Promise<void> {
  initializeSchema();
  seedOperationalDataIfEmpty();

  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', mobileCorsMiddleware);

  // Health & API discovery for mobile clients
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'Bank Sampah Digital API',
      version: 'v1',
      database: 'sqlite',
    });
  });

  // Mount v1 REST API routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/mobile', mobileRouter);
  app.use('/api/v1', masterRouter);
  app.use('/api/v1', transactionsRouter);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Centralized JSON error handler (safe, no stack trace leakage)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      res.status(400).json({
        error: firstIssue?.message || 'Input tidak valid.',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }

    if (err instanceof DomainError) {
      res.status(err.status).json({ error: err.message });
      return;
    }

    if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: 'Data dengan kode/identitas tersebut sudah digunakan.' });
      return;
    }

    if (err instanceof Error && err.message.includes('FOREIGN KEY constraint failed')) {
      res.status(400).json({ error: 'Referensi data terkait tidak valid.' });
      return;
    }

    console.error('[API Error]', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  });

  // Monolithic frontend mounting (Vite in dev, static dist in prod)
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Frontend build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bank Sampah Digital monolithic server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
