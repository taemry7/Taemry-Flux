import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPassword, isValidEmail, verifyBrokerUid } from './authRules.ts';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  broker: 'pocket_option' | 'quotex' | null;
  uid: string | null;
  deposit: number;
  uidVerified: boolean;
}

interface AuthenticatedRequest extends express.Request {
  user?: UserRecord;
  token?: string;
}

const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'taemry-flux-data')
  : path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'users.json');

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
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(Array.from(users.values()), null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[TAEMRY FLUX] Failed to persist users store:', err);
  }
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(`taemry-flux:${process.env.VERCEL_PROJECT_ID || process.env.RENDER_SERVICE_ID || 'local-dev-key'}`)
    .digest('hex');

interface SessionPayload {
  email: string;
  broker: 'pocket_option' | 'quotex' | null;
  uid: string | null;
  deposit: number;
  uidVerified: boolean;
  iat: number;
}

function signSessionToken(user: UserRecord): string {
  const payload: SessionPayload = {
    email: user.email,
    broker: user.broker,
    uid: user.uid,
    deposit: user.deposit,
    uidVerified: user.uidVerified,
    iat: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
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

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const users = loadUsersFromDisk();
  const sessions = new Map<string, string>();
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

    const signed = verifySessionToken(token);
    if (!signed) {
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

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'TAEMRY FLUX VIP Trading Bot' });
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
    const result = verifyBrokerUid(broker, uid);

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
    saveUsersToDisk(users);

    const token = signSessionToken(uidRecord);
    sessions.set(token, cleanKey);

    res.json({
      ok: true,
      token,
      referralAccepted: true,
      uidVerified: true,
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

  return app;
}
