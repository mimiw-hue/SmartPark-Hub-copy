/**
 * SmartPark Hub - Parking Management System Core Logic with Database & QR Integration
 */

// App Config & Constants
const API_URL = 'api.php';

const TARIFFS = {
    Mobil: 5000, // Rp 5.000 / hour
    Motor: 2000  // Rp 2.000 / hour
};

const SLOTS_CONFIG = {
    Mobil: Array.from({ length: 12 }, (_, i) => `A${i + 1}`), // A1 - A12
    Motor: Array.from({ length: 18 }, (_, i) => `B${i + 1}`)  // B1 - B18
};

// Application State
let state = {
    activeParkings: [],
    parkingHistory: []
};

// DOM Elements
const elements = {
    // Navigation
    navDashboard: document.getElementById('btn-nav-dashboard'),
    navMap: document.getElementById('btn-nav-map'),
    navHistory: document.getElementById('btn-nav-history'),
    viewDashboard: document.getElementById('view-dashboard'),
    viewMap: document.getElementById('view-map'),
    viewHistory: document.getElementById('view-history'),
    pageTitle: document.getElementById('page-title'),
    pageSubtitle: document.getElementById('page-subtitle'),
    
    // Stats
    statActiveCount: document.getElementById('stat-active-count'),
    statAvailableCount: document.getElementById('stat-available-count'),
    statAvailableDetail: document.getElementById('stat-available-detail'),
    statEarnings: document.getElementById('stat-earnings'),
    statOccupancy: document.getElementById('stat-occupancy'),
    statOccupancyProgress: document.getElementById('stat-occupancy-progress'),
    
    // Form Checkin
    checkinForm: document.getElementById('checkin-form'),
    plateInput: document.getElementById('plate-number'),
    plateError: document.getElementById('plate-error'),
    typeMobilRadio: document.getElementById('type-mobil'),
    typeMotorRadio: document.getElementById('type-motor'),
    slotSelect: document.getElementById('slot-select'),
    ownerInput: document.getElementById('owner-name'),
    
    // Visual Maps
    quickSlotsGrid: document.getElementById('quick-slots-grid'),
    slotsAreaMobil: document.getElementById('slots-area-mobil'),
    slotsAreaMotor: document.getElementById('slots-area-motor'),
    btnViewFullMap: document.getElementById('btn-view-full-map'),
    
    // Active Table
    activeTbody: document.getElementById('active-vehicles-tbody'),
    searchActive: document.getElementById('search-active'),
    
    // History Table
    historyTbody: document.getElementById('history-vehicles-tbody'),
    searchHistory: document.getElementById('search-history'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    
    // System Clock
    currentDateSpan: document.getElementById('current-date'),
    currentTimeSpan: document.getElementById('current-time'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    
    // Entry Ticket Modal
    entryTicketModal: document.getElementById('entry-ticket-modal'),
    btnCloseEntryModal: document.getElementById('btn-close-entry-modal'),
    btnPrintEntryTicket: document.getElementById('btn-print-entry-ticket'),
    btnCloseEntryTicketBtn: document.getElementById('btn-close-entry-ticket'),
    entryTicketId: document.getElementById('entry-ticket-id'),
    entryReceiptPlate: document.getElementById('entry-receipt-plate'),
    entryReceiptType: document.getElementById('entry-receipt-type'),
    entryReceiptSlot: document.getElementById('entry-receipt-slot'),
    entryReceiptOwner: document.getElementById('entry-receipt-owner'),
    entryReceiptTimeIn: document.getElementById('entry-receipt-time-in'),
    entryQrCode: document.getElementById('entry-qr-code'),
    
    // Checkout Modal
    checkoutModal: document.getElementById('checkout-modal'),
    btnCloseModal: document.getElementById('btn-close-modal'),
    btnConfirmPayment: document.getElementById('btn-confirm-payment'),
    btnPrintReceipt: document.getElementById('btn-print-receipt'),
    
    // Receipt Fields
    receiptTicketId: document.getElementById('receipt-ticket-id'),
    receiptPlate: document.getElementById('receipt-plate'),
    receiptType: document.getElementById('receipt-type'),
    receiptSlot: document.getElementById('receipt-slot'),
    receiptOwner: document.getElementById('receipt-owner'),
    receiptTimeIn: document.getElementById('receipt-time-in'),
    receiptTimeOut: document.getElementById('receipt-time-out'),
    receiptDuration: document.getElementById('receipt-duration'),
    receiptTotalCost: document.getElementById('receipt-total-cost'),
    receiptQrCode: document.getElementById('receipt-qr-code'),
    
    // QR Code Scanner Simulation
    scanQrInput: document.getElementById('scan-qr-input')
};

// Temp holder for current checkout transaction
let activeCheckoutTransaction = null;

// Initialization
document.addEventListener('DOMContentLoaded', async () => {
    await loadState();
    setupEventListeners();
    startClock();
    refreshUI();
    
    // Live update durations for active parkings every 10 seconds
    setInterval(updateActiveDurations, 10000);
});

// Load state from PHP backend API
async function loadState() {
    try {
        const res = await fetch(`${API_URL}?action=get_state`);
        if (!res.ok) throw new Error("Gagal memuat status dari server.");
        const data = await res.json();
        
        state.activeParkings = data.activeParkings || [];
        state.parkingHistory = data.parkingHistory || [];
    } catch (err) {
        console.error(err);
        showToast("Error database: Tidak bisa terhubung ke server PHP!", true);
    }
}

// Setup Event Listeners
function setupEventListeners() {
    // Navigation routing
    elements.navDashboard.addEventListener('click', (e) => switchView('dashboard', e));
    elements.navMap.addEventListener('click', (e) => switchView('map', e));
    elements.navHistory.addEventListener('click', (e) => switchView('history', e));
    elements.btnViewFullMap.addEventListener('click', (e) => switchView('map', e));
    
    // Form handlers
    elements.typeMobilRadio.addEventListener('change', populateSlotOptions);
    elements.typeMotorRadio.addEventListener('change', populateSlotOptions);
    elements.checkinForm.addEventListener('submit', handleCheckIn);
    
    // Format plate numbers to uppercase
    elements.plateInput.addEventListener('input', (e) => {
        let val = e.target.value.toUpperCase();
        e.target.value = val;
        elements.plateError.style.display = 'none';
    });

    // Search filters
    elements.searchActive.addEventListener('input', filterActiveTable);
    elements.searchHistory.addEventListener('input', filterHistoryTable);
    
    // Clear logs
    elements.btnClearHistory.addEventListener('click', handleClearHistory);
    
    // Entry Ticket Modal controls
    elements.btnCloseEntryModal.addEventListener('click', hideEntryModal);
    elements.btnCloseEntryTicketBtn.addEventListener('click', hideEntryModal);
    elements.entryTicketModal.addEventListener('click', (e) => {
        if (e.target === elements.entryTicketModal) hideEntryModal();
    });
    elements.btnPrintEntryTicket.addEventListener('click', () => window.print());
    
    // Checkout Modal controls
    elements.btnCloseModal.addEventListener('click', hideModal);
    elements.checkoutModal.addEventListener('click', (e) => {
        if (e.target === elements.checkoutModal) hideModal();
    });
    elements.btnConfirmPayment.addEventListener('click', handleConfirmPayment);
    elements.btnPrintReceipt.addEventListener('click', () => window.print());
    
    // Ticket QR Code Scanner Simulation
    elements.scanQrInput.addEventListener('input', handleScannerInput);
}

// System Time Clock
function startClock() {
    const updateTime = () => {
        const now = new Date();
        
        // Date Format: DD MMM YYYY
        const optionsDate = { day: '2-digit', month: 'short', year: 'numeric' };
        elements.currentDateSpan.textContent = now.toLocaleDateString('id-ID', optionsDate);
        
        // Time Format: HH:MM:SS
        elements.currentTimeSpan.textContent = now.toLocaleTimeString('id-ID', { hour12: false });
    };
    
    updateTime();
    setInterval(updateTime, 1000);
}

// Switch dashboard tabs/views
async function switchView(viewName, e) {
    if (e) e.preventDefault();
    
    // Remove active state from menu items
    [elements.navDashboard, elements.navMap, elements.navHistory].forEach(el => el.classList.remove('active'));
    // Hide all views
    [elements.viewDashboard, elements.viewMap, elements.viewHistory].forEach(el => el.classList.remove('active-view'));
    
    if (viewName === 'dashboard') {
        elements.navDashboard.classList.add('active');
        elements.viewDashboard.classList.add('active-view');
        elements.pageTitle.textContent = "Dashboard Utama";
        elements.pageSubtitle.textContent = "Sistem monitoring aktivitas perparkiran real-time";
    } else if (viewName === 'map') {
        elements.navMap.classList.add('active');
        elements.viewMap.classList.add('active-view');
        elements.pageTitle.textContent = "Peta Slot Parkir";
        elements.pageSubtitle.textContent = "Status kapasitas area parkir Mobil & Motor secara visual";
    } else if (viewName === 'history') {
        elements.navHistory.classList.add('active');
        elements.viewHistory.classList.add('active-view');
        elements.pageTitle.textContent = "Riwayat Transaksi";
        elements.pageSubtitle.textContent = "Catatan rekaman transaksi parkir selesai & laporan keuangan";
    }
    
    await loadState();
    refreshUI();
}

// Populate Slot Select Options depending on vehicle type
function populateSlotOptions() {
    const selectedType = getSelectedVehicleType();
    const allSlotsForType = SLOTS_CONFIG[selectedType];
    const occupiedSlots = state.activeParkings
        .filter(p => p.vehicleType === selectedType)
        .map(p => p.slotId);
        
    const freeSlots = allSlotsForType.filter(slot => !occupiedSlots.includes(slot));
    
    // Keep the "Auto" option
    elements.slotSelect.innerHTML = '<option value="auto">Alokasi Otomatis (Rekomendasi)</option>';
    
    freeSlots.forEach(slot => {
        const option = document.createElement('option');
        option.value = slot;
        option.textContent = `${slot} (Tersedia)`;
        elements.slotSelect.appendChild(option);
    });
}

function getSelectedVehicleType() {
    return elements.typeMobilRadio.checked ? "Mobil" : "Motor";
}

// Check-In Form Submit Handler
async function handleCheckIn(e) {
    e.preventDefault();
    
    const rawPlate = elements.plateInput.value.trim().toUpperCase();
    const type = getSelectedVehicleType();
    const rawSlot = elements.slotSelect.value;
    const ownerName = elements.ownerInput.value.trim() || "-";
    
    // Validate Plate format (Standard Indo format: e.g. B 1234 ABC, AB 5678 CD)
    const plateRegex = /^[A-Z]{1,2}\s\d{1,4}\s[A-Z]{1,3}$/;
    
    let formattedPlate = rawPlate;
    if (!plateRegex.test(rawPlate)) {
        const cleanVal = rawPlate.replace(/\s+/g, '');
        const autoFormatted = cleanVal.replace(/^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/, '$1 $2 $3');
        if (plateRegex.test(autoFormatted)) {
            formattedPlate = autoFormatted;
        } else {
            elements.plateError.style.display = 'block';
            elements.plateInput.focus();
            return;
        }
    }
    
    // Check if plate already active
    const isAlreadyParked = state.activeParkings.some(p => p.plateNumber === formattedPlate);
    if (isAlreadyParked) {
        showToast(`Kendaraan ${formattedPlate} sudah terparkir aktif!`, true);
        return;
    }
    
    // Find slot
    let finalSlotId = "";
    const occupiedSlots = state.activeParkings.map(p => p.slotId);
    
    if (rawSlot === 'auto') {
        const eligibleSlots = SLOTS_CONFIG[type];
        const freeSlot = eligibleSlots.find(s => !occupiedSlots.includes(s));
        
        if (!freeSlot) {
            showToast(`Maaf, slot parkir untuk ${type} sudah penuh!`, true);
            return;
        }
        finalSlotId = freeSlot;
    } else {
        if (occupiedSlots.includes(rawSlot)) {
            showToast(`Slot ${rawSlot} sudah terisi! Silakan pilih slot lain.`, true);
            return;
        }
        finalSlotId = rawSlot;
    }
    
    const ticketId = `SP-${Date.now().toString().slice(-6)}`;
    const entryTime = new Date().toISOString();
    
    const newParking = {
        ticketId: ticketId,
        plateNumber: formattedPlate,
        vehicleType: type,
        slotId: finalSlotId,
        ownerName: ownerName,
        entryTime: entryTime
    };
    
    // Send to PHP Backend API
    try {
        const res = await fetch(`${API_URL}?action=check_in`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newParking)
        });
        
        const result = await res.json();
        
        if (!res.ok) {
            throw new Error(result.error || "Gagal check-in kendaraan.");
        }
        
        // Show success entry ticket popup
        showEntryTicketModal(newParking);
        
        elements.checkinForm.reset();
        
        // Reload data
        await loadState();
        refreshUI();
        
    } catch (err) {
        console.error(err);
        showToast(err.message || "Gagal memproses check-in database.", true);
    }
}

// Show the Printed Ticket Modal for Entry
function showEntryTicketModal(parkingItem) {
    elements.entryTicketId.textContent = parkingItem.ticketId;
    elements.entryReceiptPlate.textContent = parkingItem.plateNumber;
    elements.entryReceiptType.textContent = parkingItem.vehicleType;
    elements.entryReceiptSlot.textContent = parkingItem.slotId;
    elements.entryReceiptOwner.textContent = parkingItem.ownerName;
    elements.entryReceiptTimeIn.textContent = formatDateString(parkingItem.entryTime);
    
    // Load QR Code dynamically from generator API
    const qrData = encodeURIComponent(parkingItem.ticketId);
    elements.entryQrCode.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qrData}`;
    
    elements.entryTicketModal.classList.add('active');
}

function hideEntryModal() {
    elements.entryTicketModal.classList.remove('active');
}

// Format currency Rupiah helper
function formatRupiah(number) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(number);
}

// Date formatter helper (DD/MM/YYYY HH:MM)
function formatDateString(isoString) {
    const d = new Date(isoString);
    const pad = (n) => n.toString().padStart(2, '0');
    
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = d.getFullYear();
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

// Calculate Duration & Fee
function calculateParkingFee(entryTimeIso, vehicleType) {
    const inTime = new Date(entryTimeIso);
    const outTime = new Date();
    
    const diffMs = outTime - inTime;
    const diffMins = Math.max(1, Math.floor(diffMs / 60000)); // Min 1 min
    
    const hours = diffMins / 60;
    const hoursCharged = Math.ceil(hours);
    
    const rate = TARIFFS[vehicleType];
    const totalCost = hoursCharged * rate;
    
    return {
        durationMinutes: diffMins,
        hoursCharged: hoursCharged,
        totalCost: totalCost
    };
}

// Format duration text readable
function formatDuration(totalMins) {
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    
    let parts = [];
    if (hrs > 0) parts.push(`${hrs} jam`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins} menit`);
    
    return parts.join(' ');
}

// Refresh all UI elements
function refreshUI() {
    refreshStats();
    populateSlotOptions();
    renderSlotMaps();
    renderActiveTable();
    renderHistoryTable();
}

// Refresh stats counters
function refreshStats() {
    const totalCapacity = SLOTS_CONFIG.Mobil.length + SLOTS_CONFIG.Motor.length;
    const activeCount = state.activeParkings.length;
    const availableCount = totalCapacity - activeCount;
    
    const activeMobil = state.activeParkings.filter(p => p.vehicleType === 'Mobil').length;
    const activeMotor = state.activeParkings.filter(p => p.vehicleType === 'Motor').length;
    
    const freeMobil = SLOTS_CONFIG.Mobil.length - activeMobil;
    const freeMotor = SLOTS_CONFIG.Motor.length - activeMotor;
    
    const earningsSum = state.parkingHistory.reduce((sum, h) => sum + h.totalCost, 0);
    const occupancyPercentage = totalCapacity > 0 ? Math.round((activeCount / totalCapacity) * 100) : 0;
    
    elements.statActiveCount.textContent = activeCount;
    elements.statAvailableCount.textContent = availableCount;
    elements.statAvailableDetail.textContent = `${freeMobil} Mobil | ${freeMotor} Motor`;
    elements.statEarnings.textContent = formatRupiah(earningsSum);
    elements.statOccupancy.textContent = `${occupancyPercentage}%`;
    elements.statOccupancyProgress.style.width = `${occupancyPercentage}%`;
}

// Render slot maps
function renderSlotMaps() {
    elements.quickSlotsGrid.innerHTML = '';
    const allSlots = [...SLOTS_CONFIG.Mobil, ...SLOTS_CONFIG.Motor];
    allSlots.forEach(slotId => {
        const isMobil = slotId.startsWith('A');
        const activeItem = state.activeParkings.find(p => p.slotId === slotId);
        const card = createSlotCard(slotId, activeItem, isMobil ? "Mobil" : "Motor");
        elements.quickSlotsGrid.appendChild(card);
    });
    
    elements.slotsAreaMobil.innerHTML = '';
    SLOTS_CONFIG.Mobil.forEach(slotId => {
        const activeItem = state.activeParkings.find(p => p.slotId === slotId);
        const card = createFullSlotCard(slotId, activeItem);
        elements.slotsAreaMobil.appendChild(card);
    });
    
    elements.slotsAreaMotor.innerHTML = '';
    SLOTS_CONFIG.Motor.forEach(slotId => {
        const activeItem = state.activeParkings.find(p => p.slotId === slotId);
        const card = createFullSlotCard(slotId, activeItem);
        elements.slotsAreaMotor.appendChild(card);
    });
}

function createSlotCard(slotId, activeItem, type) {
    const div = document.createElement('div');
    div.className = `parking-slot-card ${activeItem ? 'status-occupied' : 'status-free'}`;
    
    div.innerHTML = `
        <span class="slot-id">${slotId}</span>
        <span class="slot-vehicle-info">${activeItem ? activeItem.vehicleType : type}</span>
    `;
    
    div.addEventListener('click', () => {
        if (activeItem) {
            triggerCheckout(activeItem);
        } else {
            preselectFormSlot(slotId, type);
        }
    });
    
    return div;
}

function createFullSlotCard(slotId, activeItem) {
    const div = document.createElement('div');
    div.className = `parking-slot-card ${activeItem ? 'status-occupied' : 'status-free'}`;
    
    if (activeItem) {
        div.innerHTML = `
            <span class="slot-id">${slotId}</span>
            <span class="slot-plate">${activeItem.plateNumber}</span>
        `;
    } else {
        div.innerHTML = `
            <span class="slot-id">${slotId}</span>
            <span class="slot-plate" style="background:none; border: 1px dashed rgba(255,255,255,0.15)">KOSONG</span>
        `;
    }
    
    div.addEventListener('click', () => {
        if (activeItem) {
            triggerCheckout(activeItem);
        } else {
            const isMobil = slotId.startsWith('A');
            preselectFormSlot(slotId, isMobil ? "Mobil" : "Motor");
            switchView('dashboard');
            elements.plateInput.focus();
        }
    });
    
    return div;
}

function preselectFormSlot(slotId, vehicleType) {
    if (vehicleType === "Mobil") {
        elements.typeMobilRadio.checked = true;
    } else {
        elements.typeMotorRadio.checked = true;
    }
    populateSlotOptions();
    elements.slotSelect.value = slotId;
}

function renderActiveTable() {
    elements.activeTbody.innerHTML = '';
    
    if (state.activeParkings.length === 0) {
        elements.activeTbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 32px;">
                    Tidak ada kendaraan parkir aktif saat ini.
                </td>
            </tr>
        `;
        return;
    }
    
    state.activeParkings.forEach(p => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-plate', p.plateNumber);
        tr.setAttribute('data-slot', p.slotId);
        tr.setAttribute('data-owner', p.ownerName);
        
        const badgeClass = p.vehicleType === 'Mobil' ? 'badge-mobil' : 'badge-motor';
        
        const inDate = new Date(p.entryTime);
        const durationMins = Math.max(1, Math.floor((new Date() - inDate) / 60000));
        
        tr.innerHTML = `
            <td><strong>${p.plateNumber}</strong></td>
            <td><span class="badge ${badgeClass}">${p.vehicleType}</span></td>
            <td><span class="badge badge-slot">${p.slotId}</span></td>
            <td>${p.ownerName}</td>
            <td>${formatDateString(p.entryTime)}</td>
            <td class="duration-cell" data-entry="${p.entryTime}">${formatDuration(durationMins)}</td>
            <td style="text-align: right;">
                <button class="btn btn-sm btn-ghost btn-checkout-row">Checkout</button>
            </td>
        `;
        
        tr.querySelector('.btn-checkout-row').addEventListener('click', () => triggerCheckout(p));
        elements.activeTbody.appendChild(tr);
    });
}

function updateActiveDurations() {
    const cells = document.querySelectorAll('.duration-cell');
    cells.forEach(cell => {
        const entryIso = cell.getAttribute('data-entry');
        const inDate = new Date(entryIso);
        const diffMins = Math.max(1, Math.floor((new Date() - inDate) / 60000));
        cell.textContent = formatDuration(diffMins);
    });
}

function renderHistoryTable() {
    elements.historyTbody.innerHTML = '';
    const sortedHistory = [...state.parkingHistory].reverse();
    
    if (sortedHistory.length === 0) {
        elements.historyTbody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; color: var(--text-muted); padding: 32px;">
                    Belum ada riwayat transaksi selesai.
                </td>
            </tr>
        `;
        return;
    }
    
    sortedHistory.forEach(h => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-plate', h.plateNumber);
        tr.setAttribute('data-slot', h.slotId);
        tr.setAttribute('data-owner', h.ownerName);
        
        const badgeClass = h.vehicleType === 'Mobil' ? 'badge-mobil' : 'badge-motor';
        
        tr.innerHTML = `
            <td><strong>${h.plateNumber}</strong></td>
            <td><span class="badge ${badgeClass}">${h.vehicleType}</span></td>
            <td><span class="badge badge-slot">${h.slotId}</span></td>
            <td>${h.ownerName}</td>
            <td>${formatDateString(h.entryTime)}</td>
            <td>${formatDateString(h.exitTime)}</td>
            <td>${formatDuration(h.durationMinutes)}</td>
            <td style="text-align: right; font-weight: 700; color: var(--color-green)">${formatRupiah(h.totalCost)}</td>
        `;
        
        elements.historyTbody.appendChild(tr);
    });
}

// Trigger checkout modal
function triggerCheckout(parkingSession) {
    const calc = calculateParkingFee(parkingSession.entryTime, parkingSession.vehicleType);
    const exitTimeIso = new Date().toISOString();
    
    activeCheckoutTransaction = {
        ...parkingSession,
        exitTime: exitTimeIso,
        durationMinutes: calc.durationMinutes,
        totalCost: calc.totalCost
    };
    
    elements.receiptTicketId.textContent = activeCheckoutTransaction.ticketId;
    elements.receiptPlate.textContent = activeCheckoutTransaction.plateNumber;
    elements.receiptType.textContent = activeCheckoutTransaction.vehicleType;
    elements.receiptSlot.textContent = activeCheckoutTransaction.slotId;
    elements.receiptOwner.textContent = activeCheckoutTransaction.ownerName;
    elements.receiptTimeIn.textContent = formatDateString(activeCheckoutTransaction.entryTime);
    elements.receiptTimeOut.textContent = formatDateString(activeCheckoutTransaction.exitTime);
    elements.receiptDuration.textContent = formatDuration(activeCheckoutTransaction.durationMinutes);
    elements.receiptTotalCost.textContent = formatRupiah(activeCheckoutTransaction.totalCost);
    
    // Generate QR Code for checkout ticket
    const qrData = encodeURIComponent(`TICKET:${activeCheckoutTransaction.ticketId}|COST:${activeCheckoutTransaction.totalCost}`);
    elements.receiptQrCode.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qrData}`;
    
    elements.checkoutModal.classList.add('active');
}

function hideModal() {
    elements.checkoutModal.classList.remove('active');
    activeCheckoutTransaction = null;
}

// Confirm checkout payment to DB
async function handleConfirmPayment() {
    if (!activeCheckoutTransaction) return;
    
    try {
        const res = await fetch(`${API_URL}?action=check_out`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(activeCheckoutTransaction)
        });
        
        const result = await res.json();
        
        if (!res.ok) {
            throw new Error(result.error || "Gagal checkout kendaraan.");
        }
        
        showToast(`Transaksi Selesai! Pembayaran ${formatRupiah(activeCheckoutTransaction.totalCost)} untuk kendaraan ${activeCheckoutTransaction.plateNumber} sukses.`);
        
        hideModal();
        await loadState();
        refreshUI();
        
    } catch (err) {
        console.error(err);
        showToast(err.message || "Gagal menyimpan transaksi ke database.", true);
    }
}

// Scanner Simulation Input handler
function handleScannerInput(e) {
    const val = e.target.value.trim().toUpperCase();
    if (!val) return;
    
    // Scan by Ticket ID or clean Plate number
    const found = state.activeParkings.find(p => 
        p.ticketId.toUpperCase() === val || 
        p.plateNumber.replace(/\s+/g, '').toUpperCase() === val.replace(/\s+/g, '').toUpperCase()
    );
    
    if (found) {
        triggerCheckout(found);
        e.target.value = ''; // clear scanner bar
        showToast(`Scanner QR: Tiket ditemukan untuk plat ${found.plateNumber}`);
    }
}

// Toast notification banner
let toastTimeout;
function showToast(message, isError = false) {
    clearTimeout(toastTimeout);
    
    elements.toastMessage.textContent = message;
    
    if (isError) {
        elements.toast.classList.add('toast-error');
        elements.toast.querySelector('.toast-icon').textContent = '✗';
    } else {
        elements.toast.classList.remove('toast-error');
        elements.toast.querySelector('.toast-icon').textContent = '✓';
    }
    
    elements.toast.classList.add('active');
    
    toastTimeout = setTimeout(() => {
        elements.toast.classList.remove('active');
    }, 4000);
}

// Local Search Filters
function filterActiveTable(e) {
    const query = e.target.value.toLowerCase().trim();
    const rows = elements.activeTbody.querySelectorAll('tr');
    
    rows.forEach(row => {
        if (row.cells.length < 2) return;
        
        const plate = row.getAttribute('data-plate').toLowerCase();
        const slot = row.getAttribute('data-slot').toLowerCase();
        const owner = row.getAttribute('data-owner').toLowerCase();
        
        if (plate.includes(query) || slot.includes(query) || owner.includes(query)) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

function filterHistoryTable(e) {
    const query = e.target.value.toLowerCase().trim();
    const rows = elements.historyTbody.querySelectorAll('tr');
    
    rows.forEach(row => {
        if (row.cells.length < 2) return;
        
        const plate = row.getAttribute('data-plate').toLowerCase();
        const slot = row.getAttribute('data-slot').toLowerCase();
        const owner = row.getAttribute('data-owner').toLowerCase();
        
        if (plate.includes(query) || slot.includes(query) || owner.includes(query)) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

// Truncate transaction log database history
async function handleClearHistory() {
    if (state.parkingHistory.length === 0) {
        showToast("Riwayat transaksi sudah bersih!", true);
        return;
    }
    
    if (confirm("Apakah Anda yakin ingin menghapus semua data riwayat transaksi? Ini akan menghapus data permanen di database MySQL.")) {
        try {
            const res = await fetch(`${API_URL}?action=clear_history`, { method: 'POST' });
            const result = await res.json();
            
            if (!res.ok) {
                throw new Error(result.error || "Gagal menghapus riwayat.");
            }
            
            showToast("Seluruh riwayat transaksi di database telah dibersihkan.");
            await loadState();
            refreshUI();
            
        } catch (err) {
            console.error(err);
            showToast(err.message || "Gagal membersihkan riwayat database.", true);
        }
    }
}
