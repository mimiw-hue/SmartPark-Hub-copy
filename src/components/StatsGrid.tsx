import React from 'react';
import { Banknote, CarFront, Clock, ParkingSquare } from 'lucide-react';
import type { ActiveParking, ParkingHistoryItem } from '../types';
import { formatRupiah, SLOTS_CONFIG } from '../utils/parking';

interface StatsGridProps {
  activeParkings: ActiveParking[];
  parkingHistory: ParkingHistoryItem[];
}

export const StatsGrid: React.FC<StatsGridProps> = ({ activeParkings, parkingHistory }) => {
  const totalCapacity = SLOTS_CONFIG.Mobil.length + SLOTS_CONFIG.Motor.length;
  const activeCount = activeParkings.length;
  const availableCount = totalCapacity - activeCount;

  const activeMobil = activeParkings.filter((p) => p.vehicleType === 'Mobil').length;
  const activeMotor = activeParkings.filter((p) => p.vehicleType === 'Motor').length;
  const freeMobil = SLOTS_CONFIG.Mobil.length - activeMobil;
  const freeMotor = SLOTS_CONFIG.Motor.length - activeMotor;

  const earningsSum = parkingHistory.reduce((sum, h) => sum + h.totalCost, 0);
  const occupancyPercentage = totalCapacity > 0 ? Math.round((activeCount / totalCapacity) * 100) : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-400">Kendaraan Aktif</span>
          <CarFront className="w-4 h-4 text-teal-400" />
        </div>
        <div className="text-3xl font-bold font-mono tabular-nums text-slate-100">{activeCount}</div>
        <div className="text-xs text-slate-400 mt-1.5">
          {activeMobil} Mobil · {activeMotor} Motor di dalam area
        </div>
      </div>

      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-400">Slot Tersedia</span>
          <ParkingSquare className="w-4 h-4 text-indigo-400" />
        </div>
        <div className="text-3xl font-bold font-mono tabular-nums text-slate-100">{availableCount}</div>
        <div className="text-xs text-slate-400 mt-1.5 tabular-nums">
          {freeMobil} Mobil · {freeMotor} Motor kosong
        </div>
      </div>

      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-400">Total Pendapatan</span>
          <Banknote className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="text-3xl font-bold font-mono tabular-nums text-emerald-400">
          {formatRupiah(earningsSum)}
        </div>
        <div className="text-xs text-slate-400 mt-1.5 tabular-nums">
          Dari {parkingHistory.length} transaksi selesai
        </div>
      </div>

      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-400">Tingkat Okupansi</span>
          <Clock className="w-4 h-4 text-amber-400" />
        </div>
        <div className="text-3xl font-bold font-mono tabular-nums text-slate-100">
          {occupancyPercentage}%
        </div>
        <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
          <div
            className="h-full bg-teal-400 rounded-full transition-all duration-300"
            style={{ width: `${occupancyPercentage}%` }}
          />
        </div>
      </div>
    </div>
  );
};
