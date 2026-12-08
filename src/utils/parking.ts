import type { VehicleType } from '../types';

export const TARIFFS: Record<VehicleType, number> = {
  Mobil: 5000,
  Motor: 2000,
};

export const SLOTS_CONFIG: Record<VehicleType, string[]> = {
  Mobil: Array.from({ length: 12 }, (_, i) => `A${i + 1}`),
  Motor: Array.from({ length: 18 }, (_, i) => `B${i + 1}`),
};

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatDateString(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(totalMins: number): string {
  const safeMins = Math.max(1, Math.floor(totalMins));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs} jam`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins} menit`);
  return parts.join(' ');
}

export function calculateParkingFee(entryTimeIso: string, vehicleType: VehicleType) {
  const inTime = new Date(entryTimeIso);
  const outTime = new Date();
  const diffMs = Math.max(0, outTime.getTime() - inTime.getTime());
  const diffMins = Math.max(1, Math.floor(diffMs / 60000));
  const hoursCharged = Math.max(1, Math.ceil(diffMins / 60));
  const totalCost = hoursCharged * TARIFFS[vehicleType];
  return {
    durationMinutes: diffMins,
    hoursCharged,
    totalCost,
    exitTime: outTime.toISOString(),
  };
}

export function normalizeIndonesianPlate(rawInput: string): string | null {
  const raw = rawInput.trim().toUpperCase();
  const plateRegex = /^[A-Z]{1,2}\s\d{1,4}\s[A-Z]{1,3}$/;
  if (plateRegex.test(raw)) return raw;

  const compact = raw.replace(/\s+/g, '');
  const autoFormatted = compact.replace(/^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/, '$1 $2 $3');
  if (plateRegex.test(autoFormatted)) return autoFormatted;

  return null;
}
