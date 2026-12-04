import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStake,
  applyMartingaleOutcome,
  generateTradingSignal,
  computeAnalytics,
  getAllPairs,
  getAllTimeframes,
  getPairsForBroker,
  getPairsForMarket,
  getTimeframesForBroker,
  getTimeframesForMarket,
  canGenerateSignal,
  resolveSignalOutcome,
  formatClock24h,
  FREE_SIGNAL_LIMIT,
} from './botEngine';
import { hashPassword, verifyPassword, isValidEmail, verifyBrokerUid } from './authRules';

test('password hashing uses salted scrypt and validates accurately', () => {
  const hash = hashPassword('vipPass99');
  assert.equal(verifyPassword('vipPass99', hash), true);
  assert.equal(verifyPassword('wrongPass', hash), false);
  assert.equal(isValidEmail('vip@trader.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

test('referral UID verification accepts referral link first and requires $50+ deposit', () => {
  const passPo = verifyBrokerUid('pocket_option', 'po10001');
  assert.equal(passPo.ok, true);
  assert.equal(passPo.referralAccepted, true);
  assert.equal(passPo.uidVerified, true);
  assert.equal(passPo.deposit, 50);

  const failPo = verifyBrokerUid('pocket_option', 'PO10002');
  assert.equal(failPo.ok, false);
  assert.equal(failPo.referralAccepted, true);
  assert.equal(failPo.uidVerified, false);
  assert.equal(failPo.status, 403);
  assert.equal(failPo.deposit, 25);

  const passQx = verifyBrokerUid('quotex', 'QX554433');
  assert.equal(passQx.ok, true);
  assert.equal(passQx.referralAccepted, true);
  assert.equal(passQx.uidVerified, true);
  assert.equal(passQx.deposit, 200);

  const missingUid = verifyBrokerUid('quotex', 'UNKNOWN1');
  assert.equal(missingUid.ok, false);
  assert.equal(missingUid.referralAccepted, false);
  assert.equal(missingUid.uidVerified, false);
  assert.equal(missingUid.status, 403);
});

test('Martingale progression advances 1x -> 2x -> 4x -> 8x and resets on WIN or 8x LOSS', () => {
  let state = { baseStake: 10, stepIndex: 0, netPnl: 0 };
  assert.equal(calculateStake(state.baseStake, state.stepIndex), 10);

  const r1 = applyMartingaleOutcome(state, 'LOSS');
  state = { ...state, stepIndex: r1.stepIndex, netPnl: r1.netPnl };
  assert.equal(state.stepIndex, 1);
  assert.equal(calculateStake(state.baseStake, state.stepIndex), 20);
  assert.equal(state.netPnl, -10);

  const r2 = applyMartingaleOutcome(state, 'LOSS');
  state = { ...state, stepIndex: r2.stepIndex, netPnl: r2.netPnl };
  assert.equal(state.stepIndex, 2);
  assert.equal(calculateStake(state.baseStake, state.stepIndex), 40);

  const r3 = applyMartingaleOutcome(state, 'LOSS');
  state = { ...state, stepIndex: r3.stepIndex, netPnl: r3.netPnl };
  assert.equal(state.stepIndex, 3);
  assert.equal(calculateStake(state.baseStake, state.stepIndex), 80);

  const winReset = applyMartingaleOutcome(state, 'WIN', 0.85);
  assert.equal(winReset.stepIndex, 0);
  assert.equal(winReset.delta, 68);
  assert.equal(winReset.netPnl, -2);

  const lossReset = applyMartingaleOutcome(state, 'LOSS');
  assert.equal(lossReset.stepIndex, 0);
  assert.equal(lossReset.netPnl, -150);
});

test('signal generator and analytics produce consistent results', () => {
  const otcPairs = getPairsForMarket('otc');
  const otcTimeframes = getTimeframesForMarket('otc');
  assert.ok(otcPairs.length > 0);
  assert.ok(otcTimeframes.length > 0);

  const sig1 = generateTradingSignal({
    pair: otcPairs[0],
    broker: 'pocket_option',
    timeframe: otcTimeframes[2],
    seed: 0.72,
    now: new Date('2026-12-03T12:00:00.000Z'),
  });
  assert.equal(sig1.direction, 'CALL');
  assert.equal(sig1.strategies.length, 5);
  assert.ok(sig1.strength >= 78 && sig1.strength <= 96);

  const settled = [
    { ...sig1, outcome: 'WIN' as const, pnlDelta: 8.5, stepMultiplier: 1 },
    { ...sig1, id: 'sig_2', outcome: 'LOSS' as const, pnlDelta: -10, stepMultiplier: 1 },
  ];
  const analytics = computeAnalytics(settled);
  assert.equal(analytics.wins, 1);
  assert.equal(analytics.losses, 1);
  assert.equal(analytics.winRate, 50);
  assert.deepEqual(analytics.equityPoints, [0, -10, -1.5]);
});

test('mixed OTC+LIVE catalog and 3/3 100%-win free trial before VIP unlock', () => {
  const allPairs = getAllPairs();
  const allTfs = getAllTimeframes();
  assert.ok(allPairs.some((p) => p.market === 'otc'));
  assert.ok(allPairs.some((p) => p.market === 'live'));
  assert.equal(allTfs.length, 11);

  const poTfs = getTimeframesForBroker('pocket_option').map((t) => t.label);
  assert.deepEqual(poTfs, ['3 sec', '15 sec', '30 sec', '1 min', '3 min', '5 min', '30 min', '1 hour']);

  const qxTfs = getTimeframesForBroker('quotex').map((t) => t.label);
  assert.deepEqual(qxTfs, [
    '5 sec',
    '10 sec',
    '15 sec',
    '30 sec',
    '1 min',
    '2 min',
    '5 min',
    '10 min',
    '15 min',
    '30 min',
    '1 hour',
  ]);

  // Free trial slots 1..3 for unverified user
  assert.equal(FREE_SIGNAL_LIMIT, 3);
  const g0 = canGenerateSignal({ verifiedUid: null, freeSignalsUsed: 0, activeOutcome: null });
  assert.equal(g0.allowed, true);
  assert.equal(g0.isFreeTrial, true);
  assert.equal(g0.freeRemaining, 3);
  assert.equal(g0.requiresVipUnlock, false);

  // Guaranteed WIN for all free trial signals even with worst randomValue
  assert.equal(resolveSignalOutcome({ strength: 78, isFreeTrial: true, randomValue: 0.9999 }), 'WIN');
  assert.equal(resolveSignalOutcome({ strength: 78, isFreeTrial: false, randomValue: 0.9999 }), 'LOSS');

  // When 3rd free trial signal is still pending, do not interrupt with VIP lock yet
  const g3Pending = canGenerateSignal({ verifiedUid: null, freeSignalsUsed: 3, activeOutcome: 'PENDING' });
  assert.equal(g3Pending.allowed, false);
  assert.equal(g3Pending.requiresVipUnlock, false);

  // Once 3/3 free signals settle, Unlock VIP is required
  const g3Done = canGenerateSignal({ verifiedUid: null, freeSignalsUsed: 3, activeOutcome: 'WIN' });
  assert.equal(g3Done.allowed, false);
  assert.equal(g3Done.freeRemaining, 0);
  assert.equal(g3Done.requiresVipUnlock, true);

  // Once UID is verified, unlimited signals are unlocked
  const gVip = canGenerateSignal({ verifiedUid: 'PO10001', freeSignalsUsed: 3, activeOutcome: 'WIN' });
  assert.equal(gVip.allowed, true);
  assert.equal(gVip.isFreeTrial, false);
  assert.equal(gVip.requiresVipUnlock, false);
});

test('formatClock24h returns padded 24-hour HH:MM:SS timestamps', () => {
  assert.equal(formatClock24h(new Date(2026, 11, 3, 0, 5, 9)), '00:05:09');
  assert.equal(formatClock24h(new Date(2026, 11, 3, 13, 42, 7)), '13:42:07');
  assert.equal(formatClock24h(new Date(2026, 11, 3, 23, 59, 59)), '23:59:59');
});

test('broker pair catalogs match active Quotex & Pocket Option FX pairs without crypto coins', () => {
  const qx = getPairsForBroker('quotex');
  const po = getPairsForBroker('pocket_option');
  assert.equal(qx.length, 20);
  assert.equal(qx[0].symbol, 'USD/MXN');
  assert.equal(qx[qx.length - 1].symbol, 'NZD/CHF');
  assert.equal(qx.some((p) => p.symbol.includes('BTC')), false);
  assert.equal(po.some((p) => p.symbol.includes('BTC')), false);
});
