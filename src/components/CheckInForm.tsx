import React, { useEffect, useState } from 'react';
import { Bike, Car, UserPlus } from 'lucide-react';
import type { ActiveParking, VehicleType } from '../types';
import { normalizeIndonesianPlate, SLOTS_CONFIG } from '../utils/parking';

interface CheckInFormProps {
  activeParkings: ActiveParking[];
  preselectedSlot: { slotId: string; type: VehicleType } | null;
  onClearPreselect: () => void;
  onSubmitCheckIn: (payload: ActiveParking) => Promise<boolean>;
  onErrorToast: (msg: string) => void;
  plateInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const CheckInForm: React.FC<CheckInFormProps> = ({
  activeParkings,
  preselectedSlot,
  onClearPreselect,
  onSubmitCheckIn,
  onErrorToast,
  plateInputRef,
}) => {
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Mobil');
  const [selectedSlot, setSelectedSlot] = useState('auto');
  const [ownerName, setOwnerName] = useState('');
  const [plateError, setPlateError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const occupiedSlots = activeParkings.map((p) => p.slotId);
  const freeSlots = SLOTS_CONFIG[vehicleType].filter((slot) => !occupiedSlots.includes(slot));

  useEffect(() => {
    if (preselectedSlot) {
      setVehicleType(preselectedSlot.type);
      setSelectedSlot(preselectedSlot.slotId);
      onClearPreselect();
    }
  }, [preselectedSlot, onClearPreselect]);

  useEffect(() => {
    if (selectedSlot !== 'auto' && !freeSlots.includes(selectedSlot)) {
      setSelectedSlot('auto');
    }
  }, [vehicleType, freeSlots, selectedSlot]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formattedPlate = normalizeIndonesianPlate(plateNumber);
    if (!formattedPlate) {
      setPlateError(true);
      plateInputRef?.current?.focus();
      return;
    }

    if (activeParkings.some((p) => p.plateNumber === formattedPlate)) {
      onErrorToast(`Kendaraan ${formattedPlate} sudah terparkir aktif!`);
      return;
    }

    let finalSlotId = selectedSlot;
    if (finalSlotId === 'auto') {
      const nextFree = freeSlots[0];
      if (!nextFree) {
        onErrorToast(`Maaf, slot parkir untuk ${vehicleType} sudah penuh!`);
        return;
      }
      finalSlotId = nextFree;
    } else if (occupiedSlots.includes(finalSlotId)) {
      onErrorToast(`Slot ${finalSlotId} sudah terisi! Silakan pilih slot lain.`);
      return;
    }

    const newParking: ActiveParking = {
      ticketId: `SP-${Date.now().toString().slice(-6)}`,
      plateNumber: formattedPlate,
      vehicleType,
      slotId: finalSlotId,
      ownerName: ownerName.trim() || '-',
      entryTime: new Date().toISOString(),
    };

    setSubmitting(true);
    const ok = await onSubmitCheckIn(newParking);
    setSubmitting(false);

    if (ok) {
      setPlateNumber('');
      setOwnerName('');
      setSelectedSlot('auto');
      setPlateError(false);
    }
  };

  return (
    <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-6">
      <h2 className="text-lg font-semibold text-slate-100 mb-5">Check-In Kendaraan</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="plate-number" className="block text-sm font-medium text-slate-300 mb-1.5">
            Nomor Polisi (Plat Nomor)
          </label>
          <input
            ref={plateInputRef}
            id="plate-number"
            type="text"
            value={plateNumber}
            onChange={(e) => {
              setPlateNumber(e.target.value.toUpperCase());
              setPlateError(false);
            }}
            placeholder="Contoh: B 1234 ABC"
            required
            autoComplete="off"
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono uppercase placeholder:text-slate-500 placeholder:normal-case focus:outline-none focus:border-teal-400"
          />
          {plateError && (
            <p className="text-xs text-rose-400 mt-1.5">
              Format plat nomor tidak valid (contoh: B 1234 ABC atau D 99 XY)
            </p>
          )}
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-300 mb-1.5">Jenis Kendaraan</span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setVehicleType('Mobil')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                vehicleType === 'Mobil'
                  ? 'bg-slate-800 text-teal-300 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Car className="w-4 h-4" />
              Mobil
            </button>
            <button
              type="button"
              onClick={() => setVehicleType('Motor')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                vehicleType === 'Motor'
                  ? 'bg-slate-800 text-indigo-300 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Bike className="w-4 h-4" />
              Motor
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="slot-select" className="block text-sm font-medium text-slate-300 mb-1.5">
            Pilih Slot Parkir
          </label>
          <select
            id="slot-select"
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-teal-400"
          >
            <option value="auto">Alokasi Otomatis (Rekomendasi)</option>
            {freeSlots.map((slot) => (
              <option key={slot} value={slot}>
                {slot} (Tersedia)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="owner-name" className="block text-sm font-medium text-slate-300 mb-1.5">
            Nama Pengendara (Opsional)
          </label>
          <input
            id="owner-name"
            type="text"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Nama pemilik / pengendara"
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-sm placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          {submitting ? 'Menyimpan...' : 'Check-In Kendaraan'}
        </button>
      </form>
    </div>
  );
};
