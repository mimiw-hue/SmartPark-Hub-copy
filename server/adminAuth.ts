import { createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_SESSION_COOKIE = 'smartpark_admin_session';
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

interface AdminAuthConfig {
  adminUsername?: string;
  adminPassword?: string;
  staffUsername?: string;
  staffPassword?: string;
  sessionSecret: string;
}

interface AdminSessionPayload {
  username: string;
  role: 'admin' | 'petugas';
  expiresAt: number;
}

type RequestHeaders = Record<string, string | string[] | undefined>;

function getAdminAuthConfig(): AdminAuthConfig | null {
  const adminUsername = process.env.ADMIN_USERNAME?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const staffUsername = process.env.PETUGAS_USERNAME?.trim();
  const staffPassword = process.env.PETUGAS_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  if (!sessionSecret || sessionSecret.length < 32) {
    return null;
  }

  const adminConfigured = Boolean(adminUsername && adminPassword);
  const staffConfigured = Boolean(staffUsername && staffPassword);
  if (!adminConfigured && !staffConfigured) {
    return null;
  }

  return {
    adminUsername: adminConfigured ? adminUsername : undefined,
    adminPassword: adminConfigured ? adminPassword : undefined,
    staffUsername: staffConfigured ? staffUsername : undefined,
    staffPassword: staffConfigured ? staffPassword : undefined,
    sessionSecret,
  };
}

function secureEquals(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function sign(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

function readCookie(cookieHeader: string | string[] | undefined, cookieName: string): string | null {
  const header = Array.isArray(cookieHeader) ? cookieHeader.join(';') : cookieHeader;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) continue;
    return part.slice(separator + 1).trim();
  }

  return null;
}

export function isAdminAuthConfigured(): boolean {
  return getAdminAuthConfig() !== null;
}

export function verifyAdminCredentials(username: unknown, password: unknown): boolean {
  const role = getAuthRole(username, password);
  return role !== null;
}

export function getAuthRole(
  username: unknown,
  password: unknown
): 'admin' | 'petugas' | null {
  const config = getAdminAuthConfig();
  if (!config || typeof username !== 'string' || typeof password !== 'string') {
    return null;
  }

  const normalizedUsername = username.trim();
  if (
    config.adminUsername &&
    config.adminPassword &&
    secureEquals(normalizedUsername, config.adminUsername) &&
    secureEquals(password, config.adminPassword)
  ) {
    return 'admin';
  }

  if (
    config.staffUsername &&
    config.staffPassword &&
    secureEquals(normalizedUsername, config.staffUsername) &&
    secureEquals(password, config.staffPassword)
  ) {
    return 'petugas';
  }

  return null;
}

export function createAdminSessionToken(
  username: string,
  role: 'admin' | 'petugas'
): string {
  const config = getAdminAuthConfig();
  if (!config) throw new Error('Autentikasi belum dikonfigurasi.');

  const payload = Buffer.from(
    JSON.stringify({
      username,
      role,
      expiresAt: Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS,
    } satisfies AdminSessionPayload)
  ).toString('base64url');
  const signature = sign(payload, config.sessionSecret).toString('base64url');
  return `${payload}.${signature}`;
}

export function getAdminSessionUser(
  cookieHeader: string | string[] | undefined
): string | null {
  return getSessionPayload(cookieHeader)?.username ?? null;
}

export function getAdminSessionRole(
  cookieHeader: string | string[] | undefined
): 'admin' | 'petugas' | null {
  return getSessionPayload(cookieHeader)?.role ?? null;
}

function getSessionPayload(
  cookieHeader: string | string[] | undefined
): AdminSessionPayload | null {
  const config = getAdminAuthConfig();
  const token = readCookie(cookieHeader, ADMIN_SESSION_COOKIE);
  if (!config || !token) return null;

  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;

  const actualSignature = Buffer.from(signature, 'base64url');
  const expectedSignature = sign(payload, config.sessionSecret);
  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;
    if (
      typeof session.username !== 'string' ||
      (session.role !== 'admin' && session.role !== 'petugas') ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    if (
      (session.role === 'admin' &&
        (!config.adminUsername ||
          !secureEquals(session.username, config.adminUsername))) ||
      (session.role === 'petugas' &&
        (!config.staffUsername ||
          !secureEquals(session.username, config.staffUsername)))
    ) {
      return null;
    }

    return session as AdminSessionPayload;
  } catch {
    return null;
  }
}

export function serializeAdminSessionCookie(token: string, secure: boolean): string {
  return `${ADMIN_SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${ADMIN_SESSION_MAX_AGE_SECONDS}${secure ? '; Secure' : ''}`;
}

export function serializeClearedAdminSessionCookie(secure: boolean): string {
  return `${ADMIN_SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function isSecureRequest(headers: RequestHeaders): boolean {
  const forwardedProto = headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  return process.env.NODE_ENV === 'production' || proto?.split(',')[0].trim() === 'https';
}
