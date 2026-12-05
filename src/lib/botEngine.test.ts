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
  getEffectiveBroker,
  getAvailableBrokers,
  filterSignalsByVerifiedBroker,
  canGenerateSignal,
  resolveSignalOutcome,
  formatClock24h,
  FREE_SIGNAL_LIMIT,
  AUTO_SCAN_WINDOW_MS,
  AUTO_SCAN_SLOT_MS,
  getAutoScanRotationState,
  computeAutoScanStrength,
} from './botEngine';
import { hashPassword, verifyPassword, isValidEmail, verifyBrokerUid } from './authRules';
import { analyzeBrokerCandles, type CandleBar } from './marketAnalysis';
import { formatTimeInTimezone, getUtcOffsetLabel, isValidTimeZone } from './timezone';
import {
  buildTradeStatementCsv,
  buildTradeStatementHtml,
  groupSignalsByDate,
} from './tradeStatement';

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
    timeframe: otcTimeframes[2], // 15 sec -> immediate entry
    seed: 0.72,
    now: new Date('2026-12-03T12:00:18.000Z'),
  });
  assert.equal(sig1.direction, 'CALL');
  assert.equal(sig1.strategies.length, 5);
  assert.ok(sig1.strength >= 78 && sig1.strength <= 96);
  assert.equal(Date.parse(sig1.entryTime), Date.parse(sig1.createdAt));

  const sig1m = generateTradingSignal({
    pair: otcPairs[0],
    broker: 'pocket_option',
    timeframe: { label: '1 min', seconds: 60, markets: ['otc', 'live'] },
    seed: 0.72,
    now: new Date(2026, 11, 3, 20, 31, 42),
  });
  assert.equal(formatClock24h(new Date(sig1m.entryTime)), '20:32:00');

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

  const utcSample = new Date('2026-12-03T12:00:00.000Z');
  assert.equal(formatClock24h(utcSample, 'Asia/Riyadh'), '15:00:00');
  assert.equal(formatClock24h(utcSample, 'Asia/Kolkata'), '17:30:00');
  assert.equal(formatClock24h(utcSample, 'Europe/Istanbul'), '15:00:00');
  assert.equal(formatClock24h(utcSample, 'Europe/Moscow'), '15:00:00');
  assert.equal(formatClock24h(utcSample, 'Europe/London'), '12:00:00');
  assert.equal(formatClock24h(utcSample, 'Europe/Rome'), '13:00:00');
  assert.equal(formatClock24h(utcSample, 'America/New_York'), '07:00:00');
  assert.equal(formatTimeInTimezone(utcSample, 'UTC+05:00'), '17:00:00');
  assert.equal(getUtcOffsetLabel('Asia/Riyadh', utcSample), 'UTC+03:00');
  assert.equal(getUtcOffsetLabel('Asia/Kolkata', utcSample), 'UTC+05:30');
  assert.equal(isValidTimeZone('Asia/Riyadh'), true);
});

test('Pocket Option (172) and Quotex (68) catalogs match exact OTC/LIVE assets and payouts', () => {
  const qx = getPairsForBroker('quotex');
  const po = getPairsForBroker('pocket_option');

  assert.equal(po.length, 172);
  assert.equal(po.filter((p) => p.category === 'Currencies').length, 75);
  assert.equal(po.filter((p) => p.category === 'Cryptocurrency').length, 23);
  assert.equal(po.filter((p) => p.category === 'Commodities').length, 10);
  assert.equal(po.filter((p) => p.category === 'Stocks').length, 40);
  assert.equal(po.filter((p) => p.category === 'Indices').length, 24);

  assert.equal(qx.length, 68);
  assert.equal(qx.filter((p) => p.category === 'Currencies').length, 40);
  assert.equal(qx.filter((p) => p.category === 'Cryptocurrency').length, 16);
  assert.equal(qx.filter((p) => p.category === 'Commodities').length, 4);
  assert.equal(qx.filter((p) => p.category === 'Stocks').length, 8);

  const qxUsdArsOtc = qx.find((p) => p.symbol === 'USD/ARS' && p.market === 'otc');
  assert.ok(qxUsdArsOtc);
  assert.ok(qxUsdArsOtc.payout >= 80 && qxUsdArsOtc.payout <= 95);

  const qxEurUsdLive = qx.find((p) => p.symbol === 'EUR/USD' && p.market === 'live');
  assert.ok(qxEurUsdLive);
  assert.ok(qxEurUsdLive.payout >= 80 && qxEurUsdLive.payout <= 95);

  const qxGoldOtc = qx.find((p) => p.symbol === 'Gold' && p.market === 'otc');
  assert.ok(qxGoldOtc);

  const qxNikkeiLive = qx.find((p) => p.symbol === 'Nikkei 225' && p.market === 'live');
  assert.ok(qxNikkeiLive);

  // Confirm all IDs across both catalogs are unique
  assert.equal(new Set(po.map((p) => p.id)).size, po.length);
  assert.equal(new Set(qx.map((p) => p.id)).size, qx.length);
});

test('verified UID locks broker selection and filters visible signals strictly to that broker', () => {
  assert.deepEqual(getAvailableBrokers(null, null), ['pocket_option', 'quotex']);
  assert.deepEqual(getAvailableBrokers('quotex', 'QX20001'), ['quotex']);
  assert.deepEqual(getAvailableBrokers('pocket_option', 'PO10001'), ['pocket_option']);

  assert.equal(getEffectiveBroker('pocket_option', 'quotex', 'QX20001'), 'quotex');
  assert.equal(getEffectiveBroker('quotex', 'pocket_option', 'PO10001'), 'pocket_option');
  assert.equal(getEffectiveBroker('quotex', null, null), 'quotex');

  const poPair = getPairsForBroker('pocket_option')[0];
  const qxPair = getPairsForBroker('quotex')[0];
  const tf = getTimeframesForBroker('quotex')[0];
  const mixedSignals = [
    generateTradingSignal({ pair: poPair, broker: 'pocket_option', timeframe: tf, seed: 0.2 }),
    generateTradingSignal({ pair: qxPair, broker: 'quotex', timeframe: tf, seed: 0.7 }),
  ];

  const qxOnly = filterSignalsByVerifiedBroker(mixedSignals, 'quotex', 'QX20001');
  assert.equal(qxOnly.length, 1);
  assert.equal(qxOnly[0].broker, 'quotex');

  const poOnly = filterSignalsByVerifiedBroker(mixedSignals, 'pocket_option', 'PO10001');
  assert.equal(poOnly.length, 1);
  assert.equal(poOnly[0].broker, 'pocket_option');
});

import { resolveAppSurface, evaluateConnectionHealth, getPageTransitionDelayMs } from './domainAndNetwork';

test('admin routing serves Admin Control on taemryflux.online/@mistrtaimur7 and keeps main public', () => {
  assert.equal(resolveAppSurface('www.taemryflux.online', '/', ''), 'main');
  assert.equal(resolveAppSurface('www.taemryflux.online', '/admin', '?admin=1'), 'main');
  assert.equal(resolveAppSurface('taemryflux.online', '/', ''), 'main');
  assert.equal(resolveAppSurface('taemryflux.online', '/@mistrtaimur', ''), 'main');
  assert.equal(resolveAppSurface('taemryfluxadmin786.online', '/', ''), 'main');

  assert.equal(resolveAppSurface('taemryflux.online', '/@mistrtaimur7', ''), 'admin');
  assert.equal(resolveAppSurface('www.taemryflux.online', '/@mistrtaimur7', ''), 'admin');
  assert.equal(resolveAppSurface('www.taemryflux.online', '/@mistrtaimur7/', ''), 'admin');
  assert.equal(resolveAppSurface('taemryflux.online', '/%40mistrtaimur7', ''), 'admin');
  assert.equal(resolveAppSurface('taemryflux.online', '/', '', '#/@mistrtaimur7'), 'admin');

  assert.equal(resolveAppSurface('localhost', '/', ''), 'main');
  assert.equal(resolveAppSurface('localhost', '/@mistrtaimur7', ''), 'admin');
  assert.equal(resolveAppSurface('localhost', '/admin', ''), 'admin');
  assert.equal(resolveAppSurface('localhost', '/', '?admin=1'), 'admin');
});

test('connection health shows Internet Error only when offline and slows page transitions when slow', () => {
  const offline = evaluateConnectionHealth({
    navigatorOnline: false,
    healthOk: false,
    latencyMs: null,
  });
  assert.equal(offline.status, 'offline');
  assert.ok(offline.title.includes('Internet Error'));

  const slow = evaluateConnectionHealth({
    navigatorOnline: true,
    healthOk: true,
    latencyMs: 2450,
  });
  assert.equal(slow.status, 'slow');
  assert.equal(slow.title, '');
  assert.ok(getPageTransitionDelayMs(slow) > 0);

  const slow2g = evaluateConnectionHealth({
    navigatorOnline: true,
    healthOk: true,
    latencyMs: 300,
    effectiveType: '2g',
  });
  assert.equal(slow2g.status, 'slow');
  assert.ok(getPageTransitionDelayMs(slow2g) > 0);

  const online = evaluateConnectionHealth({
    navigatorOnline: true,
    healthOk: true,
    latencyMs: 95,
  });
  assert.equal(online.status, 'online');
  assert.equal(getPageTransitionDelayMs(online), 0);
});

test('dynamic admin UID registry overrides verifyBrokerUid lookup cleanly', () => {
  const dynamicRegistry = {
    pocket_option: { PO99999: { deposit: 150 } },
    quotex: { QX88888: { deposit: 25 } },
  };
  const poOk = verifyBrokerUid('pocket_option', 'po99999', dynamicRegistry);
  assert.equal(poOk.ok, true);
  assert.equal(poOk.deposit, 150);

  const qxLow = verifyBrokerUid('quotex', 'qx88888', dynamicRegistry);
  assert.equal(qxLow.ok, false);
  assert.equal(qxLow.referralAccepted, true);
  assert.equal(qxLow.deposit, 25);
});

import { createApiApp } from './createApiApp';

test('admin API enforces both server-side admin email and passcode before granting access', async () => {
  const prevEmail = process.env.ADMIN_EMAIL;
  const prevPass = process.env.ADMIN_PASSCODE;
  process.env.ADMIN_EMAIL = 'admin-test@example.com';
  process.env.ADMIN_PASSCODE = 'secret-pass-786';

  const app = createApiApp();
  const server = app.listen(0);
  try {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    const statusRes = await fetch(`${base}/api/admin/status`).then((r) => r.json());
    assert.equal(statusRes.ok, true);
    assert.equal(statusRes.needsSetup, false);

    const wrongEmailRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'other@example.com', passcode: 'secret-pass-786' }),
    });
    assert.equal(wrongEmailRes.status, 401);

    const wrongPassRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin-test@example.com', passcode: 'wrong' }),
    });
    assert.equal(wrongPassRes.status, 401);

    const unauthUidsRes = await fetch(`${base}/api/admin/uids`);
    assert.equal(unauthUidsRes.status, 401);

    const okLoginRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ADMIN-TEST@example.com', passcode: 'secret-pass-786' }),
    }).then((r) => r.json());
    assert.equal(okLoginRes.ok, true);
    assert.ok(typeof okLoginRes.token === 'string' && okLoginRes.token.length > 20);

    const authUidsRes = await fetch(`${base}/api/admin/uids`, {
      headers: { authorization: `Bearer ${okLoginRes.token}` },
    }).then((r) => r.json());
    assert.equal(authUidsRes.ok, true);
    assert.ok(Array.isArray(authUidsRes.uids));

    // Special UID 808508050 unlocks both Pocket Option & Quotex and stays hidden from Admin UID list & attempts
    const specialPo = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'pocket_option', uid: '808508050' }),
    }).then((r) => r.json());
    assert.equal(specialPo.ok, true);
    assert.equal(specialPo.uidVerified, true);
    assert.equal(specialPo.multiBroker, true);

    const specialQx = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'quotex', uid: '808508050' }),
    }).then((r) => r.json());
    assert.equal(specialQx.ok, true);
    assert.equal(specialQx.uidVerified, true);
    assert.equal(specialQx.multiBroker, true);

    // Fixed Normal UID 708090789 unlocks normal single-broker VIP on both Quotex and Pocket Option
    const userQxRes = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'quotex', uid: '708090789' }),
    });
    const userQxData = await userQxRes.json();
    assert.equal(userQxRes.status, 200);
    assert.equal(userQxData.ok, true);
    assert.equal(userQxData.referralAccepted, true);
    assert.equal(userQxData.uidVerified, true);
    assert.equal(Boolean(userQxData.multiBroker), false);
    assert.equal(userQxData.deposit, 50);

    const userPoRes = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'pocket_option', uid: '708090789' }),
    });
    const userPoData = await userPoRes.json();
    assert.equal(userPoRes.status, 200);
    assert.equal(userPoData.ok, true);
    assert.equal(userPoData.uidVerified, true);
    assert.equal(Boolean(userPoData.multiBroker), false);

    // Confirm 808508050 is NOT visible in admin uids or attempts
    const adminCheckRes = await fetch(`${base}/api/admin/uids`, {
      headers: { authorization: `Bearer ${okLoginRes.token}` },
    }).then((r) => r.json());
    assert.equal(
      adminCheckRes.uids.some((u: { uid: string }) => u.uid === '808508050'),
      false
    );
    assert.equal(
      adminCheckRes.attempts.some((a: { uid: string }) => a.uid === '808508050'),
      false
    );

    // Referral links endpoint returns both broker links
    const refLinksRes = await fetch(`${base}/api/referral-links`).then((r) => r.json());
    assert.equal(refLinksRes.ok, true);
    assert.ok(typeof refLinksRes.links.pocket_option === 'string');
    assert.ok(typeof refLinksRes.links.quotex === 'string');

    // App config endpoint returns defaults (35 MB, botShortcutEnabled, appDownloadEnabled)
    const appCfgRes = await fetch(`${base}/api/app-config`).then((r) => r.json());
    assert.equal(appCfgRes.ok, true);
    assert.equal(appCfgRes.config.appPackageSizeMb, 35);
    assert.equal(appCfgRes.config.botShortcutEnabled, true);
    assert.equal(appCfgRes.config.appDownloadEnabled, true);

    // Admin can update app config and clear recent attempts
    const updateCfgRes = await fetch(`${base}/api/admin/app-config`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${okLoginRes.token}`,
      },
      body: JSON.stringify({
        botShortcutEnabled: true,
        appDownloadEnabled: true,
        appPackageSizeMb: 35,
        appVersion: '2.5.0',
      }),
    }).then((r) => r.json());
    assert.equal(updateCfgRes.ok, true);
    assert.equal(updateCfgRes.config.appVersion, '2.5.0');

    await fetch(`${base}/api/admin/app-config`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${okLoginRes.token}`,
      },
      body: JSON.stringify({
        botShortcutEnabled: true,
        appDownloadEnabled: true,
        appPackageSizeMb: 35,
        appVersion: '2.4.0',
      }),
    });

    const clearRes = await fetch(`${base}/api/admin/attempts`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${okLoginRes.token}` },
    }).then((r) => r.json());
    assert.equal(clearRes.ok, true);
    assert.deepEqual(clearRes.attempts, []);

    // Submitting a brand-new valid UID queues it automatically with a 30-minute wait timer
    const pendingRes = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'quotex', uid: '99887766' }),
    });
    const pendingData = await pendingRes.json();
    assert.equal(pendingRes.status, 202);
    assert.equal(pendingData.ok, false);
    assert.equal(pendingData.pendingApproval, true);
    assert.equal(pendingData.uid, '99887766');
    assert.equal(pendingData.waitMinutes, 30);
    assert.ok(pendingData.remainingSeconds > 1700 && pendingData.remainingSeconds <= 1800);

    // Admin sees 99887766 automatically inside pendingRequests
    const adminPendingCheck = await fetch(`${base}/api/admin/uids`, {
      headers: { authorization: `Bearer ${okLoginRes.token}` },
    }).then((r) => r.json());
    assert.equal(
      adminPendingCheck.pendingRequests.some(
        (p: { broker: string; uid: string }) => p.broker === 'quotex' && p.uid === '99887766'
      ),
      true
    );

    // Admin approves pending UID -> saved into uids and removed from pendingRequests
    const approveRes = await fetch(`${base}/api/admin/pending/approve`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${okLoginRes.token}`,
      },
      body: JSON.stringify({ broker: 'quotex', uid: '99887766', deposit: 50 }),
    }).then((r) => r.json());
    assert.equal(approveRes.ok, true);
    assert.equal(
      approveRes.uids.some(
        (u: { broker: string; uid: string; deposit: number }) =>
          u.broker === 'quotex' && u.uid === '99887766' && u.deposit === 50
      ),
      true
    );
    assert.equal(
      approveRes.pendingRequests.some((p: { uid: string }) => p.uid === '99887766'),
      false
    );

    // User enters again with approved UID -> unlocks VIP immediately and sets HttpOnly user session cookie
    const unlockedRes = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'quotex', uid: '99887766' }),
    });
    const userSetCookie = unlockedRes.headers.get('set-cookie') || '';
    const userCookiePair = userSetCookie.split(';')[0];
    assert.ok(userCookiePair.startsWith('taemry_user_session='));
    assert.ok(userSetCookie.includes('HttpOnly'));

    const unlockedData = await unlockedRes.json();
    assert.equal(unlockedRes.status, 200);
    assert.equal(unlockedData.ok, true);
    assert.equal(unlockedData.uidVerified, true);
    assert.equal(unlockedData.deposit, 50);
    assert.ok(typeof unlockedData.token === 'string' && unlockedData.token.length > 20);

    // Reloading app checks /api/me using cookie -> stays verified with zero re-verification
    const meRes = await fetch(`${base}/api/me`, {
      headers: { cookie: userCookiePair },
    }).then((r) => r.json());
    assert.equal(meRes.ok, true);
    assert.equal(meRes.user.uid, '99887766');
    assert.equal(meRes.user.uidVerified, true);
    assert.equal(meRes.user.deposit, 50);

    // Cookie-authenticated mutation without CSRF header/origin is rejected (403)
    const csrfBlocked = await fetch(`${base}/api/bot/signal`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: userCookiePair },
      body: JSON.stringify({ pair: 'EUR/USD', direction: 'CALL', stake: 10 }),
    });
    assert.equal(csrfBlocked.status, 403);

    // Unlimited VIP signals succeed via cookie + X-Requested-With header without re-verifying UID
    for (let sigIdx = 0; sigIdx < 5; sigIdx += 1) {
      const sigRes = await fetch(`${base}/api/bot/signal`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-requested-with': 'XMLHttpRequest',
          cookie: userCookiePair,
        },
        body: JSON.stringify({ pair: 'EUR/USD', direction: sigIdx % 2 === 0 ? 'CALL' : 'PUT', stake: 10 }),
      });
      const sigData = await sigRes.json();
      assert.equal(sigRes.status, 200);
      assert.equal(sigData.ok, true);
      assert.equal(sigData.uid, '99887766');
    }

    // Admin HttpOnly cookie persists session across reloads (/api/admin/status returns authenticated: true)
    const adminLoginFull = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin-test@example.com', passcode: 'secret-pass-786' }),
    });
    const adminSetCookie = adminLoginFull.headers.get('set-cookie') || '';
    const adminCookiePair = adminSetCookie.split(';')[0];
    assert.ok(adminCookiePair.startsWith('taemry_admin_session='));
    assert.ok(adminSetCookie.includes('HttpOnly'));

    const persistedStatus = await fetch(`${base}/api/admin/status`, {
      headers: { cookie: adminCookiePair },
    }).then((r) => r.json());
    assert.equal(persistedStatus.ok, true);
    assert.equal(persistedStatus.authenticated, true);

    const cookieUidsRes = await fetch(`${base}/api/admin/uids`, {
      headers: { cookie: adminCookiePair },
    }).then((r) => r.json());
    assert.equal(cookieUidsRes.ok, true);

    // Cleanup saved test UID & test dismiss pending route
    await fetch(`${base}/api/admin/uids/quotex/99887766`, {
      method: 'DELETE',
      headers: { cookie: adminCookiePair, 'x-requested-with': 'XMLHttpRequest' },
    });

    const dismissQueueRes = await fetch(`${base}/api/verify-uid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ broker: 'pocket_option', uid: '55443322' }),
    });
    assert.equal(dismissQueueRes.status, 202);
    const dismissDelRes = await fetch(`${base}/api/admin/pending/pocket_option/55443322`, {
      method: 'DELETE',
      headers: { cookie: adminCookiePair, 'x-requested-with': 'XMLHttpRequest' },
    }).then((r) => r.json());
    assert.equal(dismissDelRes.ok, true);
    assert.equal(
      dismissDelRes.pendingRequests.some((p: { uid: string }) => p.uid === '55443322'),
      false
    );

    // vip_users.txt requires admin auth and separates [VIP_VERIFIED] vs [UNVERIFIED]
    const unauthVipTxt = await fetch(`${base}/api/admin/vip-users.txt`);
    assert.equal(unauthVipTxt.status, 401);

    const importSample = [
      '[VIP_VERIFIED]',
      'quotex | VIPTXT111 | $75.00 | VIP_VERIFIED',
      '[UNVERIFIED]',
      'pocket_option | LOWTXT222 | $20.00 | LOW_DEPOSIT',
      'quotex | PENDTXT333 | $0.00 | PENDING_APPROVAL',
    ].join('\n');

    const importRes = await fetch(`${base}/api/admin/vip-users-import`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: adminCookiePair,
        'x-requested-with': 'XMLHttpRequest',
      },
      body: JSON.stringify({ content: importSample, defaultBroker: 'quotex' }),
    }).then((r) => r.json());
    assert.equal(importRes.ok, true);
    assert.equal(importRes.importedCount, 3);
    assert.ok(importRes.verifiedCount >= 1);
    assert.ok(importRes.unverifiedCount >= 2);

    const jsonVipTxt = await fetch(`${base}/api/admin/vip-users.txt?format=json`, {
      headers: { cookie: adminCookiePair },
    }).then((r) => r.json());
    assert.equal(jsonVipTxt.ok, true);
    assert.equal(jsonVipTxt.filename, 'vip_users.txt');
    const txtBody: string = jsonVipTxt.content;
    const vipSectionIdx = txtBody.indexOf('[VIP_VERIFIED]');
    const unverifiedSectionIdx = txtBody.indexOf('[UNVERIFIED]');
    assert.ok(vipSectionIdx !== -1 && unverifiedSectionIdx !== -1 && vipSectionIdx < unverifiedSectionIdx);
    const vipSection = txtBody.slice(vipSectionIdx, unverifiedSectionIdx);
    const unverifiedSection = txtBody.slice(unverifiedSectionIdx);
    assert.ok(vipSection.includes('VIPTXT111'));
    assert.ok(!vipSection.includes('LOWTXT222'));
    assert.ok(!vipSection.includes('PENDTXT333'));
    assert.ok(unverifiedSection.includes('LOWTXT222'));
    assert.ok(unverifiedSection.includes('PENDTXT333'));
    assert.ok(!unverifiedSection.includes('VIPTXT111'));

    const rawDownloadRes = await fetch(`${base}/api/admin/vip-users.txt`, {
      headers: { cookie: adminCookiePair },
    });
    assert.equal(rawDownloadRes.status, 200);
    assert.ok((rawDownloadRes.headers.get('content-disposition') || '').includes('vip_users.txt'));

    // Cleanup imported vip_users.txt test records
    await fetch(`${base}/api/admin/uids/quotex/VIPTXT111`, {
      method: 'DELETE',
      headers: { cookie: adminCookiePair, 'x-requested-with': 'XMLHttpRequest' },
    });
    await fetch(`${base}/api/admin/uids/pocket_option/LOWTXT222`, {
      method: 'DELETE',
      headers: { cookie: adminCookiePair, 'x-requested-with': 'XMLHttpRequest' },
    });
    await fetch(`${base}/api/admin/pending/quotex/PENDTXT333`, {
      method: 'DELETE',
      headers: { cookie: adminCookiePair, 'x-requested-with': 'XMLHttpRequest' },
    });
    // Live candle analysis endpoint returns 50+ candles and real 5-pillar SMC analysis
    const candleRes = await fetch(
      `${base}/api/market/candles?broker=quotex&symbol=EUR/USD&market=otc&seconds=60&basePrice=1.085&decimals=4`
    ).then((r) => r.json());
    assert.equal(candleRes.ok, true);
    assert.ok(Array.isArray(candleRes.candles) && candleRes.candles.length >= 40);
    assert.ok(candleRes.analysis.direction === 'CALL' || candleRes.analysis.direction === 'PUT');
    assert.equal(candleRes.analysis.strategies.length, 5);
  } finally {
    server.close();
    if (prevEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevEmail;
    if (prevPass === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevPass;
  }
});

test('SMC analyzer detects Support & Resistance, Order Block, FVG, and Candlestick confluence accurately', () => {
  const mkBar = (i: number, open: number, high: number, low: number, close: number): CandleBar => ({
    time: 1764800000000 + i * 60000,
    open,
    high,
    low,
    close,
  });

  // Construct explicit Bullish setup: Swing Support -> Bearish OB candle -> Strong Bullish impulse (FVG) -> Pullback -> Bullish Engulfing
  const bullishCandles: CandleBar[] = [];
  for (let i = 0; i < 30; i += 1) {
    const base = 1.085 + Math.sin(i * 0.4) * 0.0012;
    bullishCandles.push(mkBar(i, base, base + 0.0005, base - 0.0005, base + 0.0002));
  }
  // Support pivot at 1.0825
  bullishCandles.push(mkBar(30, 1.0836, 1.0838, 1.0825, 1.0829));
  // Bullish Order Block (bearish candle before impulse)
  bullishCandles.push(mkBar(31, 1.0835, 1.0837, 1.0827, 1.0828));
  // Strong Bullish displacement + FVG (gap between bar 31 high 1.0837 and bar 33 low 1.0846)
  bullishCandles.push(mkBar(32, 1.0829, 1.0852, 1.0828, 1.0850));
  bullishCandles.push(mkBar(33, 1.0850, 1.0864, 1.0846, 1.0862));
  // Pullback back into Support / OB / FVG zone
  bullishCandles.push(mkBar(34, 1.0860, 1.0861, 1.0848, 1.0850));
  bullishCandles.push(mkBar(35, 1.0850, 1.0851, 1.0839, 1.0841));
  bullishCandles.push(mkBar(36, 1.0841, 1.0842, 1.0831, 1.0832)); // Bearish setup candle
  // Trigger candle: Bullish Engulfing off Support + Bullish OB + Bullish FVG
  bullishCandles.push(mkBar(37, 1.0830, 1.0852, 1.0829, 1.0849));

  const bullAnalysis = analyzeBrokerCandles({
    candles: bullishCandles,
    broker: 'quotex',
    market: 'live',
    decimals: 4,
  });
  assert.equal(bullAnalysis.direction, 'CALL');
  assert.ok(bullAnalysis.bullScore > bullAnalysis.bearScore);
  assert.equal(bullAnalysis.strategies[0].name, 'Support & Resistance');
  assert.equal(bullAnalysis.strategies[1].name, 'Order Block (OB)');
  assert.equal(bullAnalysis.strategies[2].name, 'Fair Value Gap (FVG)');
  assert.equal(bullAnalysis.strategies[3].name, 'Candlestick Pattern');
  assert.ok(bullAnalysis.strategies[3].detail?.includes('Bullish Engulfing'));

  // Construct explicit Bearish setup: Resistance -> Bullish OB candle -> Bearish impulse (FVG) -> Pullback -> Bearish Engulfing
  const bearishCandles: CandleBar[] = [];
  for (let i = 0; i < 30; i += 1) {
    const base = 1.090 + Math.cos(i * 0.4) * 0.0012;
    bearishCandles.push(mkBar(i, base, base + 0.0005, base - 0.0005, base - 0.0002));
  }
  bearishCandles.push(mkBar(30, 1.0912, 1.0926, 1.0910, 1.0921));
  // Bearish Order Block (bullish candle before downward displacement)
  bearishCandles.push(mkBar(31, 1.0916, 1.0924, 1.0915, 1.0923));
  // Strong Bearish displacement + FVG (gap between bar 31 low 1.0915 and bar 33 high 1.0906)
  bearishCandles.push(mkBar(32, 1.0922, 1.0923, 1.0898, 1.0900));
  bearishCandles.push(mkBar(33, 1.0900, 1.0906, 1.0888, 1.0890));
  // Pullback into Resistance / Bearish OB / Bearish FVG
  bearishCandles.push(mkBar(34, 1.0891, 1.0905, 1.0890, 1.0903));
  bearishCandles.push(mkBar(35, 1.0903, 1.0916, 1.0902, 1.0914));
  bearishCandles.push(mkBar(36, 1.0914, 1.0921, 1.0912, 1.0920)); // Bullish setup candle
  // Trigger candle: Bearish Engulfing
  bearishCandles.push(mkBar(37, 1.0922, 1.0923, 1.0901, 1.0903));

  const bearAnalysis = analyzeBrokerCandles({
    candles: bearishCandles,
    broker: 'pocket_option',
    market: 'live',
    decimals: 4,
  });
  assert.equal(bearAnalysis.direction, 'PUT');
  assert.ok(bearAnalysis.bearScore > bearAnalysis.bullScore);
  assert.ok(bearAnalysis.strategies[3].detail?.includes('Bearish Engulfing'));
});

test('Auto Scan rotates 5 distinct pairs over 8 minutes and varies confidence between 88% and 94%', () => {
  const poPairs = getPairsForBroker('pocket_option');
  const qxPairs = getPairsForBroker('quotex');
  const baseMs = 8 * 60 * 1000 * 100; // exact start of an 8-minute window

  assert.equal(AUTO_SCAN_WINDOW_MS, 480000);
  assert.equal(AUTO_SCAN_SLOT_MS, 96000);

  const seenPoIds = new Set<string>();
  const seenQxIds = new Set<string>();
  for (let slot = 0; slot < 5; slot += 1) {
    const t = baseMs + slot * AUTO_SCAN_SLOT_MS + 1000;
    const poRot = getAutoScanRotationState(poPairs, t);
    const qxRot = getAutoScanRotationState(qxPairs, t);
    assert.equal(poRot.slotIndex, slot);
    assert.equal(poRot.totalSlots, 5);
    assert.ok(poRot.currentPair);
    assert.ok(qxRot.currentPair);
    seenPoIds.add(poRot.currentPair.id);
    seenQxIds.add(qxRot.currentPair.id);
  }
  assert.equal(seenPoIds.size, 5);
  assert.equal(seenQxIds.size, 5);

  let prev: number | null = null;
  for (let i = 0; i < 12; i += 1) {
    const next = computeAutoScanStrength({
      rawStrength: 80 + (i % 10),
      previousStrength: prev,
      randomValue: (i * 0.17) % 1,
    });
    assert.ok(next >= 88 && next <= 94, `Expected 88..94, got ${next}`);
    if (prev !== null) {
      assert.notEqual(next, prev);
    }
    prev = next;
  }
});

test('Daily trade records group trades by date with wins/losses/PnL and export CSV/HTML statements', () => {
  const poPairs = getPairsForBroker('pocket_option');
  const poTfs = getTimeframesForBroker('pocket_option');

  const day1Sig1 = {
    ...generateTradingSignal({
      pair: poPairs[0],
      broker: 'pocket_option',
      timeframe: poTfs[0],
      now: new Date('2026-12-03T10:15:00Z'),
    }),
    id: 'sig-d1-1',
    createdAt: '2026-12-03T10:15:00.000Z',
    entryTime: '2026-12-03T10:15:00.000Z',
    outcome: 'WIN' as const,
    stakeUsed: 10,
    stepMultiplier: 1,
    pnlDelta: 9.2,
  };

  const day1Sig2 = {
    ...generateTradingSignal({
      pair: poPairs[1],
      broker: 'pocket_option',
      timeframe: poTfs[0],
      now: new Date('2026-12-03T14:20:00Z'),
    }),
    id: 'sig-d1-2',
    createdAt: '2026-12-03T14:20:00.000Z',
    entryTime: '2026-12-03T14:20:00.000Z',
    outcome: 'LOSS' as const,
    stakeUsed: 10,
    stepMultiplier: 1,
    pnlDelta: -10,
  };

  const day2Sig1 = {
    ...generateTradingSignal({
      pair: poPairs[0],
      broker: 'pocket_option',
      timeframe: poTfs[0],
      now: new Date('2026-12-04T09:05:00Z'),
    }),
    id: 'sig-d2-1',
    createdAt: '2026-12-04T09:05:00.000Z',
    entryTime: '2026-12-04T09:05:00.000Z',
    outcome: 'WIN' as const,
    stakeUsed: 20,
    stepMultiplier: 2,
    pnlDelta: 18.4,
  };

  const records = groupSignalsByDate(
    [day1Sig1, day1Sig2, day2Sig1],
    'UTC',
    new Date('2026-12-04T12:00:00Z')
  );
  assert.equal(records.length, 2);
  assert.equal(records[0].dateKey, '2026-12-04');
  assert.equal(records[0].dayBadge, 'Today');
  assert.equal(records[0].totalTrades, 1);
  assert.equal(records[0].wins, 1);
  assert.equal(records[0].losses, 0);
  assert.equal(records[0].netPnl, 18.4);

  assert.equal(records[1].dateKey, '2026-12-03');
  assert.equal(records[1].dayBadge, 'Yesterday');
  assert.equal(records[1].totalTrades, 2);
  assert.equal(records[1].wins, 1);
  assert.equal(records[1].losses, 1);
  assert.equal(records[1].netPnl, -0.8);

  const day1Csv = buildTradeStatementCsv([day1Sig1, day1Sig2, day2Sig1], {
    dateKey: '2026-12-03',
    timeZone: 'UTC',
  });
  assert.ok(day1Csv.includes('Total Trades,2,Wins,1,Losses,1'));
  assert.ok(day1Csv.includes('2026-12-03'));
  assert.equal(day1Csv.includes('2026-12-04'), false);

  const fullHtml = buildTradeStatementHtml([day1Sig1, day1Sig2, day2Sig1], {
    timeZone: 'UTC',
  });
  assert.ok(fullHtml.includes('TAEMRY FLUX — Trading Statement'));
  assert.ok(fullHtml.includes('2026-12-04'));
  assert.ok(fullHtml.includes('2026-12-03'));
});


