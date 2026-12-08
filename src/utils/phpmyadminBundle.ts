export function generatePhpMyAdminSql(databaseName = 'db_parkir'): string {
  const safeDb = /^[a-zA-Z0-9_]{1,64}$/.test(databaseName) ? databaseName : 'db_parkir';
  return `-- SmartPark Hub - Skema Database MySQL untuk phpMyAdmin
-- Cara pakai: Buka phpMyAdmin -> Tab "Import" -> Pilih file .sql ini -> Klik "Import"

CREATE DATABASE IF NOT EXISTS \`${safeDb}\`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE \`${safeDb}\`;

CREATE TABLE IF NOT EXISTS \`parkir_aktif\` (
  \`ticketId\` VARCHAR(50) NOT NULL PRIMARY KEY,
  \`plateNumber\` VARCHAR(20) NOT NULL UNIQUE,
  \`vehicleType\` VARCHAR(10) NOT NULL,
  \`slotId\` VARCHAR(10) NOT NULL UNIQUE,
  \`ownerName\` VARCHAR(100) DEFAULT '-',
  \`entryTime\` DATETIME NOT NULL,
  \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`riwayat_parkir\` (
  \`ticketId\` VARCHAR(50) NOT NULL PRIMARY KEY,
  \`plateNumber\` VARCHAR(20) NOT NULL,
  \`vehicleType\` VARCHAR(10) NOT NULL,
  \`slotId\` VARCHAR(10) NOT NULL,
  \`ownerName\` VARCHAR(100) DEFAULT '-',
  \`entryTime\` DATETIME NOT NULL,
  \`exitTime\` DATETIME NOT NULL,
  \`durationMinutes\` INT NOT NULL,
  \`totalCost\` INT NOT NULL,
  \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX \`idx_riwayat_exitTime\` (\`exitTime\`),
  INDEX \`idx_riwayat_plateNumber\` (\`plateNumber\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;
}

export function generateFixedApiPhp(config?: {
  host?: string;
  port?: number;
  user?: string;
  database?: string;
}): string {
  const host = (config?.host || 'localhost').replace(/[^a-zA-Z0-9._-]/g, '');
  const port = Number.isFinite(config?.port) ? Number(config?.port) : 3306;
  const user = (config?.user || 'root').replace(/[^a-zA-Z0-9_.-]/g, '');
  const db = config?.database && /^[a-zA-Z0-9_]{1,64}$/.test(config.database) ? config.database : 'db_parkir';

  return `<?php
/**
 * SmartPark Hub API - MySQL / phpMyAdmin Connector (Fixed)
 */

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// Kredensial MySQL / phpMyAdmin (isi password jika menggunakan akun ber-password)
$host = getenv('MYSQL_HOST') ?: "${host}";
$port = intval(getenv('MYSQL_PORT') ?: ${port});
$username = getenv('MYSQL_USER') ?: "${user}";
$password = getenv('MYSQL_PASSWORD') ?: "";
$dbname = getenv('MYSQL_DATABASE') ?: "${db}";

$conn = new mysqli($host, $username, $password, "", $port);

if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(["error" => "Koneksi ke MySQL Server gagal: " . $conn->connect_error]);
    exit();
}

$conn->set_charset("utf8mb4");

$sql_create_db = "CREATE DATABASE IF NOT EXISTS \`$dbname\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci";
if (!$conn->query($sql_create_db)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat database: " . $conn->error]);
    exit();
}

$conn->select_db($dbname);

$sql_table_aktif = "CREATE TABLE IF NOT EXISTS \`parkir_aktif\` (
    \`ticketId\` VARCHAR(50) NOT NULL PRIMARY KEY,
    \`plateNumber\` VARCHAR(20) NOT NULL UNIQUE,
    \`vehicleType\` VARCHAR(10) NOT NULL,
    \`slotId\` VARCHAR(10) NOT NULL UNIQUE,
    \`ownerName\` VARCHAR(100) DEFAULT '-',
    \`entryTime\` DATETIME NOT NULL,
    \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";

if (!$conn->query($sql_table_aktif)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat tabel parkir_aktif: " . $conn->error]);
    exit();
}

$sql_table_riwayat = "CREATE TABLE IF NOT EXISTS \`riwayat_parkir\` (
    \`ticketId\` VARCHAR(50) NOT NULL PRIMARY KEY,
    \`plateNumber\` VARCHAR(20) NOT NULL,
    \`vehicleType\` VARCHAR(10) NOT NULL,
    \`slotId\` VARCHAR(10) NOT NULL,
    \`ownerName\` VARCHAR(100) DEFAULT '-',
    \`entryTime\` DATETIME NOT NULL,
    \`exitTime\` DATETIME NOT NULL,
    \`durationMinutes\` INT NOT NULL,
    \`totalCost\` INT NOT NULL,
    \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";

if (!$conn->query($sql_table_riwayat)) {
    http_response_code(500);
    echo json_encode(["error" => "Gagal membuat tabel riwayat_parkir: " . $conn->error]);
    exit();
}

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'test_connection':
        echo json_encode([
            "success" => true,
            "message" => "Terhubung ke MySQL ($host:$port) & database '$dbname' siap di phpMyAdmin.",
            "serverInfo" => $conn->server_info
        ]);
        break;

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

function getState($conn) {
    $active = [];
    $history = [];

    $res_active = $conn->query("SELECT * FROM \`parkir_aktif\` ORDER BY \`entryTime\` ASC");
    if ($res_active) {
        while ($row = $res_active->fetch_assoc()) {
            $active[] = [
                "ticketId" => $row['ticketId'],
                "plateNumber" => $row['plateNumber'],
                "vehicleType" => $row['vehicleType'],
                "slotId" => $row['slotId'],
                "ownerName" => $row['ownerName'],
                "entryTime" => (new DateTime($row['entryTime']))->format(DateTime::ATOM)
            ];
        }
    }

    $res_history = $conn->query("SELECT * FROM \`riwayat_parkir\` ORDER BY \`exitTime\` ASC");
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

function handleCheckIn($conn) {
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

    $ticketId = trim($input['ticketId']);
    $plateNumber = trim($input['plateNumber']);
    $vehicleType = trim($input['vehicleType']);
    $slotId = trim($input['slotId']);
    $ownerName = isset($input['ownerName']) && trim($input['ownerName']) !== '' ? trim($input['ownerName']) : '-';

    $entryTime = new DateTime($input['entryTime'] ?? 'now');
    $sql_entryTime = $entryTime->format('Y-m-d H:i:s');

    $stmt_slot = $conn->prepare("SELECT \`ticketId\` FROM \`parkir_aktif\` WHERE \`slotId\` = ?");
    $stmt_slot->bind_param("s", $slotId);
    $stmt_slot->execute();
    if ($stmt_slot->get_result()->num_rows > 0) {
        http_response_code(409);
        echo json_encode(["error" => "Slot $slotId sudah terisi oleh kendaraan lain."]);
        $stmt_slot->close();
        return;
    }
    $stmt_slot->close();

    $stmt_plate = $conn->prepare("SELECT \`ticketId\` FROM \`parkir_aktif\` WHERE \`plateNumber\` = ?");
    $stmt_plate->bind_param("s", $plateNumber);
    $stmt_plate->execute();
    if ($stmt_plate->get_result()->num_rows > 0) {
        http_response_code(409);
        echo json_encode(["error" => "Kendaraan dengan plat $plateNumber sudah berada di dalam area parkir."]);
        $stmt_plate->close();
        return;
    }
    $stmt_plate->close();

    $stmt = $conn->prepare("INSERT INTO \`parkir_aktif\` (\`ticketId\`, \`plateNumber\`, \`vehicleType\`, \`slotId\`, \`ownerName\`, \`entryTime\`) VALUES (?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("ssssss", $ticketId, $plateNumber, $vehicleType, $slotId, $ownerName, $sql_entryTime);

    if ($stmt->execute()) {
        echo json_encode(["success" => true, "message" => "Check-in berhasil disimpan ke database."]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Gagal menyimpan check-in: " . $stmt->error]);
    }
    $stmt->close();
}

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

    $ticketId = trim($input['ticketId']);

    $stmt_session = $conn->prepare("SELECT * FROM \`parkir_aktif\` WHERE \`ticketId\` = ?");
    $stmt_session->bind_param("s", $ticketId);
    $stmt_session->execute();
    $res_session = $stmt_session->get_result();

    if (!$res_session || $res_session->num_rows === 0) {
        http_response_code(404);
        echo json_encode(["error" => "Sesi parkir aktif tidak ditemukan untuk tiket: $ticketId."]);
        $stmt_session->close();
        return;
    }

    $session = $res_session->fetch_assoc();
    $stmt_session->close();

    $exitTime = new DateTime($input['exitTime'] ?? 'now');
    $sql_exitTime = $exitTime->format('Y-m-d H:i:s');
    $sql_entryTime = (new DateTime($session['entryTime']))->format('Y-m-d H:i:s');

    $durationMinutes = intval($input['durationMinutes'] ?? 1);
    $totalCost = intval($input['totalCost'] ?? 0);

    $conn->begin_transaction();

    try {
        // Perbaikan: menggunakan "sssssssii" (bukan "sssssssi-")
        $stmt_ins = $conn->prepare("INSERT INTO \`riwayat_parkir\` (\`ticketId\`, \`plateNumber\`, \`vehicleType\`, \`slotId\`, \`ownerName\`, \`entryTime\`, \`exitTime\`, \`durationMinutes\`, \`totalCost\`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt_ins->bind_param(
            "sssssssii",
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

        $stmt_del = $conn->prepare("DELETE FROM \`parkir_aktif\` WHERE \`ticketId\` = ?");
        $stmt_del->bind_param("s", $ticketId);
        $stmt_del->execute();
        $stmt_del->close();

        $conn->commit();
        echo json_encode(["success" => true, "message" => "Checkout berhasil disimpan ke database."]);
    } catch (Exception $e) {
        $conn->rollback();
        http_response_code(500);
        echo json_encode(["error" => "Gagal memproses checkout: " . $e->getMessage()]);
    }
}

function handleClearHistory($conn) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(["error" => "Metode Request tidak diizinkan."]);
        return;
    }

    if ($conn->query("TRUNCATE TABLE \`riwayat_parkir\`")) {
        echo json_encode(["success" => true, "message" => "Seluruh riwayat transaksi telah dihapus dari database."]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Gagal menghapus riwayat transaksi: " . $conn->error]);
    }
}
?>
`;
}
