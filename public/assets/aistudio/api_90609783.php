<?php
/**
 * SmartPark Hub API - MySQL Database Connector
 */

// Enable CORS for frontend file-level access
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

// Handle preflight OPTIONS requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// Database Credentials
$host = "localhost";
$username = "root";
$password = "";
$dbname = "db_parkir";

// 1. Initial connection (without selecting DB) to create it if it doesn't exist
$conn = new mysqli($host, $username, $password);

if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(["error" => "Koneksi ke MySQL Server gagal: " . $conn->connect_error]);
    exit();
}

// Create database if not exists
$sql_create_db = "CREATE DATABASE IF NOT EXISTS `$dbname` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci";
if (!$conn->query($sql_create_db)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat database: " . $conn->error]);
    exit();
}

// Select Database
$conn->select_db($dbname);

// Create Table parkir_aktif if not exists
$sql_table_aktif = "CREATE TABLE IF NOT EXISTS `parkir_aktif` (
    `ticketId` VARCHAR(50) NOT NULL PRIMARY KEY,
    `plateNumber` VARCHAR(20) NOT NULL UNIQUE,
    `vehicleType` VARCHAR(10) NOT NULL,
    `slotId` VARCHAR(10) NOT NULL UNIQUE,
    `ownerName` VARCHAR(100) DEFAULT '-',
    `entryTime` DATETIME NOT NULL,
    `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;";

if (!$conn->query($sql_table_aktif)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat tabel parkir_aktif: " . $conn->error]);
    exit();
}

// Create Table riwayat_parkir if not exists
$sql_table_riwayat = "CREATE TABLE IF NOT EXISTS `riwayat_parkir` (
    `ticketId` VARCHAR(50) NOT NULL PRIMARY KEY,
    `plateNumber` VARCHAR(20) NOT NULL,
    `vehicleType` VARCHAR(10) NOT NULL,
    `slotId` VARCHAR(10) NOT NULL,
    `ownerName` VARCHAR(100) DEFAULT '-',
    `entryTime` DATETIME NOT NULL,
    `exitTime` DATETIME NOT NULL,
    `durationMinutes` INT NOT NULL,
    `totalCost` INT NOT NULL,
    `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;";

if (!$conn->query($sql_table_riwayat)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat tabel riwayat_parkir: " . $conn->error]);
    exit();
}

// 2. Routing requests based on action URL parameter
$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'get_state':
        getState($conn);
        break;
        
    case 'check_in':
        handleCheckIn($conn);
        break;
        
    case 'check_out':
        handleCheckOut($conn);
        break;
        
    case 'clear_history':
        handleClearHistory($conn);
        break;
        
    default:
        http_response_code(400);
        echo json_encode(["error" => "Aksi tidak dikenal atau parameter 'action' kosong."]);
        break;
}

$conn->close();

/**
 * Fetch active parkings and transaction history
 */
function getState($conn) {
    $active = [];
    $history = [];
    
    // Get active parkings
    $res_active = $conn->query("SELECT * FROM `parkir_aktif` ORDER BY `entryTime` ASC");
    if ($res_active) {
        while ($row = $res_active->fetch_assoc()) {
            $active[] = [
                "ticketId" => $row['ticketId'],
                "plateNumber" => $row['plateNumber'],
                "vehicleType" => $row['vehicleType'],
                "slotId" => $row['slotId'],
                "ownerName" => $row['ownerName'],
                "entryTime" => (new DateTime($row['entryTime']))->format(DateTime::ATOM) // return standard ISO 8601
            ];
        }
    }
    
    // Get transaction history
    $res_history = $conn->query("SELECT * FROM `riwayat_parkir` ORDER BY `exitTime` ASC");
    if ($res_history) {
        while ($row = $res_history->fetch_assoc()) {
            $history[] = [
                "ticketId" => $row['ticketId'],
                "plateNumber" => $row['plateNumber'],
                "vehicleType" => $row['vehicleType'],
                "slotId" => $row['slotId'],
                "ownerName" => $row['ownerName'],
                "entryTime" => (new DateTime($row['entryTime']))->format(DateTime::ATOM),
                "exitTime" => (new DateTime($row['exitTime']))->format(DateTime::ATOM),
                "durationMinutes" => intval($row['durationMinutes']),
                "totalCost" => intval($row['totalCost'])
            ];
        }
    }
    
    echo json_encode([
        "activeParkings" => $active,
        "parkingHistory" => $history
    ]);
}

/**
 * Handle new vehicle check-in
 */
function handleCheckIn($conn) {
    // Only accept POST requests
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(["error" => "Metode Request tidak diizinkan."]);
        return;
    }
    
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!$input || empty($input['ticketId']) || empty($input['plateNumber']) || empty($input['vehicleType']) || empty($input['slotId'])) {
        http_response_code(400);
        echo json_encode(["error" => "Data input tidak lengkap atau tidak valid."]);
        return;
    }
    
    $ticketId = $conn->real_escape_string($input['ticketId']);
    $plateNumber = $conn->real_escape_string($input['plateNumber']);
    $vehicleType = $conn->real_escape_string($input['vehicleType']);
    $slotId = $conn->real_escape_string($input['slotId']);
    $ownerName = isset($input['ownerName']) ? $conn->real_escape_string($input['ownerName']) : '-';
    
    // Convert entryTime from ISO standard to SQL format YYYY-MM-DD HH:MM:SS
    $entryTime = new DateTime($input['entryTime']);
    $sql_entryTime = $entryTime->format('Y-m-d H:i:s');
    
    // Double check if slot is already occupied
    $check_slot = $conn->query("SELECT `ticketId` FROM `parkir_aktif` WHERE `slotId` = '$slotId'");
    if ($check_slot && $check_slot->num_rows > 0) {
        http_response_code(409);
        echo json_encode(["error" => "Slot $slotId sudah terisi oleh kendaraan lain."]);
        return;
    }
    
    // Double check if plate is already parked
    $check_plate = $conn->query("SELECT `ticketId` FROM `parkir_aktif` WHERE `plateNumber` = '$plateNumber'");
    if ($check_plate && $check_plate->num_rows > 0) {
        http_response_code(409);
        echo json_encode(["error" => "Kendaraan dengan plat $plateNumber sudah berada di dalam area parkir."]);
        return;
    }
    
    // Insert statement
    $stmt = $conn->prepare("INSERT INTO `parkir_aktif` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`) VALUES (?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("ssssss", $ticketId, $plateNumber, $vehicleType, $slotId, $ownerName, $sql_entryTime);
    
    if ($stmt->execute()) {
        echo json_encode(["success" => true, "message" => "Check-in berhasil disimpan ke database."]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Gagal menyimpan check-in: " . $stmt->error]);
    }
    $stmt->close();
}

/**
 * Handle vehicle check-out and transaction record migration
 */
function handleCheckOut($conn) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(["error" => "Metode Request tidak diizinkan."]);
        return;
    }
    
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!$input || empty($input['ticketId'])) {
        http_response_code(400);
        echo json_encode(["error" => "Data input tidak lengkap atau tidak valid."]);
        return;
    }
    
    $ticketId = $conn->real_escape_string($input['ticketId']);
    
    // Check if parking session exists in active
    $query_session = $conn->query("SELECT * FROM `parkir_aktif` WHERE `ticketId` = '$ticketId'");
    if (!$query_session || $query_session->num_rows === 0) {
        http_response_code(404);
        echo json_encode(["error" => "Sesi parkir aktif tidak ditemukan untuk tiket: $ticketId."]);
        return;
    }
    
    $session = $query_session->fetch_assoc();
    
    // Set exitTime, calculate duration and cost on backend or accept from frontend
    $exitTime = new DateTime($input['exitTime']);
    $sql_exitTime = $exitTime->format('Y-m-d H:i:s');
    $sql_entryTime = (new DateTime($session['entryTime']))->format('Y-m-d H:i:s');
    
    $durationMinutes = intval($input['durationMinutes']);
    $totalCost = intval($input['totalCost']);
    
    // Transaction Block
    $conn->begin_transaction();
    
    try {
        // 1. Insert into history
        $stmt_ins = $conn->prepare("INSERT INTO `riwayat_parkir` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`, `exitTime`, `durationMinutes`, `totalCost`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt_ins->bind_param("sssssssi-", 
            $session['ticketId'], 
            $session['plateNumber'], 
            $session['vehicleType'], 
            $session['slotId'], 
            $session['ownerName'], 
            $sql_entryTime, 
            $sql_exitTime, 
            $durationMinutes, 
            $totalCost
        );
        $stmt_ins->execute();
        $stmt_ins->close();
        
        // 2. Delete from active
        $conn->query("DELETE FROM `parkir_aktif` WHERE `ticketId` = '$ticketId'");
        
        // Commit
        $conn->commit();
        echo json_encode(["success" => true, "message" => "Checkout berhasil disimpan ke database."]);
        
    } catch (Exception $e) {
        $conn->rollback();
        http_response_code(500);
        echo json_encode(["error" => "Gagal memproses checkout: " . $e->getMessage()]);
    }
}

/**
 * Handle clearing transaction history
 */
function handleClearHistory($conn) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(["error" => "Metode Request tidak diizinkan."]);
        return;
    }
    
    if ($conn->query("TRUNCATE TABLE `riwayat_parkir`")) {
        echo json_encode(["success" => true, "message" => "Seluruh riwayat transaksi telah dihapus dari database."]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Gagal menghapus riwayat transaksi: " . $conn->error]);
    }
}
?>
