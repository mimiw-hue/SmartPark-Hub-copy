import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminSessionUser } from '../server/adminAuth.js';
import {
  getParkingState,
  getSupabaseConfig,
  insertActive,
  type ActiveParkingRow,
} from './_parkingSupabase.js';

interface AuthRequest extends IncomingMessage { body?: unknown }
interface AuthResponse extends ServerResponse {
  status: (code: number) => AuthResponse;
  json: (body: unknown) => AuthResponse;
}

export default async function checkInHandler(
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

  const body = req.body as Partial<ActiveParkingRow> | undefined;
  const item: ActiveParkingRow = {
    ticketId: String(body?.ticketId || '').trim(),
    plateNumber: String(body?.plateNumber || '').trim().toUpperCase(),
    vehicleType: body?.vehicleType === 'Motor' ? 'Motor' : 'Mobil',
    slotId: String(body?.slotId || '').trim().toUpperCase(),
    ownerName: String(body?.ownerName || '-').trim() || '-',
    entryTime: body?.entryTime || new Date().toISOString(),
  };

  if (!item.ticketId || !item.plateNumber || !item.slotId) {
    res.status(400).json({ error: 'Data check-in tidak lengkap.' });
    return;
  }

  try {
    const state = await getParkingState(config);
    if (state.activeParkings.some((row) => row.slotId === item.slotId)) {
      res.status(409).json({ error: `Slot ${item.slotId} sudah terisi oleh kendaraan lain.` });
      return;
    }
    if (state.activeParkings.some((row) => row.plateNumber === item.plateNumber)) {
      res.status(409).json({ error: `Kendaraan dengan plat ${item.plateNumber} sudah berada di dalam area parkir.` });
      return;
    }
    await insertActive(config, item);
    res.status(200).json({ success: true, message: 'Check-in berhasil disimpan.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan check-in.' });
  }
}
