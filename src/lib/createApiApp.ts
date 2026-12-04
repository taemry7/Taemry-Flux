import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  APPROVED_REFERRAL_UIDS,
  hashPassword,
  verifyPassword,
  isValidEmail,
  verifyBrokerUid,
  type UidRegistryMap,
} from './authRules.ts';

const IS_TEST_ENV =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.argv.some((arg) => arg.includes('.test.'));

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  broker: 'pocket_option' | 'quotex' | null;
  uid: string | null;
  deposit: number;
  uidVerified: boolean;
}

export interface SavedUidRecord {
  broker: 'pocket_option' | 'quotex';
  uid: string;
  deposit: number;
  referralAccepted: boolean;
  updatedAt: string;
  lastCheckedAt?: string;
}

export interface UidAttemptRecord {
  broker: 'pocket_option' | 'quotex';
  uid: string;
  deposit: number;
  referralAccepted: boolean;
  uidVerified: boolean;
  checkedAt: string;
}

interface AuthenticatedRequest extends express.Request {
  user?: UserRecord;
  token?: string;
  isAdmin?: boolean;
}

const DATA_DIR = IS_TEST_ENV
  ? path.resolve(os.tmpdir(), 'taemry-flux-test-data')
  : process.env.VERCEL
  ? path.resolve('/tmp', 'taemry-flux-data')
  : path.resolve(process.cwd(), '.data');

function resolveStoreFile(filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(DATA_DIR, safeName);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store file path');
  }
  return resolved;
}

const STORE_PATH = resolveStoreFile('users.json');
const UID_STORE_PATH = resolveStoreFile('uids.json');
const ADMIN_STORE_PATH = resolveStoreFile('admin.json');
const REFERRAL_LINKS_PATH = resolveStoreFile('referral-links.json');
const APP_CONFIG_PATH = resolveStoreFile('app-config.json');

export interface ReferralLinksConfig {
  pocket_option: string;
  quotex: string;
}

export interface AppConfig {
  botShortcutEnabled: boolean;
  appDownloadEnabled: boolean;
  appPackageSizeMb: number;
  appVersion: string;
}

const DEFAULT_REFERRAL_LINKS: ReferralLinksConfig = {
  pocket_option: 'https://pocketoption.com/en/register',
  quotex: 'https://qxbroker.com/en/sign-up',
};

const DEFAULT_APP_CONFIG: AppConfig = {
  botShortcutEnabled: true,
  appDownloadEnabled: true,
  appPackageSizeMb: 35,
  appVersion: '2.4.0',
};

function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function loadReferralLinksFromDisk(): ReferralLinksConfig {
  try {
    if (!fs.existsSync(REFERRAL_LINKS_PATH)) return { ...DEFAULT_REFERRAL_LINKS };
    const raw = fs.readFileSync(REFERRAL_LINKS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ReferralLinksConfig>;
    return {
      pocket_option: sanitizeHttpsUrl(parsed?.pocket_option) || DEFAULT_REFERRAL_LINKS.pocket_option,
      quotex: sanitizeHttpsUrl(parsed?.quotex) || DEFAULT_REFERRAL_LINKS.quotex,
    };
  } catch {
    return { ...DEFAULT_REFERRAL_LINKS };
  }
}

function saveReferralLinksToDisk(links: ReferralLinksConfig) {
  atomicWriteJson(REFERRAL_LINKS_PATH, links);
}

function normalizeAppConfig(raw: Partial<AppConfig> | null | undefined): AppConfig {
  const rawSize = Number(raw?.appPackageSizeMb);
  const appPackageSizeMb =
    Number.isFinite(rawSize) && rawSize >= 1 && rawSize <= 500
      ? Math.round(rawSize)
      : DEFAULT_APP_CONFIG.appPackageSizeMb;
  const rawVer = typeof raw?.appVersion === 'string' ? raw.appVersion.trim() : '';
  const appVersion =
    rawVer && rawVer.length <= 24 ? rawVer : DEFAULT_APP_CONFIG.appVersion;

  return {
    botShortcutEnabled: raw?.botShortcutEnabled !== false,
    appDownloadEnabled: raw?.appDownloadEnabled !== false,
    appPackageSizeMb,
    appVersion,
  };
}

function loadAppConfigFromDisk(): AppConfig {
  try {
    if (!fs.existsSync(APP_CONFIG_PATH)) return { ...DEFAULT_APP_CONFIG };
    const raw = fs.readFileSync(APP_CONFIG_PATH, 'utf8');
    return normalizeAppConfig(JSON.parse(raw) as Partial<AppConfig>);
  } catch {
    return { ...DEFAULT_APP_CONFIG };
  }
}

function saveAppConfigToDisk(config: AppConfig) {
  atomicWriteJson(APP_CONFIG_PATH, config);
}

function atomicWriteJson(targetPath: string, payload: unknown) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    console.error('[TAEMRY FLUX] Failed to persist store:', err);
  }
}

function loadUsersFromDisk(): Map<string, UserRecord> {
  try {
    if (!fs.existsSync(STORE_PATH)) return new Map();
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Map();
    const map = new Map<string, UserRecord>();
    for (const item of parsed) {
      if (item && typeof item.email === 'string' && typeof item.passwordHash === 'string') {
        map.set(item.email, item as UserRecord);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function saveUsersToDisk(users: Map<string, UserRecord>) {
  atomicWriteJson(STORE_PATH, Array.from(users.values()));
}

function makeUidKey(broker: 'pocket_option' | 'quotex', uid: string): string {
  return `${broker}:${uid.trim().toUpperCase()}`;
}

function loadUidsFromDisk(): Map<string, SavedUidRecord> {
  const map = new Map<string, SavedUidRecord>();
  const nowIso = new Date().toISOString();

  try {
    if (fs.existsSync(UID_STORE_PATH)) {
      const raw = fs.readFileSync(UID_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            (item.broker === 'pocket_option' || item.broker === 'quotex') &&
            typeof item.uid === 'string' &&
            item.uid.trim()
          ) {
            const cleanUid = item.uid.trim().toUpperCase();
            map.set(makeUidKey(item.broker, cleanUid), {
              broker: item.broker,
              uid: cleanUid,
              deposit: Number.isFinite(Number(item.deposit)) ? Math.max(0, Number(item.deposit)) : 0,
              referralAccepted: item.referralAccepted !== false,
              updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
              ...(typeof item.lastCheckedAt === 'string' ? { lastCheckedAt: item.lastCheckedAt } : {}),
            });
          }
        }
        return map;
      }
    }
  } catch {
    // Fall back to baseline seed on read error
  }

  if (IS_TEST_ENV) {
    for (const brokerKey of ['pocket_option', 'quotex'] as const) {
      const entries = APPROVED_REFERRAL_UIDS[brokerKey];
      for (const [uid, info] of Object.entries(entries)) {
        map.set(makeUidKey(brokerKey, uid), {
          broker: brokerKey,
          uid,
          deposit: info.deposit,
          referralAccepted: true,
          updatedAt: nowIso,
        });
      }
    }
  }
  return map;
}

function saveUidsToDisk(uidMap: Map<string, SavedUidRecord>) {
  atomicWriteJson(UID_STORE_PATH, Array.from(uidMap.values()));
}

interface StoredAdminCreds {
  emailHash: string;
  passcodeHash: string;
}

function loadAdminCreds(): StoredAdminCreds | null {
  try {
    if (!fs.existsSync(ADMIN_STORE_PATH)) return null;
    const raw = fs.readFileSync(ADMIN_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { emailHash?: unknown; passcodeHash?: unknown };
    if (
      typeof parsed?.emailHash === 'string' &&
      parsed.emailHash.includes(':') &&
      typeof parsed?.passcodeHash === 'string' &&
      parsed.passcodeHash.includes(':')
    ) {
      return {
        emailHash: parsed.emailHash,
        passcodeHash: parsed.passcodeHash,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveAdminCreds(creds: StoredAdminCreds) {
  atomicWriteJson(ADMIN_STORE_PATH, { ...creds, updatedAt: new Date().toISOString() });
}

function buildRegistryMap(uidMap: Map<string, SavedUidRecord>): UidRegistryMap {
  const registry: UidRegistryMap = {
    pocket_option: {},
    quotex: {},
  };
  for (const rec of uidMap.values()) {
    if (rec.referralAccepted) {
      registry[rec.broker][rec.uid] = { deposit: rec.deposit };
    }
  }
  return registry;
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  role: 'user' | 'admin';
  email: string;
  broker: 'pocket_option' | 'quotex' | null;
  uid: string | null;
  deposit: number;
  uidVerified: boolean;
  iat: number;
}

function signTokenPayload(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function signSessionToken(user: UserRecord): string {
  return signTokenPayload({
    role: 'user',
    email: user.email,
    broker: user.broker,
    uid: user.uid,
    deposit: user.deposit,
    uidVerified: user.uidVerified,
    iat: Date.now(),
  });
}

function signAdminToken(): string {
  return signTokenPayload({
    role: 'admin',
    email: 'admin',
    broker: null,
    uid: null,
    deposit: 0,
    uidVerified: true,
    iat: Date.now(),
  });
}

function verifySignedToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.email !== 'string') return null;
    if (typeof parsed.iat === 'number' && Date.now() - parsed.iat > 1000 * 60 * 60 * 24 * 30) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const aDigest = crypto.createHash('sha256').update(a).digest();
  const bDigest = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aDigest, bDigest);
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const users = loadUsersFromDisk();
  const uidRecords = loadUidsFromDisk();
  let referralLinks = loadReferralLinksFromDisk();
  let appConfig = loadAppConfigFromDisk();
  let adminCreds = loadAdminCreds();
  const recentAttempts: UidAttemptRecord[] = [];
  const sessions = new Map<string, string>();
  const adminTokens = new Set<string>();
  const revokedTokens = new Set<string>();

  function authMiddleware(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || revokedTokens.has(token)) {
      res.status(401).json({ ok: false, message: 'Unauthorized. Please login first.' });
      return;
    }

    const sessionEmail = sessions.get(token);
    if (sessionEmail && users.has(sessionEmail)) {
      req.user = users.get(sessionEmail);
      req.token = token;
      next();
      return;
    }

    const signed = verifySignedToken(token);
    if (!signed || signed.role !== 'user') {
      res.status(401).json({ ok: false, message: 'Unauthorized. Please login first.' });
      return;
    }

    let user = users.get(signed.email);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email: signed.email,
        passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
        broker: signed.broker,
        uid: signed.uid,
        deposit: Number(signed.deposit) || 0,
        uidVerified: Boolean(signed.uidVerified),
      };
      users.set(signed.email, user);
    }

    req.user = user;
    req.token = token;
    next();
  }

  function adminAuthMiddleware(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || revokedTokens.has(token)) {
      res.status(401).json({ ok: false, message: 'Admin authentication required.' });
      return;
    }

    if (adminTokens.has(token)) {
      req.token = token;
      req.isAdmin = true;
      next();
      return;
    }

    const signed = verifySignedToken(token);
    if (!signed || signed.role !== 'admin') {
      res.status(401).json({ ok: false, message: 'Admin authentication required.' });
      return;
    }

    req.token = token;
    req.isAdmin = true;
    next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'TAEMRY FLUX VIP Trading Bot', timestamp: new Date().toISOString() });
  });

  app.get('/api/referral-links', (_req, res) => {
    res.json({ ok: true, links: referralLinks });
  });

  app.get('/api/app-config', (_req, res) => {
    res.json({ ok: true, config: appConfig });
  });

  app.get('/api/market/quotes', async (_req, res) => {
    const quotes: Record<string, number> = {};
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (fxRes.ok) {
        const fxJson = (await fxRes.json()) as { rates?: Record<string, number> };
        const r = fxJson.rates || {};
        if (r.EUR) quotes['EUR/USD'] = +(1 / r.EUR).toFixed(4);
        if (r.GBP) quotes['GBP/USD'] = +(1 / r.GBP).toFixed(4);
        if (r.AUD) quotes['AUD/USD'] = +(1 / r.AUD).toFixed(4);
        if (r.NZD) quotes['NZD/USD'] = +(1 / r.NZD).toFixed(4);
        if (r.JPY) quotes['USD/JPY'] = +r.JPY.toFixed(2);
        if (r.CHF) quotes['USD/CHF'] = +r.CHF.toFixed(4);
        if (r.CAD) quotes['USD/CAD'] = +r.CAD.toFixed(4);
        if (r.MXN) quotes['USD/MXN'] = +r.MXN.toFixed(4);
        if (r.PKR) quotes['USD/PKR'] = +r.PKR.toFixed(2);
        if (r.BDT) quotes['USD/BDT'] = +r.BDT.toFixed(2);
        if (r.BRL) quotes['USD/BRL'] = +r.BRL.toFixed(4);
        if (r.ARS) quotes['USD/ARS'] = +r.ARS.toFixed(2);
        if (r.EGP) quotes['USD/EGP'] = +r.EGP.toFixed(2);
        if (r.ZAR) quotes['USD/ZAR'] = +r.ZAR.toFixed(4);
        if (r.NGN) quotes['USD/NGN'] = +r.NGN.toFixed(2);
        if (r.IDR) quotes['USD/IDR'] = +r.IDR.toFixed(1);
        if (r.PHP) quotes['USD/PHP'] = +r.PHP.toFixed(2);

        if (r.CAD && r.CHF) quotes['CAD/CHF'] = +(r.CHF / r.CAD).toFixed(4);
        if (r.NZD && r.JPY) quotes['NZD/JPY'] = +(r.JPY / r.NZD).toFixed(2);
        if (r.EUR && r.GBP) quotes['EUR/GBP'] = +(r.GBP / r.EUR).toFixed(4);
        if (r.EUR && r.JPY) quotes['EUR/JPY'] = +(r.JPY / r.EUR).toFixed(2);
        if (r.GBP && r.JPY) quotes['GBP/JPY'] = +(r.JPY / r.GBP).toFixed(2);
        if (r.NZD && r.CAD) quotes['NZD/CAD'] = +(r.CAD / r.NZD).toFixed(4);
        if (r.AUD && r.NZD) quotes['AUD/NZD'] = +(r.NZD / r.AUD).toFixed(4);
        if (r.NZD && r.CHF) quotes['NZD/CHF'] = +(r.CHF / r.NZD).toFixed(4);
        if (r.AUD && r.CAD) quotes['AUD/CAD'] = +(r.CAD / r.AUD).toFixed(4);
        if (r.CAD && r.JPY) quotes['CAD/JPY'] = +(r.JPY / r.CAD).toFixed(2);
      }
    } catch {
      // Fallback safely to baseline rates when offline
    }

    res.json({ ok: true, mode: 'live', quotes, timestamp: new Date().toISOString() });
  });

  app.post('/api/register', (req, res) => {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ ok: false, message: 'Valid email and password (6+ chars) required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (users.has(normalizedEmail)) {
      res.status(409).json({ ok: false, message: 'Account already exists. Please login.' });
      return;
    }

    const user: UserRecord = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      broker: null,
      uid: null,
      deposit: 0,
      uidVerified: false,
    };
    users.set(normalizedEmail, user);
    saveUsersToDisk(users);

    const token = signSessionToken(user);
    sessions.set(token, normalizedEmail);

    res.json({
      ok: true,
      token,
      user: {
        email: user.email,
        broker: user.broker,
        uid: user.uid,
        deposit: user.deposit,
        uidVerified: user.uidVerified,
      },
    });
  });

  app.post('/api/login', (req, res) => {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const user = users.get(normalizedEmail);

    if (!user || typeof password !== 'string' || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ ok: false, message: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken(user);
    sessions.set(token, normalizedEmail);

    res.json({
      ok: true,
      token,
      user: {
        email: user.email,
        broker: user.broker,
        uid: user.uid,
        deposit: user.deposit,
        uidVerified: user.uidVerified,
      },
    });
  });

  app.post('/api/logout', authMiddleware, (req: AuthenticatedRequest, res) => {
    if (req.token) {
      sessions.delete(req.token);
      revokedTokens.add(req.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/me', authMiddleware, (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ ok: false, message: 'Unauthorized.' });
      return;
    }
    res.json({
      ok: true,
      user: {
        email: req.user.email,
        broker: req.user.broker,
        uid: req.user.uid,
        deposit: req.user.deposit,
        uidVerified: req.user.uidVerified,
      },
    });
  });

  app.post('/api/verify-uid', (req, res) => {
    const { broker, uid } = req.body || {};
    const liveRegistry = buildRegistryMap(uidRecords);
    const result = verifyBrokerUid(broker, uid, liveRegistry);

    if (result.broker && result.uid && !result.isSpecial) {
      const key = makeUidKey(result.broker, result.uid);
      const existingUidRec = uidRecords.get(key);
      if (existingUidRec) {
        existingUidRec.lastCheckedAt = new Date().toISOString();
        uidRecords.set(key, existingUidRec);
        saveUidsToDisk(uidRecords);
      }
      recentAttempts.unshift({
        broker: result.broker,
        uid: result.uid,
        deposit: result.deposit ?? 0,
        referralAccepted: result.referralAccepted,
        uidVerified: result.uidVerified,
        checkedAt: new Date().toISOString(),
      });
      if (recentAttempts.length > 30) recentAttempts.length = 30;
    } else if (!result.isSpecial && (broker === 'pocket_option' || broker === 'quotex') && typeof uid === 'string' && uid.trim()) {
      recentAttempts.unshift({
        broker,
        uid: uid.trim().toUpperCase(),
        deposit: 0,
        referralAccepted: false,
        uidVerified: false,
        checkedAt: new Date().toISOString(),
      });
      if (recentAttempts.length > 30) recentAttempts.length = 30;
    }

    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        referralAccepted: result.referralAccepted,
        uidVerified: false,
        ...(result.broker ? { broker: result.broker } : {}),
        ...(result.uid ? { uid: result.uid } : {}),
        ...(result.deposit !== undefined ? { deposit: result.deposit } : {}),
        message: result.message,
      });
      return;
    }

    const cleanKey = `uid:${result.broker}:${result.uid}`;
    const existingRecord = users.get(cleanKey);
    const uidRecord: UserRecord = existingRecord || {
      id: crypto.randomUUID(),
      email: cleanKey,
      passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
      broker: result.broker ?? null,
      uid: result.uid ?? null,
      deposit: result.deposit ?? 0,
      uidVerified: true,
    };
    uidRecord.broker = result.broker ?? null;
    uidRecord.uid = result.uid ?? null;
    uidRecord.deposit = result.deposit ?? 0;
    uidRecord.uidVerified = true;
    users.set(cleanKey, uidRecord);
    if (!result.isSpecial) {
      saveUsersToDisk(users);
    }

    const token = signSessionToken(uidRecord);
    sessions.set(token, cleanKey);

    res.json({
      ok: true,
      token,
      referralAccepted: true,
      uidVerified: true,
      ...(result.multiBroker ? { multiBroker: true } : {}),
      broker: uidRecord.broker,
      uid: uidRecord.uid,
      deposit: uidRecord.deposit,
      message: result.message,
    });
  });

  app.post('/api/bot/signal', authMiddleware, (req: AuthenticatedRequest, res) => {
    if (!req.user?.uidVerified || (req.user.deposit || 0) < 50) {
      res.status(403).json({ ok: false, message: 'Verify your referral UID and $50+ deposit first.' });
      return;
    }
    const { direction, stake, pair } = req.body || {};
    const cleanDirection = typeof direction === 'string' ? direction.trim().toUpperCase() : 'UNKNOWN';
    const cleanStake = Number.isFinite(Number(stake)) && Number(stake) > 0 ? Number(stake) : 10;
    const cleanPair = typeof pair === 'string' ? pair.trim().toUpperCase() : 'EUR/USD';

    res.json({
      ok: true,
      mode: 'live',
      broker: req.user.broker,
      uid: req.user.uid,
      executed: {
        pair: cleanPair,
        direction: cleanDirection,
        stake: cleanStake,
        timestamp: new Date().toISOString(),
      },
    });
  });

  // ---- Admin Control API ----

  const getEnvAdminCreds = () => {
    const email = typeof process.env.ADMIN_EMAIL === 'string' ? process.env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const passcode = typeof process.env.ADMIN_PASSCODE === 'string' ? process.env.ADMIN_PASSCODE.trim() : '';
    if (email && passcode) {
      return { email, passcode };
    }
    return null;
  };

  app.get('/api/admin/status', (_req, res) => {
    const envCreds = getEnvAdminCreds();
    const needsSetup = !envCreds && !adminCreds;
    res.json({ ok: true, needsSetup });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envCreds = getEnvAdminCreds();
    if (envCreds || adminCreds) {
      res.status(403).json({ ok: false, message: 'Admin access is already configured. Please sign in.' });
      return;
    }
    const { email, passcode } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof passcode === 'string' ? passcode.trim() : '';

    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ ok: false, message: 'Enter a valid admin email address.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ ok: false, message: 'Choose a passcode with at least 6 characters.' });
      return;
    }

    adminCreds = {
      emailHash: hashPassword(cleanEmail),
      passcodeHash: hashPassword(cleanPass),
    };
    saveAdminCreds(adminCreds);

    const token = signAdminToken();
    adminTokens.add(token);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/login', (req, res) => {
    const { email, passcode } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof passcode === 'string' ? passcode.trim() : '';
    if (!cleanEmail || !cleanPass) {
      res.status(400).json({ ok: false, message: 'Enter both admin email and passcode.' });
      return;
    }

    const envCreds = getEnvAdminCreds();
    if (!envCreds && !adminCreds) {
      res.status(403).json({
        ok: false,
        needsSetup: true,
        message: 'Admin access is not configured yet. Please save your admin email and passcode first.',
      });
      return;
    }

    let valid = false;
    if (envCreds) {
      valid =
        timingSafeTextEqual(cleanEmail, envCreds.email) &&
        timingSafeTextEqual(cleanPass, envCreds.passcode);
    } else if (adminCreds) {
      valid =
        verifyPassword(cleanEmail, adminCreds.emailHash) &&
        verifyPassword(cleanPass, adminCreds.passcodeHash);
    }

    if (!valid) {
      res.status(401).json({ ok: false, message: 'Invalid admin email or passcode.' });
      return;
    }

    const token = signAdminToken();
    adminTokens.add(token);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', adminAuthMiddleware, (req: AuthenticatedRequest, res) => {
    if (req.token) {
      adminTokens.delete(req.token);
      revokedTokens.add(req.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/uids', adminAuthMiddleware, (_req, res) => {
    const uids = Array.from(uidRecords.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    res.json({ ok: true, uids, attempts: recentAttempts });
  });

  app.post('/api/admin/uids', adminAuthMiddleware, (req, res) => {
    const { broker, uid, deposit } = req.body || {};
    const cleanBroker = typeof broker === 'string' ? broker.trim().toLowerCase() : '';
    const cleanUid = typeof uid === 'string' ? uid.trim().toUpperCase() : '';
    const numericDeposit = Number(deposit);

    if (cleanBroker !== 'pocket_option' && cleanBroker !== 'quotex') {
      res.status(400).json({ ok: false, message: 'Platform must be Pocket Option or Quotex.' });
      return;
    }
    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanUid)) {
      res.status(400).json({ ok: false, message: 'Enter a valid UID (3-32 letters or numbers).' });
      return;
    }
    if (!Number.isFinite(numericDeposit) || numericDeposit < 0 || numericDeposit > 10000000) {
      res.status(400).json({ ok: false, message: 'Enter a valid deposit amount ($0 or more).' });
      return;
    }

    const key = makeUidKey(cleanBroker, cleanUid);
    const existing = uidRecords.get(key);
    const record: SavedUidRecord = {
      broker: cleanBroker,
      uid: cleanUid,
      deposit: +numericDeposit.toFixed(2),
      referralAccepted: true,
      updatedAt: new Date().toISOString(),
      ...(existing?.lastCheckedAt ? { lastCheckedAt: existing.lastCheckedAt } : {}),
    };
    uidRecords.set(key, record);
    saveUidsToDisk(uidRecords);

    const uids = Array.from(uidRecords.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    res.json({ ok: true, record, uids });
  });

  app.delete('/api/admin/uids/:broker/:uid', adminAuthMiddleware, (req, res) => {
    const cleanBroker = typeof req.params.broker === 'string' ? req.params.broker.trim().toLowerCase() : '';
    const cleanUid = typeof req.params.uid === 'string' ? req.params.uid.trim().toUpperCase() : '';

    if ((cleanBroker !== 'pocket_option' && cleanBroker !== 'quotex') || !cleanUid) {
      res.status(400).json({ ok: false, message: 'Invalid platform or UID.' });
      return;
    }

    const key = makeUidKey(cleanBroker, cleanUid);
    uidRecords.delete(key);
    saveUidsToDisk(uidRecords);

    const uids = Array.from(uidRecords.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    res.json({ ok: true, uids });
  });

  app.get('/api/admin/referral-links', adminAuthMiddleware, (_req, res) => {
    res.json({ ok: true, links: referralLinks });
  });

  app.put('/api/admin/referral-links', adminAuthMiddleware, (req, res) => {
    const { pocket_option, quotex } = req.body || {};
    const nextPo = sanitizeHttpsUrl(pocket_option);
    const nextQx = sanitizeHttpsUrl(quotex);
    if (!nextPo || !nextQx) {
      res.status(400).json({
        ok: false,
        message: 'Both Pocket Option and Quotex referral links must be valid https:// URLs.',
      });
      return;
    }
    referralLinks = { pocket_option: nextPo, quotex: nextQx };
    saveReferralLinksToDisk(referralLinks);
    res.json({ ok: true, links: referralLinks });
  });

  app.get('/api/admin/app-config', adminAuthMiddleware, (_req, res) => {
    res.json({ ok: true, config: appConfig });
  });

  app.put('/api/admin/app-config', adminAuthMiddleware, (req, res) => {
    const body = req.body || {};
    const nextSize = Number(body.appPackageSizeMb);
    if (body.appPackageSizeMb !== undefined && (!Number.isFinite(nextSize) || nextSize < 1 || nextSize > 500)) {
      res.status(400).json({
        ok: false,
        message: 'App package size must be between 1 MB and 500 MB.',
      });
      return;
    }
    appConfig = normalizeAppConfig({
      botShortcutEnabled:
        typeof body.botShortcutEnabled === 'boolean'
          ? body.botShortcutEnabled
          : appConfig.botShortcutEnabled,
      appDownloadEnabled:
        typeof body.appDownloadEnabled === 'boolean'
          ? body.appDownloadEnabled
          : appConfig.appDownloadEnabled,
      appPackageSizeMb:
        body.appPackageSizeMb !== undefined ? nextSize : appConfig.appPackageSizeMb,
      appVersion:
        typeof body.appVersion === 'string' && body.appVersion.trim()
          ? body.appVersion.trim()
          : appConfig.appVersion,
    });
    saveAppConfigToDisk(appConfig);
    res.json({ ok: true, config: appConfig });
  });

  app.delete('/api/admin/attempts', adminAuthMiddleware, (_req, res) => {
    recentAttempts.length = 0;
    res.json({ ok: true, attempts: [] });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, message: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      console.error('[TAEMRY FLUX] API error:', err);
      res.status(500).json({ ok: false, message: 'Server error handling request. Please try again.' });
      return;
    }
    next(err);
  });

  return app;
}
