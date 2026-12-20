import React, { useEffect, useState } from 'react';
import { Camera, Car, Database, History, LayoutDashboard, Map } from 'lucide-react';
import type { DbConnectionStatus, NavTab } from '../types';
import { formatRupiah, TARIFFS } from '../utils/parking';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onScanBarcode: () => void;
  dbStatus: DbConnectionStatus | null;
  role: 'admin' | 'petugas' | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onScanBarcode,
  dbStatus,
  role,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'map', label: 'Peta Slot Parkir', icon: <Map className="w-4 h-4 shrink-0" /> },
    { id: 'history', label: 'Riwayat Transaksi', icon: <History className="w-4 h-4 shrink-0" /> },
    ...(role === 'admin'
      ? [{ id: 'database' as NavTab, label: 'Database & phpMyAdmin', icon: <Database className="w-4 h-4 shrink-0" /> }]
      : []),
  ];

  const dateText = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeText = now.toLocaleTimeString('id-ID', { hour12: false });

  return (
    <aside className="w-full lg:w-64 shrink-0 bg-slate-950 border-b lg:border-b-0 lg:border-r border-slate-800/80 flex flex-col justify-between p-5">
      <div>
        <div className="flex items-center gap-3 mb-7">
          <div className="w-9 h-9 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <Car className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">
              SmartPark <span className="text-teal-400">Hub</span>
            </div>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 text-left ${
                  isActive
                    ? 'bg-slate-800/90 text-teal-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onScanBarcode}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 text-left text-indigo-300 hover:text-indigo-200 hover:bg-indigo-500/10 border border-transparent"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Scan Barcode</span>
          </button>
        </nav>
      </div>

      <div className="hidden lg:flex flex-col gap-4 pt-5 border-t border-slate-800/80">
        {role === 'admin' && <button
          type="button"
          onClick={() => onSelectTab('database')}
          className="text-left p-3 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-colors"
        >
          <div className="text-xs font-medium text-slate-400 mb-1">Mode Penyimpanan</div>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                dbStatus?.connected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {dbStatus?.connected ? 'MySQL (phpMyAdmin)' : 'Penyimpanan Lokal'}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {dbStatus?.connected ? `:${dbStatus.port}` : 'Fallback'}
            </span>
          </div>
          {dbStatus?.connected && (
            <div className="text-xs text-slate-400 font-mono mt-1 truncate">
              {dbStatus.database} @ {dbStatus.host}
            </div>
          )}
        </button>}

        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/80 space-y-1.5">
          <div className="text-xs font-semibold text-slate-400 mb-2">Tarif Parkir Aktif</div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Mobil</span>
            <span className="font-mono tabular-nums font-semibold text-slate-200">
              {formatRupiah(TARIFFS.Mobil)} / jam
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Motor</span>
            <span className="font-mono tabular-nums font-semibold text-slate-200">
              {formatRupiah(TARIFFS.Motor)} / jam
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums px-1">
          <span>{dateText}</span>
          <span>{timeText}</span>
        </div>
      </div>
    </aside>
  );
};
