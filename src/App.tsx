import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Database, LogOut, XCircle } from 'lucide-react';
import { AdminLogin } from './components/AdminLogin';
import { ActiveTable } from './components/ActiveTable';
import { CheckInForm } from './components/CheckInForm';
import { DatabaseConnectorView } from './components/DatabaseConnectorView';
import { HistoryTable } from './components/HistoryTable';
import { Sidebar } from './components/Sidebar';
import { FullSlotMap, QuickSlotMap } from './components/SlotMap';
import { StatsGrid } from './components/StatsGrid';
import { CheckoutModal, EntryTicketModal } from './components/TicketModals';
import type {
  ActiveParking,
  DbConnectionStatus,
  NavTab,
  ParkingHistoryItem,
  VehicleType,
} from './types';
import {
  ApiUnavailableError,
  parseParkingState,
  readBrowserParkingState,
  requestApiJson,
  writeBrowserParkingState,
} from './utils/browserParkingStore';
import { calculateParkingFee, formatRupiah } from './utils/parking';

interface ToastState {
  message: string;
  isError: boolean;
}

type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'unconfigured' | 'unavailable';

interface AdminSessionStatus {
  configured: boolean;
  authenticated: boolean;
  username: string | null;
  role: 'admin' | 'petugas' | null;
}

function parseAdminSessionStatus(value: unknown): AdminSessionStatus {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('configured' in value) ||
    typeof value.configured !== 'boolean' ||
    !('authenticated' in value) ||
    typeof value.authenticated !== 'boolean' ||
    !('username' in value) ||
    !(typeof value.username === 'string' || value.username === null) ||
    !('role' in value) ||
    !(value.role === 'admin' || value.role === 'petugas' || value.role === null)
  ) {
    throw new Error('Respons autentikasi server tidak valid.');
  }

  return {
    configured: value.configured,
    authenticated: value.authenticated,
    username: value.username,
    role: value.role,
  };
}

const PAGE_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Utama',
    subtitle: 'Sistem monitoring aktivitas perparkiran real-time',
  },
  map: {
    title: 'Peta Slot Parkir',
    subtitle: 'Status kapasitas area parkir Mobil & Motor secara visual',
  },
  history: {
    title: 'Riwayat Transaksi',
    subtitle: 'Catatan rekaman transaksi parkir selesai & laporan keuangan',
  },
  database: {
    title: 'Koneksi Database & phpMyAdmin',
    subtitle: 'Hubungkan ke server MySQL (db_parkir) atau ekspor skrip SQL & PHP untuk XAMPP',
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeParkings, setActiveParkings] = useState<ActiveParking[]>([]);
  const [parkingHistory, setParkingHistory] = useState<ParkingHistoryItem[]>([]);
  const [dbStatus, setDbStatus] = useState<DbConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [authUsername, setAuthUsername] = useState('');
  const [authRole, setAuthRole] = useState<'admin' | 'petugas' | null>(null);
  const [authMessage, setAuthMessage] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [preselectedSlot, setPreselectedSlot] = useState<{
    slotId: string;
    type: VehicleType;
  } | null>(null);
  const [entryModalItem, setEntryModalItem] = useState<ActiveParking | null>(null);
  const [checkoutTransaction, setCheckoutTransaction] = useState<ParkingHistoryItem | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);

  const plateInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, isError });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4000);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const state = parseParkingState(await requestApiJson('/api/state'));
      writeBrowserParkingState(state);
      setActiveParkings(state.activeParkings);
      setParkingHistory(state.parkingHistory);
    } catch (err) {
      if (err instanceof ApiUnavailableError) {
        try {
          const state = readBrowserParkingState();
          setActiveParkings(state.activeParkings);
          setParkingHistory(state.parkingHistory);
        } catch (localError) {
          showToast(
            localError instanceof Error ? localError.message : 'Gagal membaca data parkir lokal.',
            true
          );
        }
        return;
      }

      showToast(err instanceof Error ? err.message : 'Gagal memuat data parkir.', true);
    }
  }, [showToast]);

  const fetchDbStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/db/status');
      if (!res.ok) return;
      const data = (await res.json()) as DbConnectionStatus;
      setDbStatus(data);
    } catch {
      // Ignore transient status poll errors
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([fetchState(), fetchDbStatus()]);
    setLoading(false);
  }, [fetchState, fetchDbStatus]);

  const checkAdminSession = useCallback(async () => {
    try {
      const session = parseAdminSessionStatus(await requestApiJson('/api/auth/session'));
      if (!session.configured) {
        setAuthStatus('unconfigured');
        setAuthMessage(
          'Atur ADMIN_USERNAME, ADMIN_PASSWORD, dan ADMIN_SESSION_SECRET di environment server.'
        );
        return;
      }

      if (!session.authenticated) {
        setAuthStatus('unauthenticated');
        return;
      }

      setAuthUsername(session.username ?? '');
      setAuthRole(session.role);
      setAuthStatus('authenticated');
      await refreshAll();
    } catch (err) {
      setAuthStatus('unavailable');
      setAuthMessage(
        err instanceof ApiUnavailableError
          ? 'Endpoint login tidak tersedia di server ini.'
          : err instanceof Error
            ? err.message
            : 'Gagal memeriksa sesi admin.'
      );
    }
  }, [refreshAll]);

  useEffect(() => {
    void checkAdminSession();
  }, [checkAdminSession]);

  const handleAdminLogin = async (username: string, password: string) => {
    setAuthSubmitting(true);
    setAuthMessage('');
    try {
      const response = await requestApiJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (
        typeof response !== 'object' ||
        response === null ||
        !('authenticated' in response) ||
        response.authenticated !== true ||
        !('username' in response) ||
        typeof response.username !== 'string' ||
        !('role' in response) ||
        (response.role !== 'admin' && response.role !== 'petugas')
      ) {
        throw new Error('Respons login server tidak valid.');
      }

      setAuthUsername(response.username);
      setAuthRole(response.role);
      setAuthStatus('authenticated');
      await refreshAll();
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      await requestApiJson('/api/auth/logout', { method: 'POST' });
      setAuthStatus('unauthenticated');
      setAuthUsername('');
      setAuthRole(null);
      setActiveParkings([]);
      setParkingHistory([]);
      setCheckoutTransaction(null);
      setEntryModalItem(null);
      setBarcodeScannerOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal keluar dari akun admin.', true);
    }
  };

  const handleSelectTab = (tab: NavTab) => {
    if (tab === 'database' && authRole !== 'admin') return;
    setActiveTab(tab);
    refreshAll();
  };

  const handleCheckIn = async (payload: ActiveParking): Promise<boolean> => {
    try {
      let savedInBrowser = false;
      try {
        await requestApiJson('/api/check-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (!(err instanceof ApiUnavailableError)) throw err;

        const state = readBrowserParkingState();
        const plateNumber = payload.plateNumber.trim().toUpperCase();
        const slotId = payload.slotId.trim().toUpperCase();
        if (state.activeParkings.some((item) => item.plateNumber === plateNumber)) {
          throw new Error(`Kendaraan dengan plat ${plateNumber} sudah berada di area parkir.`);
        }
        if (state.activeParkings.some((item) => item.slotId === slotId)) {
          throw new Error(`Slot ${slotId} sudah terisi oleh kendaraan lain.`);
        }

        const nextState = {
          ...state,
          activeParkings: [...state.activeParkings, { ...payload, plateNumber, slotId }],
        };
        writeBrowserParkingState(nextState);
        setActiveParkings(nextState.activeParkings);
        setParkingHistory(nextState.parkingHistory);
        savedInBrowser = true;
      }

      setEntryModalItem(payload);
      if (savedInBrowser) {
        showToast('Check-in disimpan di browser ini saja karena server tidak tersedia.');
      }
      await refreshAll();
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses check-in.', true);
      return false;
    }
  };

  const triggerCheckout = (session: ActiveParking) => {
    const calc = calculateParkingFee(session.entryTime, session.vehicleType);
    setCheckoutTransaction({
      ...session,
      exitTime: calc.exitTime,
      durationMinutes: calc.durationMinutes,
      totalCost: calc.totalCost,
    });
  };

  const handleScannerMatch = (session: ActiveParking) => {
    triggerCheckout(session);
    showToast(`Scanner QR: Tiket ditemukan untuk plat ${session.plateNumber}`);
  };

  const handleConfirmPayment = async () => {
    if (!checkoutTransaction) return;
    try {
      let savedInBrowser = false;
      try {
        await requestApiJson('/api/check-out', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticketId: checkoutTransaction.ticketId,
            exitTime: checkoutTransaction.exitTime,
            durationMinutes: checkoutTransaction.durationMinutes,
            totalCost: checkoutTransaction.totalCost,
          }),
        });
      } catch (err) {
        if (!(err instanceof ApiUnavailableError)) throw err;

        const state = readBrowserParkingState();
        const session = state.activeParkings.find(
          (item) => item.ticketId === checkoutTransaction.ticketId
        );
        if (!session) {
          throw new Error(`Sesi parkir tidak ditemukan untuk tiket ${checkoutTransaction.ticketId}.`);
        }

        const nextState = {
          activeParkings: state.activeParkings.filter(
            (item) => item.ticketId !== checkoutTransaction.ticketId
          ),
          parkingHistory: [...state.parkingHistory, { ...session, ...checkoutTransaction }],
        };
        writeBrowserParkingState(nextState);
        setActiveParkings(nextState.activeParkings);
        setParkingHistory(nextState.parkingHistory);
        savedInBrowser = true;
      }

      showToast(
        savedInBrowser
          ? 'Transaksi selesai dan disimpan di browser ini saja.'
          : `Transaksi selesai! Pembayaran ${formatRupiah(checkoutTransaction.totalCost)} untuk ${checkoutTransaction.plateNumber} tersimpan.`
      );
      setCheckoutTransaction(null);
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.', true);
    }
  };

  const handleClearHistory = async () => {
    try {
      let clearedInBrowser = false;
      try {
        await requestApiJson('/api/clear-history', { method: 'POST' });
      } catch (err) {
        if (!(err instanceof ApiUnavailableError)) throw err;

        const state = readBrowserParkingState();
        const nextState = { ...state, parkingHistory: [] };
        writeBrowserParkingState(nextState);
        setActiveParkings(nextState.activeParkings);
        setParkingHistory(nextState.parkingHistory);
        clearedInBrowser = true;
      }

      showToast(
        clearedInBrowser
          ? 'Riwayat lokal di browser ini telah dihapus.'
          : 'Seluruh riwayat transaksi telah dihapus.'
      );
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus riwayat.', true);
    }
  };

  const handleSelectFreeSlot = (slotId: string, type: VehicleType, switchToDashboard = false) => {
    setPreselectedSlot({ slotId, type });
    if (switchToDashboard) {
      setActiveTab('dashboard');
      window.setTimeout(() => {
        plateInputRef.current?.focus();
      }, 60);
    }
  };

  const meta = PAGE_TITLES[activeTab];

  if (authStatus === 'checking') {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#0b1120] text-slate-300">
        Memeriksa sesi admin...
      </main>
    );
  }

  if (authStatus !== 'authenticated') {
    return (
      <AdminLogin
        configured={authStatus !== 'unconfigured' && authStatus !== 'unavailable'}
        submitting={authSubmitting}
        message={authMessage}
        onSubmit={handleAdminLogin}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#0b1120] text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        role={authRole}
        onScanBarcode={() => {
          setActiveTab('dashboard');
          setBarcodeScannerOpen(true);
        }}
        dbStatus={dbStatus}
      />

      <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-100">
              {meta.title}
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">{meta.subtitle}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-400">
              {authRole === 'admin' ? 'Admin' : 'Petugas'}:{' '}
              <span className="text-slate-200">{authUsername}</span>
            </span>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
            {authRole === 'admin' && <button
              type="button"
              onClick={() => handleSelectTab('database')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                dbStatus?.connected
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              {dbStatus?.connected
                ? `phpMyAdmin Terhubung (${dbStatus.database})`
                : 'Hubungkan phpMyAdmin'}
            </button>}
          </div>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-28 rounded-xl bg-slate-900/60 border border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                <StatsGrid activeParkings={activeParkings} parkingHistory={parkingHistory} />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5">
                    <CheckInForm
                      activeParkings={activeParkings}
                      preselectedSlot={preselectedSlot}
                      onClearPreselect={() => setPreselectedSlot(null)}
                      onSubmitCheckIn={handleCheckIn}
                      onErrorToast={(msg) => showToast(msg, true)}
                      plateInputRef={plateInputRef}
                    />
                  </div>
                  <div className="lg:col-span-7">
                    <QuickSlotMap
                      activeParkings={activeParkings}
                      onSelectFreeSlot={(slotId, type) => handleSelectFreeSlot(slotId, type, false)}
                      onSelectOccupiedSlot={triggerCheckout}
                      onViewFullMap={() => handleSelectTab('map')}
                    />
                  </div>
                </div>

                <ActiveTable
                  activeParkings={activeParkings}
                  onCheckout={triggerCheckout}
                  onScannerMatch={handleScannerMatch}
                  scannerOpen={barcodeScannerOpen}
                  onScannerOpenChange={setBarcodeScannerOpen}
                />
              </div>
            )}

            {activeTab === 'map' && (
              <FullSlotMap
                activeParkings={activeParkings}
                onSelectFreeSlot={(slotId, type) => handleSelectFreeSlot(slotId, type, true)}
                onSelectOccupiedSlot={triggerCheckout}
              />
            )}

            {activeTab === 'history' && (
              <HistoryTable
                parkingHistory={parkingHistory}
                onClearHistory={handleClearHistory}
                canClear={authRole === 'admin'}
              />
            )}

            {activeTab === 'database' && authRole === 'admin' && (
              <DatabaseConnectorView
                dbStatus={dbStatus}
                onStatusChanged={refreshAll}
                onToast={showToast}
              />
            )}
          </>
        )}
      </main>

      <EntryTicketModal parking={entryModalItem} onClose={() => setEntryModalItem(null)} />

      <CheckoutModal
        transaction={checkoutTransaction}
        onClose={() => setCheckoutTransaction(null)}
        onConfirmPayment={handleConfirmPayment}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium max-w-md ${
            toast.isError
              ? 'bg-slate-900 border-rose-500/50 text-rose-200'
              : 'bg-slate-900 border-emerald-500/50 text-emerald-200'
          }`}
        >
          {toast.isError ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
