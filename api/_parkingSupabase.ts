interface SupabaseConfig {
  url: string;
  key: string;
}

export interface ParkingState {
  activeParkings: ActiveParkingRow[];
  parkingHistory: ParkingHistoryRow[];
}

export interface ActiveParkingRow {
  ticketId: string;
  plateNumber: string;
  vehicleType: 'Mobil' | 'Motor';
  slotId: string;
  ownerName: string;
  entryTime: string;
}

export interface ParkingHistoryRow extends ActiveParkingRow {
  exitTime: string;
  durationMinutes: number;
  totalCost: number;
}

export function getSupabaseConfigFormat(): { urlFormat: boolean; keyFormat: boolean } {
  return {
    urlFormat: /^https?:\/\//i.test(process.env.SUPABASE_URL?.trim() || ''),
    keyFormat: /^https?:\/\//i.test(process.env.SUPABASE_KEY?.trim() || ''),
  };
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const urlCandidate = process.env.SUPABASE_URL?.trim();
  const keyCandidate = process.env.SUPABASE_KEY?.trim();
  const url =
    urlCandidate && /^https?:\/\//i.test(urlCandidate)
      ? urlCandidate
      : keyCandidate && /^https?:\/\//i.test(keyCandidate)
        ? keyCandidate
        : undefined;
  const key =
    urlCandidate && !/^https?:\/\//i.test(urlCandidate)
      ? urlCandidate
      : keyCandidate && !/^https?:\/\//i.test(keyCandidate)
        ? keyCandidate
        : undefined;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

async function supabaseRequest(
  config: SupabaseConfig,
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  return { ok: response.ok, status: response.status, body };
}

function supabaseError(result: { status: number; body: unknown }): Error {
  const body = result.body as { message?: string; details?: string } | undefined;
  const message =
    body?.message ||
    body?.details ||
    `Supabase request failed (${result.status}).`;
  return new Error(message);
}

export async function getParkingState(config: SupabaseConfig): Promise<ParkingState> {
  const [activeResult, historyResult] = await Promise.all([
    supabaseRequest(config, 'parkir_aktif?select=*'),
    supabaseRequest(config, 'riwayat_parkir?select=*'),
  ]);

  if (!activeResult.ok) throw supabaseError(activeResult);
  if (!historyResult.ok) throw supabaseError(historyResult);

  return {
    activeParkings: (activeResult.body as ActiveParkingRow[]) || [],
    parkingHistory: (historyResult.body as ParkingHistoryRow[]) || [],
  };
}

export async function insertActive(config: SupabaseConfig, item: ActiveParkingRow): Promise<void> {
  const result = await supabaseRequest(config, 'parkir_aktif', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(item),
  });
  if (!result.ok) throw supabaseError(result);
}

export async function deleteActive(config: SupabaseConfig, ticketId: string): Promise<ActiveParkingRow[]> {
  const result = await supabaseRequest(
    config,
    `parkir_aktif?ticketId=eq.${encodeURIComponent(ticketId)}&select=*`,
    { method: 'DELETE', headers: { Prefer: 'return=representation' } }
  );
  if (!result.ok) throw supabaseError(result);
  return (result.body as ActiveParkingRow[]) || [];
}

export async function insertHistory(
  config: SupabaseConfig,
  item: ParkingHistoryRow
): Promise<void> {
  const result = await supabaseRequest(config, 'riwayat_parkir', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(item),
  });
  if (!result.ok) throw supabaseError(result);
}

export async function clearHistory(config: SupabaseConfig): Promise<void> {
  const result = await supabaseRequest(config, 'riwayat_parkir?ticketId=neq.', {
    method: 'DELETE',
  });
  if (!result.ok) throw supabaseError(result);
}
