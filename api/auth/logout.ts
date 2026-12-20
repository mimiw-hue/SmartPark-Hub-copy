import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  isSecureRequest,
  serializeClearedAdminSessionCookie,
} from '../../server/adminAuth.js';

interface AuthRequest extends IncomingMessage {}

interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default function logoutHandler(req: AuthRequest, res: AuthResponse): void {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }

  res.setHeader('Set-Cookie', serializeClearedAdminSessionCookie(isSecureRequest(req.headers)));
  res.status(200).json({ authenticated: false });
}
