import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createAdminSessionToken,
  getAuthRole,
  isAdminAuthConfigured,
  isSecureRequest,
  serializeAdminSessionCookie,
  verifyAdminCredentials,
} from '../../server/adminAuth.js';

interface AuthRequest extends IncomingMessage {
  body?: unknown;
}

interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export default function loginHandler(req: AuthRequest, res: AuthResponse): void {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }

  if (!isAdminAuthConfigured()) {
    res.status(503).json({ error: 'Autentikasi admin belum dikonfigurasi di server.' });
    return;
  }

  const body = isRecord(req.body) ? req.body : {};
  if (!verifyAdminCredentials(body.username, body.password)) {
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const role = getAuthRole(username, body.password);
  if (!role) {
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }

  const token = createAdminSessionToken(username, role);
  res.setHeader('Set-Cookie', serializeAdminSessionCookie(token, isSecureRequest(req.headers)));
  res.status(200).json({ authenticated: true, username, role });
}
