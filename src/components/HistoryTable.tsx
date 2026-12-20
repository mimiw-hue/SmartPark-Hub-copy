import React, { useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { ParkingHistoryItem } from '../types';
import { formatDateString, formatDuration, formatRupiah } from '../utils/parking';

interface HistoryTableProps {
  parkingHistory: ParkingHistoryItem[];
  onClearHistory: () => Promise<void>;
  canClear: boolean;
}

export const HistoryTable: React.FC<HistoryTableProps> = ({
  parkingHistory,
  onClearHistory,
  canClear,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const q = searchQuery.trim().toLowerCase();
  const sorted = [...parkingHistory].reverse().filter((h) => {
    if (!q) return true;
    return (
      h.plateNumber.toLowerCase().includes(q) ||
      h.slotId.toLowerCase().includes(q) ||
      h.ownerName.toLowerCase().includes(q) ||
      h.ticketId.toLowerCase().includes(q)
    );
  });

  const handleConfirmClear = async () => {
    setClearing(true);
    await onClearHistory();
    setClearing(false);
    setConfirmOpen(false);
  };

  return (
    <>
      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Riwayat Transaksi Selesai</h2>
            <p className="text-sm text-slate-400">
              Data log kendaraan keluar dan total pendapatan parkir.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus-within:border-teal-400">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Riwayat Plat / Slot..."
                className="bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none w-52"
              />
            </div>

            {canClear && <button
              type="button"
              disabled={parkingHistory.length === 0}
              onClick={() => setConfirmOpen(true)}
              className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-300 border border-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Riwayat
            </button>}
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
                <th className="py-3 px-3">Pengendara</th>
                <th className="py-3 px-3">Waktu Masuk</th>
                <th className="py-3 px-3">Waktu Keluar</th>
                <th className="py-3 px-3">Durasi</th>
                <th className="py-3 px-3 text-right">Total Biaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    {parkingHistory.length === 0
                      ? 'Belum ada riwayat transaksi selesai.'
                      : 'Tidak ada riwayat yang cocok dengan kata kunci pencarian.'}
                  </td>
                </tr>
              ) : (
                sorted.map((h) => (
                  <tr key={h.ticketId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-3 font-mono text-xs text-slate-400 tabular-nums">
                      {h.ticketId}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-100 tabular-nums">
                      {h.plateNumber}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          h.vehicleType === 'Mobil'
                            ? 'text-teal-300 font-medium'
                            : 'text-indigo-300 font-medium'
                        }
                      >
                        {h.vehicleType}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-200 tabular-nums">
                      {h.slotId}
                    </td>
                    <td className="py-3 px-3 text-slate-300">{h.ownerName}</td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-400 tabular-nums">
                      {formatDateString(h.entryTime)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-400 tabular-nums">
                      {formatDateString(h.exitTime)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-300 tabular-nums">
                      {formatDuration(h.durationMinutes)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400 tabular-nums">
                      {formatRupiah(h.totalCost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-100">Konfirmasi Hapus Riwayat</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Apakah Anda yakin ingin menghapus semua data riwayat transaksi? Tindakan ini akan
              mengosongkan tabel <span className="font-mono text-slate-100">riwayat_parkir</span>{' '}
              secara permanen.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleConfirmClear}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-500 hover:bg-rose-400 text-white cursor-pointer disabled:opacity-60"
              >
                {clearing ? 'Menghapus...' : 'Ya, Hapus Semua'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
