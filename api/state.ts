import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminSessionUser } from '../server/adminAuth.js';
import {
  getParkingState,
  getSupabaseConfig,
  getSupabaseConfigFormat,
} from './_parkingSupabase.js';

interface AuthRequest extends IncomingMessage {}
interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default async function stateHandler(
  req: AuthRequest,
  res: AuthResponse
): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }
  if (!getAdminSessionUser(req.headers.cookie)) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau telah berakhir.' });
    return;
  }

  const config = getSupabaseConfig();
  if (!config) {
    res.status(503).json({
      error: 'Database bersama Supabase belum dikonfigurasi.',
      supabaseUrlPresent: Boolean(process.env.SUPABASE_URL),
      supabaseKeyPresent: Boolean(process.env.SUPABASE_KEY),
      supabaseFormat: getSupabaseConfigFormat(),
    });
    return;
  }

  try {
    res.status(200).json(await getParkingState(config));
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Gagal memuat data parkir bersama.',
    });
  }
}
