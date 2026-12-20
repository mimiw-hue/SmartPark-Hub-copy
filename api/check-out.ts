import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminSessionUser } from '../server/adminAuth.js';
import {
  deleteActive,
  getSupabaseConfig,
  insertHistory,
  type ParkingHistoryRow,
} from './_parkingSupabase.js';

interface AuthRequest extends IncomingMessage { body?: unknown }
interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default async function checkOutHandler(
  req: AuthRequest,
  res: AuthResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metode permintaan tidak didukung.' });
    return;
  }
  if (!getAdminSessionUser(req.headers.cookie)) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau telah berakhir.' });
    return;
  }

  const config = getSupabaseConfig();
  if (!config) {
    res.status(503).json({ error: 'Database bersama Supabase belum dikonfigurasi.' });
    return;
  }

  const body = req.body as {
    ticketId?: string;
    exitTime?: string;
    durationMinutes?: number;
    totalCost?: number;
  } | undefined;
  const ticketId = String(body?.ticketId || '').trim();
  if (!ticketId) {
    res.status(400).json({ error: 'Ticket ID tidak boleh kosong.' });
    return;
  }

  try {
    const removed = await deleteActive(config, ticketId);
    if (removed.length === 0) {
      res.status(404).json({ error: `Sesi parkir aktif tidak ditemukan untuk tiket: ${ticketId}.` });
      return;
    }

    const session = removed[0];
    const history: ParkingHistoryRow = {
      ...session,
      exitTime: body?.exitTime || new Date().toISOString(),
      durationMinutes: Math.max(1, Math.round(Number(body?.durationMinutes) || 1)),
      totalCost: Math.max(0, Math.round(Number(body?.totalCost) || 0)),
    };
    await insertHistory(config, history);
    res.status(200).json({ success: true, message: 'Checkout berhasil disimpan.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan checkout.' });
  }
}
