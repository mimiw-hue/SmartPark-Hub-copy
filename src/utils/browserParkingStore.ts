import type { ActiveParking, ParkingHistoryItem, VehicleType } from '../types';

export interface BrowserParkingState {
  activeParkings: ActiveParking[];
  parkingHistory: ParkingHistoryItem[];
}

const STORAGE_KEY = 'smartpark-hub.parking-state.v1';

export class ApiUnavailableError extends Error {
  constructor() {
    super('API parkir tidak tersedia.');
    this.name = 'ApiUnavailableError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isVehicleType(value: unknown): value is VehicleType {
  return value === 'Mobil' || value === 'Motor';
}

function isActiveParking(value: unknown): value is ActiveParking {
  return (
    isRecord(value) &&
    typeof value.ticketId === 'string' &&
    typeof value.plateNumber === 'string' &&
    isVehicleType(value.vehicleType) &&
    typeof value.slotId === 'string' &&
    typeof value.ownerName === 'string' &&
    typeof value.entryTime === 'string'
  );
}

function isParkingHistoryItem(value: unknown): value is ParkingHistoryItem {
  return (
    isActiveParking(value) &&
    isRecord(value) &&
    typeof value.exitTime === 'string' &&
    typeof value.durationMinutes === 'number' &&
    typeof value.totalCost === 'number'
  );
}

export function parseParkingState(value: unknown): BrowserParkingState {
  if (
    !isRecord(value) ||
    !Array.isArray(value.activeParkings) ||
    !value.activeParkings.every(isActiveParking) ||
    !Array.isArray(value.parkingHistory) ||
    !value.parkingHistory.every(isParkingHistoryItem)
  ) {
    throw new Error('Format data parkir tidak valid.');
  }

  return {
    activeParkings: value.activeParkings,
    parkingHistory: value.parkingHistory,
  };
}

export async function requestApiJson(url: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiUnavailableError();
  }

  if (response.status === 404 || response.status === 405) {
    throw new ApiUnavailableError();
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ApiUnavailableError();
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiUnavailableError();
  }

  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === 'string'
        ? body.error
        : `Permintaan API gagal (${response.status}).`;
    throw new Error(message);
  }

  return body;
}

export function readBrowserParkingState(): BrowserParkingState {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) {
    return { activeParkings: [], parkingHistory: [] };
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('Data parkir lokal rusak dan tidak dapat dibaca.');
  }

  return parseParkingState(value);
}

export function writeBrowserParkingState(state: BrowserParkingState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
