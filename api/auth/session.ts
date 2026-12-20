import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getAdminSessionRole,
  getAdminSessionUser,
  isAdminAuthConfigured,
} from '../../server/adminAuth.js';

interface AuthRequest extends IncomingMessage {}

interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default function sessionHandler(req: AuthRequest, res: AuthResponse): void {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }

  const username = getAdminSessionUser(req.headers.cookie);
  const role = getAdminSessionRole(req.headers.cookie);
  res.status(200).json({
    configured: isAdminAuthConfigured(),
    authenticated: username !== null,
    username,
    role,
  });
}
