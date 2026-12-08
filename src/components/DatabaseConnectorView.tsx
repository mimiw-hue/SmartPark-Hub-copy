import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  RefreshCw,
  Server,
  Unplug,
  UploadCloud,
} from 'lucide-react';
import type { DbConnectionStatus } from '../types';
import { generateFixedApiPhp, generatePhpMyAdminSql } from '../utils/phpmyadminBundle';

interface DatabaseConnectorViewProps {
  dbStatus: DbConnectionStatus | null;
  onStatusChanged: () => Promise<void>;
  onToast: (message: string, isError?: boolean) => void;
}

export const DatabaseConnectorView: React.FC<DatabaseConnectorViewProps> = ({
  dbStatus,
  onStatusChanged,
  onToast,
}) => {
  const [host, setHost] = useState(dbStatus?.host || 'localhost');
  const [port, setPort] = useState(String(dbStatus?.port || 3306));
  const [user, setUser] = useState(dbStatus?.user || 'root');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState(dbStatus?.database || 'db_parkir');

  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    details?: string;
  } | null>(null);

  const [bundleTab, setBundleTab] = useState<'sql' | 'php'>('sql');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (dbStatus) {
      setHost(dbStatus.host);
      setPort(String(dbStatus.port));
      setUser(dbStatus.user);
      setDatabase(dbStatus.database);
    }
  }, [dbStatus]);

  const sqlCode = generatePhpMyAdminSql(database);
  const phpCode = generateFixedApiPhp({
    host,
    port: Number(port) || 3306,
    user,
    database,
  });

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/db/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host,
          port: Number(port) || 3306,
          user,
          password,
          database,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tes koneksi gagal.');

      setTestResult({
        ok: true,
        message: `MySQL Server terdeteksi (${data.serverVersion}) · Latensi ${data.latencyMs} ms`,
        details: data.databaseExists
          ? `Database "${database}" sudah ada (parkir_aktif: ${data.tables.parkir_aktif.count} baris, riwayat_parkir: ${data.tables.riwayat_parkir.count} baris).`
          : `Database "${database}" belum ada dan akan dibuat otomatis saat terhubung.`,
      });
      onToast('Tes koneksi ke MySQL / phpMyAdmin berhasil.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi server MySQL.';
      setTestResult({
        ok: false,
        message: msg,
        details:
          host === 'localhost' || host === '127.0.0.1'
            ? 'Jika phpMyAdmin berjalan di komputer lokal (XAMPP/Laragon), gunakan tunnel TCP (Cloudflare Tunnel / ngrok) atau jalankan file db_parkir.sql + api.php di htdocs Anda.'
            : 'Periksa kembali Host, Port 3306, Username, Password, dan akses Remote MySQL/firewall.',
      });
      onToast(msg, true);
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/db/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host,
          port: Number(port) || 3306,
          user,
          password,
          database,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghubungkan ke MySQL.');

      await onStatusChanged();
      onToast(`Terhubung ke MySQL "${database}"! Data kini sinkron dengan phpMyAdmin.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Koneksi ke MySQL gagal.';
      setTestResult({ ok: false, message: msg });
      onToast(msg, true);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      const res = await fetch('/api/db/disconnect', { method: 'POST' });
      if (!res.ok) throw new Error('Gagal memutus koneksi MySQL.');
      await onStatusChanged();
      onToast('Koneksi MySQL diputus. Aplikasi beralih ke penyimpanan lokal.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memutus koneksi.', true);
    }
  };

  const handleInitSchema = async () => {
    try {
      const res = await fetch('/api/db/init-schema', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal inisialisasi tabel.');
      await onStatusChanged();
      onToast('Tabel parkir_aktif & riwayat_parkir siap di phpMyAdmin.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal inisialisasi skema.', true);
    }
  };

  const handleSyncLocalToMysql = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/db/sync-to-mysql', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal sinkronisasi.');
      await onStatusChanged();
      onToast(
        `Sinkronisasi selesai: ${data.syncedActive} parkir aktif & ${data.syncedHistory} riwayat masuk ke MySQL.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal sinkronisasi data.', true);
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyCode = async () => {
    const content = bundleTab === 'sql' ? sqlCode : phpCode;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    onToast(
      bundleTab === 'sql'
        ? 'Skrip SQL phpMyAdmin disalin ke clipboard.'
        : 'Kode api.php (perbaikan) disalin ke clipboard.'
    );
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadFile = () => {
    if (bundleTab === 'sql') {
      window.location.href = `/api/export/sql?database=${encodeURIComponent(database)}`;
    } else {
      const params = new URLSearchParams({
        host,
        port: String(Number(port) || 3306),
        user,
        database,
      });
      window.location.href = `/api/export/php?${params.toString()}`;
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Live MySQL / phpMyAdmin Connector Form */}
        <div className="xl:col-span-7 bg-slate-900/75 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                Koneksi Langsung MySQL / phpMyAdmin
              </h2>
              <p className="text-sm text-slate-400">
                Hubungkan SmartPark Hub langsung ke server MySQL yang dikelola phpMyAdmin (port 3306).
              </p>
            </div>
            <div className="text-right shrink-0">
              <div
                className={`text-xs font-semibold ${
                  dbStatus?.connected ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {dbStatus?.connected ? 'Status: MySQL Terhubung' : 'Status: Mode Lokal'}
              </div>
              {dbStatus?.connected && dbStatus.latencyMs !== undefined && (
                <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                  {dbStatus.serverVersion} · {dbStatus.latencyMs} ms
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleConnect} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="mysql-host" className="block text-xs font-medium text-slate-300 mb-1.5">
                  MySQL Host / IP / Tunnel
                </label>
                <input
                  id="mysql-host"
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="localhost atau db.domainanda.com"
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono text-sm focus:outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label htmlFor="mysql-port" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Port MySQL
                </label>
                <input
                  id="mysql-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono text-sm tabular-nums focus:outline-none focus:border-teal-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="mysql-user" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Username
                </label>
                <input
                  id="mysql-user"
                  type="text"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  placeholder="root"
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono text-sm focus:outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label htmlFor="mysql-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="mysql-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="(kosongkan jika tanpa password)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono text-sm placeholder:text-slate-600 placeholder:font-sans focus:outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label htmlFor="mysql-db" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama Database
                </label>
                <input
                  id="mysql-db"
                  type="text"
                  value={database}
                  onChange={(e) => setDatabase(e.target.value)}
                  placeholder="db_parkir"
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono text-sm focus:outline-none focus:border-teal-400"
                />
              </div>
            </div>

            {testResult && (
              <div
                className={`p-3.5 rounded-lg border text-sm ${
                  testResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                }`}
              >
                <div className="font-semibold">{testResult.message}</div>
                {testResult.details && (
                  <div className="text-xs opacity-90 mt-1">{testResult.details}</div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testing}
                onClick={handleTestConnection}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Server className="w-4 h-4" />
                {testing ? 'Menguji...' : 'Tes Koneksi'}
              </button>

              <button
                type="submit"
                disabled={connecting}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Database className="w-4 h-4" />
                {connecting ? 'Menghubungkan...' : 'Hubungkan & Buat Tabel'}
              </button>

              {dbStatus?.connected && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  Putuskan
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right: Tables Inspection & Sync */}
        <div className="xl:col-span-5 bg-slate-900/75 border border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-100">Status Tabel di phpMyAdmin</h3>

            <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-950/60">
              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-mono text-sm font-semibold text-slate-200">parkir_aktif</div>
                  <div className="text-xs text-slate-400">Menyimpan kendaraan yang sedang terparkir</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  {dbStatus?.connected && dbStatus.tables ? (
                    <span className="text-sm font-semibold text-emerald-400">
                      {dbStatus.tables.parkir_aktif.count} baris
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Lokal: {dbStatus?.localCounts?.active ?? 0} baris
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-mono text-sm font-semibold text-slate-200">riwayat_parkir</div>
                  <div className="text-xs text-slate-400">Menyimpan transaksi selesai & biaya</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  {dbStatus?.connected && dbStatus.tables ? (
                    <span className="text-sm font-semibold text-emerald-400">
                      {dbStatus.tables.riwayat_parkir.count} baris
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Lokal: {dbStatus?.localCounts?.history ?? 0} baris
                    </span>
                  )}
                </div>
              </div>
            </div>

            {dbStatus?.connected ? (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleInitSchema}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Verifikasi / Buat Tabel
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncLocalToMysql}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-500/40 cursor-pointer disabled:opacity-60"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  {syncing ? 'Menyinkronkan...' : 'Sinkronkan Data Lokal ke MySQL'}
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-300 space-y-2 leading-relaxed">
                <div className="font-semibold text-slate-200">Cara menghubungkan ke phpMyAdmin:</div>
                <p>
                  1. Untuk server MySQL online (VPS, cPanel, Aiven, Railway, PlanetScale, atau Tunnel
                  port 3306 dari XAMPP), isi kredensial di sebelah kiri lalu klik{' '}
                  <span className="text-teal-300 font-medium">Hubungkan & Buat Tabel</span>.
                </p>
                <p>
                  2. Untuk XAMPP/Laragon lokal di komputer Anda, unduh file{' '}
                  <span className="font-mono text-slate-100">db_parkir.sql</span> untuk di-Import di
                  phpMyAdmin dan gunakan <span className="font-mono text-slate-100">api.php</span> yang
                  sudah diperbaiki di bawah ini.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: phpMyAdmin SQL Import & Fixed api.php Export */}
      <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Skrip Siap Pakai untuk phpMyAdmin & XAMPP (htdocs)
            </h3>
            <p className="text-sm text-slate-400">
              Termasuk perbaikan bug <span className="font-mono text-slate-200">bind_param</span> pada{' '}
              <span className="font-mono text-slate-200">api.php</span> agar proses checkout tersimpan ke
              tabel <span className="font-mono text-slate-200">riwayat_parkir</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-lg bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setBundleTab('sql')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  bundleTab === 'sql'
                    ? 'bg-slate-800 text-teal-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                db_parkir.sql (Import phpMyAdmin)
              </button>
              <button
                type="button"
                onClick={() => setBundleTab('php')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  bundleTab === 'php'
                    ? 'bg-slate-800 text-teal-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                api.php (Perbaikan)
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>

            <button
              type="button"
              onClick={handleDownloadFile}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh {bundleTab === 'sql' ? 'db_parkir.sql' : 'api.php'}
            </button>
          </div>
        </div>

        <pre className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300 overflow-x-auto max-h-80 leading-relaxed">
          <code>{bundleTab === 'sql' ? sqlCode : phpCode}</code>
        </pre>
      </div>
    </div>
  );
};
