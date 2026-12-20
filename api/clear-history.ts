import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminSessionRole } from '../server/adminAuth.js';
import { clearHistory, getSupabaseConfig } from './_parkingSupabase.js';

interface AuthRequest extends IncomingMessage {}
interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default async function clearHistoryHandler(
  req: AuthRequest,
  res: AuthResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }
  if (getAdminSessionRole(req.headers.cookie) !== 'admin') {
    res.status(403).json({ error: 'Fitur ini hanya tersedia untuk Administrator.' });
    return;
  }

  const config = getSupabaseConfig();
  if (!config) {
    res.status(503).json({ error: 'Database bersama Supabase belum dikonfigurasi.' });
    return;
  }

  try {
    await clearHistory(config);
    res.status(200).json({ success: true, message: 'Riwayat transaksi telah dihapus.' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Gagal menghapus riwayat transaksi.',
    });
  }
}
