import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { ActiveParking, ParkingHistoryItem } from '../types';
import { formatDateString, formatDuration, formatRupiah } from '../utils/parking';

interface EntryTicketModalProps {
  parking: ActiveParking | null;
  onClose: () => void;
}

export const EntryTicketModal: React.FC<EntryTicketModalProps> = ({ parking, onClose }) => {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!parking) return;
    QRCode.toDataURL(parking.ticketId, { width: 150, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [parking]);

  if (!parking) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h3 className="text-base font-semibold text-slate-100">Tiket Masuk Berhasil Dibuat</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 p-1 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 bg-slate-950/60 flex justify-center">
          <div
            id="entry-ticket-print-area"
            className="bg-white text-slate-950 w-full max-w-[310px] p-5 rounded-md font-mono text-xs leading-relaxed shadow-md"
          >
            <div className="text-center mb-3">
              <div className="text-base font-bold tracking-tight">SMARTPARK HUB</div>
              <div>Tiket Masuk Kendaraan</div>
              <div className="mt-1 text-slate-500">================================</div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>No. Tiket:</span>
                <span className="font-bold">{parking.ticketId}</span>
              </div>
              <div className="flex justify-between">
                <span>Plat Nomor:</span>
                <span className="font-bold text-sm">{parking.plateNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Tipe Kendaraan:</span>
                <span>{parking.vehicleType}</span>
              </div>
              <div className="flex justify-between">
                <span>Slot Parkir:</span>
                <span className="font-bold">{parking.slotId}</span>
              </div>
              <div className="flex justify-between">
                <span>Pengendara:</span>
                <span>{parking.ownerName}</span>
              </div>
              <div className="text-slate-400">--------------------------------</div>
              <div className="flex justify-between">
                <span>Waktu Masuk:</span>
                <span>{formatDateString(parking.entryTime)}</span>
              </div>
              <div className="text-slate-500">================================</div>
            </div>

            {qrUrl && (
              <div className="flex justify-center my-3">
                <img src={qrUrl} alt={`QR Tiket ${parking.ticketId}`} className="w-32 h-32" />
              </div>
            )}

            <div className="text-center text-[11px] text-slate-700 mt-2">
              <div className="font-bold">SIMPAN TIKET INI</div>
              <div>Scan QR saat keluar untuk checkout</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Tiket
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};

interface CheckoutModalProps {
  transaction: ParkingHistoryItem | null;
  onClose: () => void;
  onConfirmPayment: () => Promise<void>;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  transaction,
  onClose,
  onConfirmPayment,
}) => {
  const [qrUrl, setQrUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    const qrPayload = `TICKET:${transaction.ticketId}|COST:${transaction.totalCost}`;
    QRCode.toDataURL(qrPayload, { width: 150, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [transaction]);

  if (!transaction) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    await onConfirmPayment();
    setSubmitting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h3 className="text-base font-semibold text-slate-100">Detail Keluar & Pembayaran</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 p-1 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 bg-slate-950/60 flex justify-center">
          <div
            id="receipt-print-area"
            className="bg-white text-slate-950 w-full max-w-[310px] p-5 rounded-md font-mono text-xs leading-relaxed shadow-md"
          >
            <div className="text-center mb-3">
              <div className="text-base font-bold tracking-tight">SMARTPARK HUB</div>
              <div>Struk Parkir Digital</div>
              <div className="mt-1 text-slate-500">================================</div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>No. Tiket:</span>
                <span className="font-bold">{transaction.ticketId}</span>
              </div>
              <div className="flex justify-between">
                <span>Plat Nomor:</span>
                <span className="font-bold text-sm">{transaction.plateNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Tipe Kendaraan:</span>
                <span>{transaction.vehicleType}</span>
              </div>
              <div className="flex justify-between">
                <span>Slot Parkir:</span>
                <span className="font-bold">{transaction.slotId}</span>
              </div>
              <div className="flex justify-between">
                <span>Pengendara:</span>
                <span>{transaction.ownerName}</span>
              </div>
              <div className="text-slate-400">--------------------------------</div>
              <div className="flex justify-between">
                <span>Waktu Masuk:</span>
                <span>{formatDateString(transaction.entryTime)}</span>
              </div>
              <div className="flex justify-between">
                <span>Waktu Keluar:</span>
                <span>{formatDateString(transaction.exitTime)}</span>
              </div>
              <div className="flex justify-between">
                <span>Durasi Parkir:</span>
                <span>{formatDuration(transaction.durationMinutes)}</span>
              </div>
              <div className="text-slate-500">================================</div>
              <div className="flex justify-between text-sm font-bold py-1.5 border-y border-dashed border-slate-900">
                <span>TOTAL BIAYA:</span>
                <span>{formatRupiah(transaction.totalCost)}</span>
              </div>
            </div>

            {qrUrl && (
              <div className="flex justify-center my-3">
                <img src={qrUrl} alt={`QR Struk ${transaction.ticketId}`} className="w-32 h-32" />
              </div>
            )}

            <div className="text-center text-[11px] text-slate-700 mt-2">
              <div>Terima Kasih Atas Kunjungan Anda</div>
              <div>Harap Simpan Struk Ini Sebagai Bukti</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Struk
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 hover:bg-teal-400 disabled:opacity-60 text-slate-950 cursor-pointer"
          >
            {submitting ? 'Memproses...' : 'Selesaikan Pembayaran'}
          </button>
        </div>
      </div>
    </div>
  );
};
