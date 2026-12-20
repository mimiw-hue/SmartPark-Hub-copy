import 'dotenv/config';
import express from 'express';
import path from 'path';
import {
  createAdminSessionToken,
  getAdminSessionRole,
  getAdminSessionUser,
  getAuthRole,
  isAdminAuthConfigured,
  isSecureRequest,
  serializeAdminSessionCookie,
  serializeClearedAdminSessionCookie,
  verifyAdminCredentials,
} from './server/adminAuth';
import { dbManager } from './server/dbManager';
import { generateFixedApiPhp, generatePhpMyAdminSql } from './src/utils/phpmyadminBundle';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  await dbManager.initFromEnv();

  app.get('/api/auth/session', (req, res) => {
    const username = getAdminSessionUser(req.headers.cookie);
    const role = getAdminSessionRole(req.headers.cookie);
    res.json({
      configured: isAdminAuthConfigured(),
      authenticated: username !== null,
      username,
      role,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!isAdminAuthConfigured()) {
      res.status(503).json({ error: 'Autentikasi admin belum dikonfigurasi di server.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : undefined;
    if (!verifyAdminCredentials(username, password)) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    const role = getAuthRole(username, password);
    if (!role) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    const token = createAdminSessionToken(username, role);
    res.setHeader('Set-Cookie', serializeAdminSessionCookie(token, isSecureRequest(req.headers)));
    res.json({ authenticated: true, username, role });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', serializeClearedAdminSessionCookie(isSecureRequest(req.headers)));
    res.json({ authenticated: false });
  });

  app.use('/api', (req, res, next) => {
    if (getAdminSessionUser(req.headers.cookie)) {
      next();
      return;
    }
    res.status(401).json({ error: 'Sesi admin tidak valid atau telah berakhir.' });
  });

  app.use(['/api/clear-history', '/api/db', '/api/export'], (req, res, next) => {
    if (getAdminSessionRole(req.headers.cookie) === 'admin') {
      next();
      return;
    }
    res.status(403).json({ error: 'Fitur ini hanya tersedia untuk Administrator.' });
  });

  // Parking State & Transactions API
  app.get('/api/state', async (_req, res) => {
    try {
      const state = await dbManager.getState();
      res.json(state);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat status parkir.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/check-in', async (req, res) => {
    try {
      await dbManager.checkIn(req.body || {});
      res.json({ success: true, message: 'Check-in berhasil disimpan.' });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 400;
      const message = err instanceof Error ? err.message : 'Gagal memproses check-in.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/check-out', async (req, res) => {
    try {
      await dbManager.checkOut(req.body || {});
      res.json({ success: true, message: 'Checkout berhasil disimpan.' });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 400;
      const message = err instanceof Error ? err.message : 'Gagal memproses checkout.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/clear-history', async (_req, res) => {
    try {
      await dbManager.clearHistory();
      res.json({ success: true, message: 'Riwayat transaksi telah dihapus.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghapus riwayat transaksi.';
      res.status(500).json({ error: message });
    }
  });

  // MySQL / phpMyAdmin Connector API
  app.get('/api/db/status', async (_req, res) => {
    try {
      const status = await dbManager.getStatus();
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memeriksa status database.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/db/test', async (req, res) => {
    try {
      const result = await dbManager.testConnection(req.body || {});
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Tes koneksi MySQL gagal.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/db/connect', async (req, res) => {
    try {
      const status = await dbManager.connect(req.body || {});
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghubungkan ke MySQL.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/db/disconnect', async (_req, res) => {
    try {
      const status = await dbManager.disconnect();
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memutus koneksi MySQL.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/db/init-schema', async (_req, res) => {
    try {
      const status = await dbManager.initSchemaOnActivePool();
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal membuat tabel database.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/db/sync-to-mysql', async (_req, res) => {
    try {
      const result = await dbManager.syncLocalToMysql();
      res.json({ success: true, ...result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal sinkronisasi data lokal ke MySQL.';
      res.status(400).json({ error: message });
    }
  });

  // Downloadable phpMyAdmin SQL & Fixed api.php exports
  app.get('/api/export/sql', (req, res) => {
    const dbName = typeof req.query.database === 'string' ? req.query.database : 'db_parkir';
    const sqlContent = generatePhpMyAdminSql(dbName);
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="db_parkir.sql"');
    res.send(sqlContent);
  });

  app.get('/api/export/php', (req, res) => {
    const host = typeof req.query.host === 'string' ? req.query.host : 'localhost';
    const port = typeof req.query.port === 'string' ? Number(req.query.port) : 3306;
    const user = typeof req.query.user === 'string' ? req.query.user : 'root';
    const database = typeof req.query.database === 'string' ? req.query.database : 'db_parkir';
    const phpContent = generateFixedApiPhp({ host, port, user, database });
    res.setHeader('Content-Type', 'application/x-httpd-php; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="api.php"');
    res.send(phpContent);
  });

  // Vite dev middleware or production static files
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartPark Hub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
