import crypto from 'node:crypto';

export const MIN_DEPOSIT_USD = 50;

export const SPECIAL_MASTER_UID = '808508050';
export const FIXED_NORMAL_UID = '708090789';

export const APPROVED_REFERRAL_UIDS: Record<'pocket_option' | 'quotex', Record<string, { deposit: number }>> = {
  pocket_option: {
    PO10001: { deposit: 50 },
    PO10002: { deposit: 25 },
    PO778899: { deposit: 120 },
    '708090789': { deposit: 50 },
  },
  quotex: {
    QX20001: { deposit: 50 },
    QX20002: { deposit: 40 },
    QX554433: { deposit: 200 },
    '708090789': { deposit: 50 },
  },
};

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): string {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof storedHash !== 'string' || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function isValidEmail(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export type UidRegistryMap = Record<'pocket_option' | 'quotex', Record<string, { deposit: number }>>;

export function verifyBrokerUid(
  broker: unknown,
  uid: unknown,
  registry: UidRegistryMap = APPROVED_REFERRAL_UIDS
): {
  ok: boolean;
  status: number;
  referralAccepted: boolean;
  uidVerified: boolean;
  multiBroker?: boolean;
  isSpecial?: boolean;
  broker?: 'pocket_option' | 'quotex';
  uid?: string;
  deposit?: number;
  message: string;
} {
  const cleanBroker = typeof broker === 'string' ? broker.trim().toLowerCase() : '';
  const cleanUid = typeof uid === 'string' ? uid.trim().toUpperCase() : '';

  if (cleanBroker !== 'pocket_option' && cleanBroker !== 'quotex') {
    return {
      ok: false,
      status: 400,
      referralAccepted: false,
      uidVerified: false,
      message: 'Select Pocket Option or Quotex.',
    };
  }
  if (!cleanUid) {
    return {
      ok: false,
      status: 400,
      referralAccepted: false,
      uidVerified: false,
      message: 'Please enter your UID.',
    };
  }

  if (cleanUid === SPECIAL_MASTER_UID) {
    return {
      ok: true,
      status: 200,
      referralAccepted: true,
      uidVerified: true,
      multiBroker: true,
      isSpecial: true,
      broker: cleanBroker,
      uid: cleanUid,
      deposit: 500,
      message: 'Special Master UID verified! VIP Unlimited is now unlocked for Pocket Option & Quotex.',
    };
  }

  if (cleanUid === FIXED_NORMAL_UID) {
    const brokerLabel = cleanBroker === 'quotex' ? 'Quotex' : 'Pocket Option';
    return {
      ok: true,
      status: 200,
      referralAccepted: true,
      uidVerified: true,
      multiBroker: false,
      broker: cleanBroker,
      uid: cleanUid,
      deposit: 50,
      message: `Normal VIP unlocked for ${brokerLabel}! Referral UID ${cleanUid} verified.`,
    };
  }

  const brokerMap = registry[cleanBroker] || {};
  const refData = Object.prototype.hasOwnProperty.call(brokerMap, cleanUid) ? brokerMap[cleanUid] : null;
  if (!refData) {
    return {
      ok: false,
      status: 403,
      referralAccepted: false,
      uidVerified: false,
      message: 'UID rejected. This UID was not registered via the official referral link.',
    };
  }

  const deposit = Number(refData.deposit);
  if (deposit < MIN_DEPOSIT_USD) {
    return {
      ok: false,
      status: 403,
      referralAccepted: true,
      uidVerified: false,
      broker: cleanBroker,
      uid: cleanUid,
      deposit,
      message: `Referral UID accepted! Please deposit at least $${MIN_DEPOSIT_USD} in your account to complete verification (Current: $${deposit}).`,
    };
  }

  return {
    ok: true,
    status: 200,
    referralAccepted: true,
    uidVerified: true,
    broker: cleanBroker,
    uid: cleanUid,
    deposit,
    message: `Referral UID accepted & $${deposit} deposit verified! VIP Unlimited is now unlocked.`,
  };
}
