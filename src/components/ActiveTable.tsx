import React, { useEffect, useState } from 'react';
import { QrCode, Search } from 'lucide-react';
import type { ActiveParking } from '../types';
import { formatDateString, formatDuration } from '../utils/parking';

interface ActiveTableProps {
  activeParkings: ActiveParking[];
  onCheckout: (session: ActiveParking) => void;
  onScannerMatch: (session: ActiveParking) => void;
}

export const ActiveTable: React.FC<ActiveTableProps> = ({
  activeParkings,
  onCheckout,
  onScannerMatch,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scannerInput, setScannerInput] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  const handleScannerChange = (val: string) => {
    const upper = val.toUpperCase();
    setScannerInput(upper);
    const trimmed = upper.trim();
    if (!trimmed) return;

    const cleanQuery = trimmed.replace(/\s+/g, '');
    const found = activeParkings.find(
      (p) =>
        p.ticketId.toUpperCase() === trimmed ||
        p.plateNumber.replace(/\s+/g, '').toUpperCase() === cleanQuery
    );

    if (found) {
      setScannerInput('');
      onScannerMatch(found);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = activeParkings.filter((p) => {
    if (!q) return true;
    return (
      p.plateNumber.toLowerCase().includes(q) ||
      p.slotId.toLowerCase().includes(q) ||
      p.ownerName.toLowerCase().includes(q) ||
      p.ticketId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <h2 className="text-lg font-semibold text-slate-100">Daftar Kendaraan Parkir Aktif</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-indigo-500/40 focus-within:border-indigo-400">
            <QrCode className="w-4 h-4 text-indigo-400 shrink-0" />
            <input
              type="text"
              value={scannerInput}
              onChange={(e) => handleScannerChange(e.target.value)}
              placeholder="Scan Tiket (ID / Plat)..."
              className="bg-transparent text-sm text-slate-100 font-mono uppercase placeholder:text-slate-500 placeholder:normal-case focus:outline-none w-48"
            />
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus-within:border-teal-400">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Plat / Slot / Nama..."
              className="bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none w-52"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400">
              <th className="py-3 px-3">Tiket</th>
              <th className="py-3 px-3">Nomor Polisi</th>
              <th className="py-3 px-3">Jenis</th>
              <th className="py-3 px-3">Slot</th>
              <th className="py-3 px-3">Nama Pengendara</th>
              <th className="py-3 px-3">Waktu Masuk</th>
              <th className="py-3 px-3">Durasi</th>
              <th className="py-3 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  {activeParkings.length === 0
                    ? 'Belum ada kendaraan parkir aktif saat ini.'
                    : 'Tidak ada kendaraan yang sesuai dengan pencarian.'}
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const entryMs = new Date(p.entryTime).getTime();
                const diffMins = Math.max(1, Math.floor((nowTick - entryMs) / 60000));
                return (
                  <tr key={p.ticketId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-3 font-mono text-xs text-slate-400 tabular-nums">
                      {p.ticketId}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-100 tabular-nums">
                      {p.plateNumber}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          p.vehicleType === 'Mobil'
                            ? 'text-teal-300 font-medium'
                            : 'text-indigo-300 font-medium'
                        }
                      >
                        {p.vehicleType}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-200 tabular-nums">
                      {p.slotId}
                    </td>
                    <td className="py-3 px-3 text-slate-300">{p.ownerName}</td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-400 tabular-nums">
                      {formatDateString(p.entryTime)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-300 tabular-nums">
                      {formatDuration(diffMins)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onCheckout(p)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Checkout
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
