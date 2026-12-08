import React from 'react';
import type { ActiveParking, VehicleType } from '../types';
import { SLOTS_CONFIG } from '../utils/parking';

interface QuickSlotMapProps {
  activeParkings: ActiveParking[];
  onSelectFreeSlot: (slotId: string, type: VehicleType) => void;
  onSelectOccupiedSlot: (session: ActiveParking) => void;
  onViewFullMap: () => void;
}

export const QuickSlotMap: React.FC<QuickSlotMapProps> = ({
  activeParkings,
  onSelectFreeSlot,
  onSelectOccupiedSlot,
  onViewFullMap,
}) => {
  const allSlots = [...SLOTS_CONFIG.Mobil, ...SLOTS_CONFIG.Motor];

  return (
    <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6 flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-3">
        <h2 className="text-lg font-semibold text-slate-100">Peta Slot Parkir Cepat</h2>
        <button
          type="button"
          onClick={onViewFullMap}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Lihat Peta Penuh
        </button>
      </div>

      <div className="flex items-center gap-4 text-xs text-slate-400 mb-4">
        <span>Hijau: Tersedia</span>
        <span aria-hidden="true">·</span>
        <span>Merah: Terisi (Klik untuk Checkout)</span>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
        {allSlots.map((slotId) => {
          const type: VehicleType = slotId.startsWith('A') ? 'Mobil' : 'Motor';
          const occupied = activeParkings.find((p) => p.slotId === slotId);

          return (
            <button
              key={slotId}
              type="button"
              onClick={() => (occupied ? onSelectOccupiedSlot(occupied) : onSelectFreeSlot(slotId, type))}
              title={occupied ? `${slotId} - ${occupied.plateNumber}` : `${slotId} - Kosong (${type})`}
              className={`h-14 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                occupied
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-300 hover:bg-rose-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <span className="text-sm font-bold font-mono tabular-nums">{slotId}</span>
              <span className="text-[10px] uppercase tracking-wide opacity-80">
                {occupied ? 'Terisi' : type}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface FullSlotMapProps {
  activeParkings: ActiveParking[];
  onSelectFreeSlot: (slotId: string, type: VehicleType) => void;
  onSelectOccupiedSlot: (session: ActiveParking) => void;
}

export const FullSlotMap: React.FC<FullSlotMapProps> = ({
  activeParkings,
  onSelectFreeSlot,
  onSelectOccupiedSlot,
}) => {
  const renderArea = (title: string, slots: string[], type: VehicleType) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        <span className="text-xs text-slate-400 font-mono tabular-nums">
          {slots.filter((s) => !activeParkings.some((p) => p.slotId === s)).length} / {slots.length} tersedia
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
        {slots.map((slotId) => {
          const occupied = activeParkings.find((p) => p.slotId === slotId);
          return (
            <button
              key={slotId}
              type="button"
              onClick={() => (occupied ? onSelectOccupiedSlot(occupied) : onSelectFreeSlot(slotId, type))}
              className={`h-20 rounded-xl border p-2 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                occupied
                  ? 'bg-rose-500/10 border-rose-500/40 text-rose-300 hover:bg-rose-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <span className="text-lg font-bold font-mono tabular-nums">{slotId}</span>
              <span className="text-xs font-mono mt-1 truncate max-w-full px-1">
                {occupied ? occupied.plateNumber : 'KOSONG'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Peta Area Parkir Interaktif</h2>
          <p className="text-sm text-slate-400">
            Klik slot terisi untuk checkout, atau klik slot kosong untuk langsung check-in.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-300 shrink-0">
          <span className="text-emerald-400 font-medium">Hijau: Tersedia</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-rose-400 font-medium">Merah: Terisi</span>
        </div>
      </div>

      {renderArea('Area A — Khusus Mobil (Rp 5.000 / jam)', SLOTS_CONFIG.Mobil, 'Mobil')}
      {renderArea('Area B — Khusus Motor (Rp 2.000 / jam)', SLOTS_CONFIG.Motor, 'Motor')}
    </div>
  );
};
