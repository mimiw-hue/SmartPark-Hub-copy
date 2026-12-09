import React, { useEffect, useRef, useState } from 'react';
import { Camera, Search, X } from 'lucide-react';
import type { ActiveParking } from '../types';
import { formatDateString, formatDuration } from '../utils/parking';

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats: () => Promise<string[]>;
}

interface ActiveTableProps {
  activeParkings: ActiveParking[];
  onCheckout: (session: ActiveParking) => void;
  onScannerMatch: (session: ActiveParking) => void;
  scannerOpen: boolean;
  onScannerOpenChange: (open: boolean) => void;
}

export const ActiveTable: React.FC<ActiveTableProps> = ({
  activeParkings,
  onCheckout,
  onScannerMatch,
  scannerOpen,
  onScannerOpenChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scannerInput, setScannerInput] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeParkingsRef = useRef(activeParkings);
  const onScannerMatchRef = useRef(onScannerMatch);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    activeParkingsRef.current = activeParkings;
    onScannerMatchRef.current = onScannerMatch;
  }, [activeParkings, onScannerMatch]);

  useEffect(() => {
    if (!scannerOpen) return;

    let stream: MediaStream | null = null;
    let animationFrame = 0;
    let cancelled = false;

    const startScanner = async () => {
      const BarcodeDetectorApi = (window as Window & {
        BarcodeDetector?: BarcodeDetectorConstructor;
      }).BarcodeDetector;

      if (!BarcodeDetectorApi) {
        setCameraError('Pemindaian kamera tidak didukung browser ini. Gunakan input scanner tiket.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Kamera tidak tersedia. Gunakan input scanner tiket.');
        return;
      }

      try {
        const supportedFormats = await BarcodeDetectorApi.getSupportedFormats();
        const formats = supportedFormats.filter((format) =>
          ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf'].includes(
            format
          )
        );
        if (!formats.length) {
          setCameraError('Format QR/barcode tidak didukung browser ini.');
          return;
        }

        const detector = new BarcodeDetectorApi({ formats });
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const devices = await navigator.mediaDevices.enumerateDevices();
        const cameras = devices.filter((device) => device.kind === 'videoinput');
        setCameraDevices(cameras);
        const activeCameraId = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (!selectedCameraId && activeCameraId) setSelectedCameraId(activeCameraId);

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const scanFrame = async () => {
          if (cancelled) return;
          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            try {
              const results = await detector.detect(video);
              const rawValue = results[0]?.rawValue.trim();
              if (rawValue) {
                const ticketId = rawValue.match(/^TICKET:([^|]+)/i)?.[1]?.trim() ?? rawValue;
                const normalizedTicketId = ticketId.toUpperCase();
                const cleanQuery = ticketId.replace(/\s+/g, '').toUpperCase();
                const found = activeParkingsRef.current.find(
                  (parking) =>
                    parking.ticketId.toUpperCase() === normalizedTicketId ||
                    parking.plateNumber.replace(/\s+/g, '').toUpperCase() === cleanQuery
                );
                if (found) {
                  onScannerMatchRef.current(found);
                  onScannerOpenChange(false);
                  return;
                }
                setCameraError('Tiket tidak ditemukan atau sudah selesai dibayar. Coba scan ulang.');
              }
            } catch (error) {
              setCameraError(
                error instanceof Error ? `Gagal membaca barcode: ${error.message}` : 'Gagal membaca barcode.'
              );
              return;
            }
          }
          animationFrame = requestAnimationFrame(scanFrame);
        };
        animationFrame = requestAnimationFrame(scanFrame);
      } catch (error) {
        if (!cancelled) {
          setCameraError(
            error instanceof Error
              ? `Kamera tidak dapat dibuka: ${error.message}`
              : 'Kamera tidak dapat dibuka.'
          );
        }
      }
    };

    setCameraError('');
    void startScanner();

    return () => {
      cancelled = true;
      cancelAnimationFrame(animationFrame);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
    };
  }, [scannerOpen, selectedCameraId]);

  const handleScannerChange = (val: string) => {
    const upper = val.toUpperCase();
    setScannerInput(upper);
    const trimmed = upper.trim();
    if (!trimmed) return;

    const ticketId = trimmed.match(/^TICKET:([^|]+)/i)?.[1]?.trim() ?? trimmed;
    const cleanQuery = ticketId.replace(/\s+/g, '');
    const found = activeParkings.find(
      (p) =>
        p.ticketId.toUpperCase() === ticketId ||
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
            <button
              type="button"
              onClick={() => onScannerOpenChange(true)}
              className="text-indigo-400 hover:text-indigo-200 shrink-0 cursor-pointer"
              aria-label="Scan tiket dengan kamera"
              title="Scan tiket dengan kamera"
            >
              <Camera className="w-4 h-4" />
            </button>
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

      {scannerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) onScannerOpenChange(false);
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <h3 className="text-base font-semibold text-slate-100">Scan Barcode Tiket</h3>
              <button
                type="button"
                onClick={() => onScannerOpenChange(false)}
                className="text-slate-400 hover:text-slate-100 p-1 cursor-pointer"
                aria-label="Tutup pemindai"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {cameraDevices.length > 1 && (
                <label className="block space-y-1.5">
                  <span className="text-sm text-slate-300">Pilih kamera</span>
                  <select
                    value={selectedCameraId}
                    onChange={(event) => setSelectedCameraId(event.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-400"
                  >
                    {cameraDevices.map((device, index) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Kamera ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full aspect-video rounded-lg bg-black object-cover"
              />
              <p className="text-sm text-slate-300">
                Arahkan kamera ke QR/barcode pada tiket untuk membuka pembayaran.
              </p>
              {cameraError && (
                <p role="alert" className="text-sm text-rose-300">
                  {cameraError}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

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
