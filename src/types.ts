export type VehicleType = 'Mobil' | 'Motor';

export interface ActiveParking {
  ticketId: string;
  plateNumber: string;
  vehicleType: VehicleType;
  slotId: string;
  ownerName: string;
  entryTime: string;
}

export interface ParkingHistoryItem {
  ticketId: string;
  plateNumber: string;
  vehicleType: VehicleType;
  slotId: string;
  ownerName: string;
  entryTime: string;
  exitTime: string;
  durationMinutes: number;
  totalCost: number;
}

export type StorageMode = 'mysql' | 'local';

export interface DbConnectionStatus {
  mode: StorageMode;
  connected: boolean;
  host: string;
  port: number;
  user: string;
  database: string;
  serverVersion?: string;
  latencyMs?: number;
  lastError?: string | null;
  tables?: {
    parkir_aktif: { exists: boolean; count: number };
    riwayat_parkir: { exists: boolean; count: number };
  };
  localCounts?: {
    active: number;
    history: number;
  };
  envConfigured: boolean;
}

export interface DbConfigInput {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export type NavTab = 'dashboard' | 'map' | 'history' | 'database';
