import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import type {
  ActiveParking,
  DbConfigInput,
  DbConnectionStatus,
  ParkingHistoryItem,
  VehicleType,
} from '../src/types';

interface LocalStore {
  activeParkings: ActiveParking[];
  parkingHistory: ParkingHistoryItem[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_FILE = path.join(DATA_DIR, 'local_parkir.json');

const VALID_DB_NAME = /^[a-zA-Z0-9_]{1,64}$/;
const VALID_HOST = /^[a-zA-Z0-9._:-]{1,255}$/;

function formatDateTimeForMysql(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Format tanggal tidak valid.');
  }
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function mysqlDatetimeToIso(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T'));
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

export function validateDbConfig(input: Partial<DbConfigInput>): DbConfigInput {
  const host = (input.host ?? '').trim();
  const user = (input.user ?? '').trim();
  const password = input.password ?? '';
  const database = (input.database ?? 'db_parkir').trim();
  const portNum = Number(input.port ?? 3306);

  if (!host || !VALID_HOST.test(host)) {
    throw new Error('Host MySQL tidak valid.');
  }
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    throw new Error('Port MySQL harus antara 1 dan 65535.');
  }
  if (!user || user.length > 64) {
    throw new Error('Username MySQL tidak valid.');
  }
  if (!database || !VALID_DB_NAME.test(database)) {
    throw new Error('Nama database hanya boleh berisi huruf, angka, dan underscore (maks 64 karakter).');
  }

  return {
    host,
    port: portNum,
    user,
    password: String(password),
    database,
  };
}

class DatabaseManager {
  private pool: mysql.Pool | null = null;
  private activeConfig: DbConfigInput | null = null;
  private lastError: string | null = null;
  private serverVersion: string | undefined = undefined;
  private lastLatencyMs: number | undefined = undefined;
  private localCache: LocalStore = { activeParkings: [], parkingHistory: [] };

  constructor() {
    this.loadLocalStore();
  }

  private loadLocalStore() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(LOCAL_FILE)) {
        const raw = fs.readFileSync(LOCAL_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<LocalStore>;
        this.localCache = {
          activeParkings: Array.isArray(parsed.activeParkings) ? parsed.activeParkings : [],
          parkingHistory: Array.isArray(parsed.parkingHistory) ? parsed.parkingHistory : [],
        };
      } else {
        this.saveLocalStore();
      }
    } catch {
      this.localCache = { activeParkings: [], parkingHistory: [] };
    }
  }

  private saveLocalStore() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
  }

  async initFromEnv() {
    const envHost = process.env.MYSQL_HOST?.trim();
    if (!envHost) return;

    try {
      const cfg = validateDbConfig({
        host: envHost,
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || 'root',
        password: process.env.MYSQL_PASSWORD || '',
        database: process.env.MYSQL_DATABASE || 'db_parkir',
      });
      await this.connect(cfg);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Gagal auto-connect MySQL dari environment.';
    }
  }

  private async ensureSchemaOnConnection(conn: mysql.Connection, database: string) {
    const escapedDb = mysql.escapeId(database);
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS ${escapedDb} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.query(`USE ${escapedDb}`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`parkir_aktif\` (
        \`ticketId\` VARCHAR(50) NOT NULL PRIMARY KEY,
        \`plateNumber\` VARCHAR(20) NOT NULL UNIQUE,
        \`vehicleType\` VARCHAR(10) NOT NULL,
        \`slotId\` VARCHAR(10) NOT NULL UNIQUE,
        \`ownerName\` VARCHAR(100) DEFAULT '-',
        \`entryTime\` DATETIME NOT NULL,
        \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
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
        \`createdAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async testConnection(rawInput: Partial<DbConfigInput>) {
    const cfg = validateDbConfig(rawInput);
    const start = Date.now();
    let conn: mysql.Connection | null = null;

    try {
      conn = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        connectTimeout: 6000,
      });

      const [versionRows] = await conn.query<mysql.RowDataPacket[]>('SELECT VERSION() AS version');
      const version = String(versionRows[0]?.version || 'MySQL');

      const [dbRows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?',
        [cfg.database]
      );
      const dbExists = dbRows.length > 0;

      let tables = {
        parkir_aktif: { exists: false, count: 0 },
        riwayat_parkir: { exists: false, count: 0 },
      };

      if (dbExists) {
        await conn.query(`USE ${mysql.escapeId(cfg.database)}`);
        tables = await this.inspectTables(conn, cfg.database);
      }

      const latencyMs = Date.now() - start;
      return {
        success: true,
        serverVersion: version,
        latencyMs,
        databaseExists: dbExists,
        tables,
      };
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  private async inspectTables(conn: mysql.Connection | mysql.Pool, database: string) {
    const [tableRows] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('parkir_aktif', 'riwayat_parkir')`,
      [database]
    );
    const existing = new Set(tableRows.map((r: mysql.RowDataPacket) => String(r.TABLE_NAME)));

    let aktifCount = 0;
    let riwayatCount = 0;

    if (existing.has('parkir_aktif')) {
      const [c1] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM `parkir_aktif`');
      aktifCount = Number(c1[0]?.cnt ?? 0);
    }
    if (existing.has('riwayat_parkir')) {
      const [c2] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM `riwayat_parkir`');
      riwayatCount = Number(c2[0]?.cnt ?? 0);
    }

    return {
      parkir_aktif: { exists: existing.has('parkir_aktif'), count: aktifCount },
      riwayat_parkir: { exists: existing.has('riwayat_parkir'), count: riwayatCount },
    };
  }

  async connect(rawInput: Partial<DbConfigInput>) {
    const cfg = validateDbConfig(rawInput);
    const start = Date.now();
    let setupConn: mysql.Connection | null = null;

    try {
      setupConn = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        connectTimeout: 8000,
      });

      const [versionRows] = await setupConn.query<mysql.RowDataPacket[]>('SELECT VERSION() AS version');
      const version = String(versionRows[0]?.version || 'MySQL');

      await this.ensureSchemaOnConnection(setupConn, cfg.database);
      await setupConn.end();
      setupConn = null;

      if (this.pool) {
        await this.pool.end().catch(() => undefined);
      }

      this.pool = mysql.createPool({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        waitForConnections: true,
        connectionLimit: 10,
        connectTimeout: 8000,
      });

      // Verify pool query
      await this.pool.query('SELECT 1');

      this.activeConfig = cfg;
      this.serverVersion = version;
      this.lastLatencyMs = Date.now() - start;
      this.lastError = null;

      return await this.getStatus();
    } catch (err) {
      if (setupConn) {
        await setupConn.end().catch(() => undefined);
      }
      const message = err instanceof Error ? err.message : 'Gagal terhubung ke MySQL.';
      this.lastError = message;
      throw new Error(message);
    }
  }

  async disconnect() {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
      this.pool = null;
    }
    this.activeConfig = null;
    this.serverVersion = undefined;
    this.lastLatencyMs = undefined;
    this.lastError = null;
    return this.getStatus();
  }

  async initSchemaOnActivePool() {
    if (!this.pool || !this.activeConfig) {
      throw new Error('Belum ada koneksi MySQL aktif.');
    }
    const conn = await this.pool.getConnection();
    try {
      await this.ensureSchemaOnConnection(conn, this.activeConfig.database);
    } finally {
      conn.release();
    }
    return this.getStatus();
  }

  async syncLocalToMysql() {
    if (!this.pool || !this.activeConfig) {
      throw new Error('Hubungkan ke MySQL terlebih dahulu sebelum sinkronisasi.');
    }
    const conn = await this.pool.getConnection();
    let syncedActive = 0;
    let syncedHistory = 0;

    try {
      await conn.beginTransaction();

      for (const item of this.localCache.activeParkings) {
        const [res] = await conn.execute<mysql.ResultSetHeader>(
          'INSERT IGNORE INTO `parkir_aktif` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`) VALUES (?, ?, ?, ?, ?, ?)',
          [
            item.ticketId,
            item.plateNumber,
            item.vehicleType,
            item.slotId,
            item.ownerName || '-',
            formatDateTimeForMysql(item.entryTime),
          ]
        );
        syncedActive += res.affectedRows;
      }

      for (const h of this.localCache.parkingHistory) {
        const [res] = await conn.execute<mysql.ResultSetHeader>(
          'INSERT IGNORE INTO `riwayat_parkir` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`, `exitTime`, `durationMinutes`, `totalCost`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            h.ticketId,
            h.plateNumber,
            h.vehicleType,
            h.slotId,
            h.ownerName || '-',
            formatDateTimeForMysql(h.entryTime),
            formatDateTimeForMysql(h.exitTime),
            Math.max(1, Math.round(h.durationMinutes)),
            Math.max(0, Math.round(h.totalCost)),
          ]
        );
        syncedHistory += res.affectedRows;
      }

      await conn.commit();
      return { syncedActive, syncedHistory };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async getStatus(): Promise<DbConnectionStatus> {
    const envConfigured = Boolean(process.env.MYSQL_HOST?.trim());
    const localCounts = {
      active: this.localCache.activeParkings.length,
      history: this.localCache.parkingHistory.length,
    };

    if (!this.pool || !this.activeConfig) {
      return {
        mode: 'local',
        connected: false,
        host: process.env.MYSQL_HOST?.trim() || 'localhost',
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER?.trim() || 'root',
        database: process.env.MYSQL_DATABASE?.trim() || 'db_parkir',
        lastError: this.lastError,
        localCounts,
        envConfigured,
      };
    }

    try {
      const start = Date.now();
      const tables = await this.inspectTables(this.pool, this.activeConfig.database);
      this.lastLatencyMs = Date.now() - start;
      return {
        mode: 'mysql',
        connected: true,
        host: this.activeConfig.host,
        port: this.activeConfig.port,
        user: this.activeConfig.user,
        database: this.activeConfig.database,
        serverVersion: this.serverVersion,
        latencyMs: this.lastLatencyMs,
        lastError: null,
        tables,
        localCounts,
        envConfigured,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Koneksi MySQL terputus.';
      this.lastError = message;
      return {
        mode: 'local',
        connected: false,
        host: this.activeConfig.host,
        port: this.activeConfig.port,
        user: this.activeConfig.user,
        database: this.activeConfig.database,
        lastError: message,
        localCounts,
        envConfigured,
      };
    }
  }

  async getState(): Promise<{
    activeParkings: ActiveParking[];
    parkingHistory: ParkingHistoryItem[];
    storageMode: 'mysql' | 'local';
  }> {
    if (this.pool) {
      const [activeRows] = await this.pool.query<mysql.RowDataPacket[]>(
        'SELECT `ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime` FROM `parkir_aktif` ORDER BY `entryTime` ASC'
      );
      const [historyRows] = await this.pool.query<mysql.RowDataPacket[]>(
        'SELECT `ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`, `exitTime`, `durationMinutes`, `totalCost` FROM `riwayat_parkir` ORDER BY `exitTime` ASC'
      );

      return {
        activeParkings: activeRows.map((row) => ({
          ticketId: String(row.ticketId),
          plateNumber: String(row.plateNumber),
          vehicleType: (row.vehicleType === 'Motor' ? 'Motor' : 'Mobil') as VehicleType,
          slotId: String(row.slotId),
          ownerName: String(row.ownerName || '-'),
          entryTime: mysqlDatetimeToIso(row.entryTime),
        })),
        parkingHistory: historyRows.map((row) => ({
          ticketId: String(row.ticketId),
          plateNumber: String(row.plateNumber),
          vehicleType: (row.vehicleType === 'Motor' ? 'Motor' : 'Mobil') as VehicleType,
          slotId: String(row.slotId),
          ownerName: String(row.ownerName || '-'),
          entryTime: mysqlDatetimeToIso(row.entryTime),
          exitTime: mysqlDatetimeToIso(row.exitTime),
          durationMinutes: Number(row.durationMinutes),
          totalCost: Number(row.totalCost),
        })),
        storageMode: 'mysql',
      };
    }

    return {
      activeParkings: this.localCache.activeParkings,
      parkingHistory: this.localCache.parkingHistory,
      storageMode: 'local',
    };
  }

  async checkIn(item: ActiveParking): Promise<void> {
    const cleanItem: ActiveParking = {
      ticketId: String(item.ticketId).trim(),
      plateNumber: String(item.plateNumber).trim().toUpperCase(),
      vehicleType: item.vehicleType === 'Motor' ? 'Motor' : 'Mobil',
      slotId: String(item.slotId).trim().toUpperCase(),
      ownerName: String(item.ownerName || '-').trim() || '-',
      entryTime: item.entryTime || new Date().toISOString(),
    };

    if (!cleanItem.ticketId || !cleanItem.plateNumber || !cleanItem.slotId) {
      throw new Error('Data input tidak lengkap atau tidak valid.');
    }

    if (this.pool) {
      const [slotRows] = await this.pool.execute<mysql.RowDataPacket[]>(
        'SELECT `ticketId` FROM `parkir_aktif` WHERE `slotId` = ?',
        [cleanItem.slotId]
      );
      if (slotRows.length > 0) {
        const conflict = new Error(`Slot ${cleanItem.slotId} sudah terisi oleh kendaraan lain.`);
        (conflict as Error & { statusCode?: number }).statusCode = 409;
        throw conflict;
      }

      const [plateRows] = await this.pool.execute<mysql.RowDataPacket[]>(
        'SELECT `ticketId` FROM `parkir_aktif` WHERE `plateNumber` = ?',
        [cleanItem.plateNumber]
      );
      if (plateRows.length > 0) {
        const conflict = new Error(
          `Kendaraan dengan plat ${cleanItem.plateNumber} sudah berada di dalam area parkir.`
        );
        (conflict as Error & { statusCode?: number }).statusCode = 409;
        throw conflict;
      }

      await this.pool.execute(
        'INSERT INTO `parkir_aktif` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`) VALUES (?, ?, ?, ?, ?, ?)',
        [
          cleanItem.ticketId,
          cleanItem.plateNumber,
          cleanItem.vehicleType,
          cleanItem.slotId,
          cleanItem.ownerName,
          formatDateTimeForMysql(cleanItem.entryTime),
        ]
      );
      return;
    }

    if (this.localCache.activeParkings.some((p) => p.slotId === cleanItem.slotId)) {
      const conflict = new Error(`Slot ${cleanItem.slotId} sudah terisi oleh kendaraan lain.`);
      (conflict as Error & { statusCode?: number }).statusCode = 409;
      throw conflict;
    }
    if (this.localCache.activeParkings.some((p) => p.plateNumber === cleanItem.plateNumber)) {
      const conflict = new Error(
        `Kendaraan dengan plat ${cleanItem.plateNumber} sudah berada di dalam area parkir.`
      );
      (conflict as Error & { statusCode?: number }).statusCode = 409;
      throw conflict;
    }

    this.localCache.activeParkings.push(cleanItem);
    this.saveLocalStore();
  }

  async checkOut(payload: {
    ticketId: string;
    exitTime: string;
    durationMinutes: number;
    totalCost: number;
  }): Promise<void> {
    const ticketId = String(payload.ticketId || '').trim();
    if (!ticketId) {
      throw new Error('Ticket ID tidak boleh kosong.');
    }

    const durationMinutes = Math.max(1, Math.round(Number(payload.durationMinutes) || 1));
    const totalCost = Math.max(0, Math.round(Number(payload.totalCost) || 0));
    const exitTimeIso = payload.exitTime || new Date().toISOString();

    if (this.pool) {
      const conn = await this.pool.getConnection();
      try {
        await conn.beginTransaction();

        const [rows] = await conn.execute<mysql.RowDataPacket[]>(
          'SELECT `ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime` FROM `parkir_aktif` WHERE `ticketId` = ? FOR UPDATE',
          [ticketId]
        );
        if (rows.length === 0) {
          const notFound = new Error(`Sesi parkir aktif tidak ditemukan untuk tiket: ${ticketId}.`);
          (notFound as Error & { statusCode?: number }).statusCode = 404;
          throw notFound;
        }

        const session = rows[0];
        const sqlEntryTime = formatDateTimeForMysql(mysqlDatetimeToIso(session.entryTime));
        const sqlExitTime = formatDateTimeForMysql(exitTimeIso);

        await conn.execute(
          'INSERT INTO `riwayat_parkir` (`ticketId`, `plateNumber`, `vehicleType`, `slotId`, `ownerName`, `entryTime`, `exitTime`, `durationMinutes`, `totalCost`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            session.ticketId,
            session.plateNumber,
            session.vehicleType,
            session.slotId,
            session.ownerName || '-',
            sqlEntryTime,
            sqlExitTime,
            durationMinutes,
            totalCost,
          ]
        );

        await conn.execute('DELETE FROM `parkir_aktif` WHERE `ticketId` = ?', [ticketId]);
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
      return;
    }

    const idx = this.localCache.activeParkings.findIndex((p) => p.ticketId === ticketId);
    if (idx === -1) {
      const notFound = new Error(`Sesi parkir aktif tidak ditemukan untuk tiket: ${ticketId}.`);
      (notFound as Error & { statusCode?: number }).statusCode = 404;
      throw notFound;
    }

    const session = this.localCache.activeParkings[idx];
    this.localCache.activeParkings.splice(idx, 1);
    this.localCache.parkingHistory.push({
      ...session,
      exitTime: exitTimeIso,
      durationMinutes,
      totalCost,
    });
    this.saveLocalStore();
  }

  async clearHistory(): Promise<void> {
    if (this.pool) {
      await this.pool.query('TRUNCATE TABLE `riwayat_parkir`');
      return;
    }
    this.localCache.parkingHistory = [];
    this.saveLocalStore();
  }
}

export const dbManager = new DatabaseManager();
