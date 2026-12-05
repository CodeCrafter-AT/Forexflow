#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');

// Ensure JWT_SECRET is set before loading server modules
if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'forexflow_verify_api_test_secret_key';
}
process.env.DISABLE_AUTH_RATE_LIMIT = process.env.DISABLE_AUTH_RATE_LIMIT || 'true';

const { dbReady, dbRun } = require('../src/config/db');
const { startServer, stopServer } = require('../src/server');
const marketService = require('../src/services/marketService');
const { automationEngine, stopAutomationEngine } = require('../src/services/automationEngine');
const { openTradeForUser } = require('../src/controllers/tradeController');

const EXPECTED_INSTRUMENTS = [
    'BTC/USD',
    'ETH/USD',
    'EUR/USD',
    'GBP/USD',
    'USD/JPY',
    'XAU/USD',
];

function round2(value) {
    return Number((value + Number.EPSILON).toFixed(2));
}

async function httpJson(baseUrl, path, { method = 'GET', token = null, headers = {}, body = undefined } = {}) {
    const reqHeaders = { ...headers };
    if (token) {
        reqHeaders.Authorization = `Bearer ${token}`;
    }

    let payload;
    if (body !== undefined) {
        reqHeaders['Content-Type'] = 'application/json';
        payload = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: reqHeaders,
        body: payload,
    });

    const text = await res.text();
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        json = { raw: text };
    }

    return { status: res.status, headers: res.headers, data: json };
}

async function runCheck(name, fn) {
    const result = await fn();
    console.log(`[PASS] ${name}`);
    return result;
}

async function cleanupTestUsers(userIds) {
    if (!userIds || userIds.length === 0) return;
    const placeholders = userIds.map(() => '?').join(', ');
    await dbRun(`DELETE FROM idempotency_keys WHERE user_id IN (${placeholders})`, userIds);
    await dbRun(`DELETE FROM automation_logs WHERE user_id IN (${placeholders})`, userIds);
    await dbRun(`DELETE FROM automation_rules WHERE user_id IN (${placeholders})`, userIds);
    await dbRun(`DELETE FROM trades WHERE user_id IN (${placeholders})`, userIds);
    await dbRun(`DELETE FROM users WHERE id IN (${placeholders})`, userIds);
}

async function waitForIdleEngine() {
    const deadline = Date.now() + 5000;
    while (automationEngine.tickInFlight && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 25));
    }
}

async function main() {
    const createdUserIds = [];
    let sqliteDb = null;
    let exitCode = 0;

    try {
        sqliteDb = await dbReady;
        const server = await startServer(0);
        // Stop background interval so tests control automation ticks deterministically
        stopAutomationEngine();

        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : null;
        assert.ok(port, 'Server failed to bind to an ephemeral port');
        const baseUrl = `http://127.0.0.1:${port}`;
        console.log(`[INFO] Ephemeral API server listening on ${baseUrl}`);

        const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        const user1Creds = { username: `verify_user1_${runId}`, password: 'VerifyUser1Pass!' };
        const user2Creds = { username: `verify_user2_${runId}`, password: 'VerifyUser2Pass!' };

        let user1Id = null;
        let user1Token = null;
        let user2Id = null;
        let user2Token = null;
        let user1TradeId = null;
        let user1ExpectedBalance = null;
        let user1TradeMargin = null;

        // a) Health check & Instrument registry
        await runCheck('a) Health check (GET /api/health) and 6-instrument registry (GET /api/market/instruments)', async () => {
            const health = await httpJson(baseUrl, '/api/health');
            assert.equal(health.status, 200);
            assert.equal(health.data?.status, 'ok');
            assert.equal(health.data?.service, 'forexflow-backend');
            assert.equal(typeof health.data?.timestamp, 'string');

            const instRes = await httpJson(baseUrl, '/api/market/instruments');
            assert.equal(instRes.status, 200);
            assert.ok(Array.isArray(instRes.data?.instruments), 'instruments must be an array');
            assert.equal(instRes.data.instruments.length, 6, 'Expected exactly 6 instruments');

            const symbols = instRes.data.instruments.map((item) => item.symbol);
            for (const expected of EXPECTED_INSTRUMENTS) {
                assert.ok(symbols.includes(expected), `Missing expected instrument: ${expected}`);
            }
        });

        // b) Auth, Multi-User Isolation, IDOR Rejection & SQLite Persistence across logout/re-login
        await runCheck('b) Auth, BTC/USD SL/TP trade, multi-user isolation, IDOR 403/404, and logout/re-login SQLite persistence', async () => {
            const signup1 = await httpJson(baseUrl, '/api/auth/signup', {
                method: 'POST',
                body: user1Creds,
            });
            assert.equal(signup1.status, 201, `user1 signup failed: ${JSON.stringify(signup1.data)}`);
            assert.equal(signup1.data?.success, true);
            assert.equal(typeof signup1.data?.token, 'string');
            assert.equal(signup1.data?.user?.balance, 100000);
            assert.deepEqual(signup1.data?.trades, []);

            user1Id = signup1.data.user.id;
            user1Token = signup1.data.token;
            createdUserIds.push(user1Id);

            const quoteRes = await httpJson(baseUrl, '/api/market/quote?symbol=BTC/USD');
            assert.equal(quoteRes.status, 200);
            const btcAsk = quoteRes.data?.ask;
            assert.ok(Number.isFinite(btcAsk) && btcAsk > 0, 'Valid BTC/USD ask required');

            const stopLoss = round2(btcAsk - 500);
            const takeProfit = round2(btcAsk + 1000);

            const tradeRes = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                body: {
                    pair: 'BTC/USD',
                    type: 'BUY',
                    lots: 0.1,
                    stop_loss: stopLoss,
                    take_profit: takeProfit,
                },
            });
            assert.equal(tradeRes.status, 201, `BTC/USD trade failed: ${JSON.stringify(tradeRes.data)}`);
            assert.equal(tradeRes.data?.success, true);
            assert.ok(tradeRes.data?.trade?.id, 'Trade ID missing');
            assert.equal(tradeRes.data.trade.pair, 'BTC/USD');
            assert.equal(tradeRes.data.trade.status, 'OPEN');
            assert.equal(tradeRes.data.trade.stop_loss, stopLoss);
            assert.equal(tradeRes.data.trade.take_profit, takeProfit);

            user1TradeId = tradeRes.data.trade.id;
            user1TradeMargin = tradeRes.data.trade.margin;
            assert.ok(Number.isFinite(user1TradeMargin) && user1TradeMargin > 0);
            user1ExpectedBalance = round2(100000 - user1TradeMargin);
            assert.equal(tradeRes.data.balance, user1ExpectedBalance);

            // Sign up user2 and confirm isolated clean account
            const signup2 = await httpJson(baseUrl, '/api/auth/signup', {
                method: 'POST',
                body: user2Creds,
            });
            assert.equal(signup2.status, 201, `user2 signup failed: ${JSON.stringify(signup2.data)}`);
            assert.equal(signup2.data?.user?.balance, 100000);
            assert.deepEqual(signup2.data?.trades, []);

            user2Id = signup2.data.user.id;
            user2Token = signup2.data.token;
            createdUserIds.push(user2Id);

            const user2Trades = await httpJson(baseUrl, '/api/trades', { token: user2Token });
            assert.equal(user2Trades.status, 200);
            assert.deepEqual(user2Trades.data?.trades, []);

            // IDOR checks: user2 attempts to read/trade/close user1 resources
            const idorPortfolio = await httpJson(baseUrl, `/api/users/portfolio/${user1Creds.username}`, {
                token: user2Token,
            });
            assert.equal(idorPortfolio.status, 403, `Expected 403 for IDOR portfolio, got ${idorPortfolio.status}`);

            const idorTrade = await httpJson(baseUrl, `/api/trades/portfolio/${user1Creds.username}/trade`, {
                method: 'POST',
                token: user2Token,
                body: { pair: 'BTC/USD', type: 'BUY', lots: 0.01 },
            });
            assert.equal(idorTrade.status, 403, `Expected 403 for IDOR trade, got ${idorTrade.status}`);

            const idorClose = await httpJson(baseUrl, `/api/trades/${user1TradeId}/close`, {
                method: 'PUT',
                token: user2Token,
            });
            assert.ok(
                idorClose.status === 404 || idorClose.status === 403,
                `Expected 404 or 403 for IDOR close, got ${idorClose.status}`
            );

            // Simulate logout (discard token) and re-login as user1 to verify SQLite persistence
            user1Token = null;
            const relogin1 = await httpJson(baseUrl, '/api/auth/login', {
                method: 'POST',
                body: user1Creds,
            });
            assert.equal(relogin1.status, 200);
            assert.equal(typeof relogin1.data?.token, 'string');
            assert.equal(relogin1.data?.user?.balance, user1ExpectedBalance);

            user1Token = relogin1.data.token;
            const persistedTrade = (relogin1.data?.trades || []).find((t) => t.id === user1TradeId);
            assert.ok(persistedTrade, 'Persisted trade missing after re-login');
            assert.equal(persistedTrade.status, 'OPEN');
            assert.equal(persistedTrade.margin, user1TradeMargin);
            assert.equal(persistedTrade.stop_loss, stopLoss);
            assert.equal(persistedTrade.take_profit, takeProfit);

            const meRes = await httpJson(baseUrl, '/api/users/me', { token: user1Token });
            assert.equal(meRes.status, 200);
            assert.equal(meRes.data?.balance, user1ExpectedBalance);
        });

        // c) Validation, Idempotency & Concurrency
        await runCheck('c) Validation (NaN/Infinity/unsupported pair -> 400), X-Idempotency-Key deduplication, and concurrent close protection', async () => {
            // HTTP 400 validation checks
            const badPair = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                body: { pair: 'DOGE/USD', type: 'BUY', lots: 0.1 },
            });
            assert.equal(badPair.status, 400);

            const badNaNString = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                body: { pair: 'BTC/USD', type: 'BUY', lots: 'NaN' },
            });
            assert.equal(badNaNString.status, 400);

            const badNullLots = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                body: '{"pair":"BTC/USD","type":"BUY","lots":null}',
            });
            assert.equal(badNullLots.status, 400);

            const badInfinitySl = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                body: { pair: 'BTC/USD', type: 'BUY', lots: 0.1, stop_loss: 'Infinity' },
            });
            assert.equal(badInfinitySl.status, 400);

            // Direct NaN / Infinity guard check in transactional helper
            await assert.rejects(
                () => openTradeForUser({ userId: user1Id, pair: 'BTC/USD', type: 'BUY', lots: Number.NaN }),
                (err) => err && err.statusCode === 400
            );
            await assert.rejects(
                () => openTradeForUser({ userId: user1Id, pair: 'BTC/USD', type: 'BUY', lots: Number.POSITIVE_INFINITY }),
                (err) => err && err.statusCode === 400
            );

            // Idempotency key deduplication
            const meBefore = await httpJson(baseUrl, '/api/users/me', { token: user1Token });
            assert.equal(meBefore.status, 200);
            const balanceBeforeIdemp = meBefore.data.balance;

            const idempKey = `verify-idemp-${runId}`;
            const idempPayload = { pair: 'ETH/USD', type: 'BUY', lots: 0.5 };

            const firstTrade = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                headers: { 'X-Idempotency-Key': idempKey },
                body: idempPayload,
            });
            assert.equal(firstTrade.status, 201);
            const tradeId = firstTrade.data?.trade?.id;
            const tradeMargin = firstTrade.data?.trade?.margin;
            assert.ok(tradeId && Number.isFinite(tradeMargin) && tradeMargin > 0);

            const replayTrade = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user1Token,
                headers: { 'X-Idempotency-Key': idempKey },
                body: idempPayload,
            });
            assert.equal(replayTrade.status, 201);
            assert.equal(replayTrade.data?.trade?.id, tradeId, 'Idempotent replay must return same trade ID');

            const meAfterIdemp = await httpJson(baseUrl, '/api/users/me', { token: user1Token });
            assert.equal(meAfterIdemp.status, 200);
            assert.equal(
                meAfterIdemp.data.balance,
                round2(balanceBeforeIdemp - tradeMargin),
                'Margin must be deducted exactly once for duplicate X-Idempotency-Key'
            );

            // Concurrent double-close race protection
            const balanceBeforeClose = meAfterIdemp.data.balance;
            const realizedBeforeClose = meAfterIdemp.data.realized_pnl;

            const [closeA, closeB] = await Promise.all([
                httpJson(baseUrl, `/api/trades/${tradeId}/close`, { method: 'PUT', token: user1Token }),
                httpJson(baseUrl, `/api/trades/${tradeId}/close`, { method: 'PUT', token: user1Token }),
            ]);

            const statuses = [closeA.status, closeB.status].sort((a, b) => a - b);
            assert.equal(statuses[0], 200, `Expected one 200 close response, got ${closeA.status} and ${closeB.status}`);
            assert.ok(
                statuses[1] === 409 || statuses[1] === 400,
                `Expected second concurrent close to return 409/400, got ${statuses[1]}`
            );

            const winner = closeA.status === 200 ? closeA.data : closeB.data;
            const meAfterClose = await httpJson(baseUrl, '/api/users/me', { token: user1Token });
            assert.equal(meAfterClose.status, 200);
            assert.equal(
                meAfterClose.data.balance,
                round2(balanceBeforeClose + tradeMargin + winner.pnl),
                'Balance must not be double-credited on concurrent close'
            );
            assert.equal(
                meAfterClose.data.realized_pnl,
                round2(realizedBeforeClose + winner.pnl),
                'realized_pnl must not be double-credited on concurrent close'
            );
        });

        // d) Candle date parsing & Market analysis
        await runCheck('d) Candle time parsing (1h & 1day) and technical analysis indicators (GET /api/market/analysis)', async () => {
            for (const interval of ['1h', '1day']) {
                const candlesRes = await httpJson(baseUrl, `/api/market/candles?symbol=BTC/USD&interval=${interval}`);
                assert.equal(candlesRes.status, 200);
                const candles = candlesRes.data?.candles;
                assert.ok(Array.isArray(candles) && candles.length > 0, `Expected non-empty ${interval} candles`);

                let prevTime = -1;
                for (const candle of candles) {
                    assert.ok(
                        Number.isInteger(candle.time) && Number.isFinite(candle.time) && candle.time > 0,
                        `Invalid candle.time (${candle.time}) for interval=${interval}`
                    );
                    assert.ok(candle.time > prevTime, `Candles must be strictly increasing for ${interval}`);
                    assert.ok(
                        Number.isFinite(candle.open)
                        && Number.isFinite(candle.high)
                        && Number.isFinite(candle.low)
                        && Number.isFinite(candle.close),
                        'Candle OHLC must be finite numbers'
                    );
                    prevTime = candle.time;
                }
            }

            const analysisRes = await httpJson(baseUrl, '/api/market/analysis?symbol=BTC/USD&interval=1h');
            assert.equal(analysisRes.status, 200);
            const analysis = analysisRes.data;
            assert.ok(Number.isFinite(analysis?.ema20), 'ema20 must be finite');
            assert.ok(Number.isFinite(analysis?.ema50), 'ema50 must be finite');
            assert.ok(Number.isFinite(analysis?.ema200), 'ema200 must be finite');
            assert.ok(Number.isFinite(analysis?.rsi14), 'rsi14 must be finite');
            assert.ok(Number.isFinite(analysis?.atr14), 'atr14 must be finite');
            assert.ok(Array.isArray(analysis?.supports) && analysis.supports.length > 0, 'supports must be non-empty');
            assert.ok(Array.isArray(analysis?.resistances) && analysis.resistances.length > 0, 'resistances must be non-empty');
        });

        // e) Automation Engine: rules CRUD/toggle + SL trigger via engine.runTick()
        await runCheck('e) Automation Engine (rules CRUD/toggle, SL breach close, automation_logs, realized_pnl update)', async () => {
            const createRule = await httpJson(baseUrl, '/api/automation/rules', {
                method: 'POST',
                token: user2Token,
                body: {
                    pair: 'BTC/USD',
                    timeframe: '1h',
                    strategy_type: 'EMA_CROSS_RSI',
                    risk_percent: 1.0,
                },
            });
            assert.equal(createRule.status, 201);
            const ruleId = createRule.data?.rule?.id;
            assert.ok(ruleId, 'Created automation rule ID missing');
            assert.equal(createRule.data.rule.enabled, 1);

            const toggleRule = await httpJson(baseUrl, `/api/automation/rules/${ruleId}/toggle`, {
                method: 'PATCH',
                token: user2Token,
            });
            assert.equal(toggleRule.status, 200);
            assert.equal(toggleRule.data?.rule?.enabled, 0, 'Toggled rule should now be disabled (0)');

            // Open a BTC/USD BUY trade as user2 with valid SL/TP
            const quoteRes = await httpJson(baseUrl, '/api/market/quote?symbol=BTC/USD');
            assert.equal(quoteRes.status, 200);
            const entryAsk = quoteRes.data.ask;
            const slPrice = round2(entryAsk - 250);
            const tpPrice = round2(entryAsk + 1000);

            const openSlTrade = await httpJson(baseUrl, '/api/trades', {
                method: 'POST',
                token: user2Token,
                body: {
                    pair: 'BTC/USD',
                    type: 'BUY',
                    lots: 0.1,
                    stop_loss: slPrice,
                    take_profit: tpPrice,
                },
            });
            assert.equal(openSlTrade.status, 201);
            const slTrade = openSlTrade.data.trade;
            assert.equal(slTrade.status, 'OPEN');

            const meBeforeTick = await httpJson(baseUrl, '/api/users/me', { token: user2Token });
            assert.equal(meBeforeTick.status, 200);
            const realizedBeforeTick = meBeforeTick.data.realized_pnl;

            // Mock a live quote breaching user2's SL and trigger automationEngine.runTick()
            const breachedBid = round2(slPrice - 25);
            const originalGetLiveQuote = marketService.getLiveQuote;

            try {
                await waitForIdleEngine();
                marketService.getLiveQuote = async (pair) => {
                    if (pair === 'BTC/USD') {
                        return {
                            symbol: 'BTC/USD',
                            bid: breachedBid,
                            ask: round2(breachedBid + 15),
                            mid: round2(breachedBid + 7.5),
                            spread: 15,
                            decimals: 2,
                            contractSize: 1,
                            timestamp: Date.now(),
                            source: 'simulated',
                        };
                    }
                    return originalGetLiveQuote(pair);
                };

                await automationEngine.runTick();
            } finally {
                marketService.getLiveQuote = originalGetLiveQuote;
            }

            const closedTradesRes = await httpJson(baseUrl, '/api/trades?status=CLOSED', { token: user2Token });
            assert.equal(closedTradesRes.status, 200);
            const closedSlTrade = (closedTradesRes.data?.trades || []).find((t) => t.id === slTrade.id);
            assert.ok(closedSlTrade, 'AutomationEngine failed to close SL-breached trade');
            assert.equal(closedSlTrade.status, 'CLOSED');
            assert.equal(closedSlTrade.exit_price, breachedBid);
            assert.ok(closedSlTrade.pnl < 0, `Expected negative PnL on SL close, got ${closedSlTrade.pnl}`);

            const expectedPnl = round2((breachedBid - slTrade.entry) * slTrade.lots * 1);
            assert.equal(closedSlTrade.pnl, expectedPnl);

            const meAfterTick = await httpJson(baseUrl, '/api/users/me', { token: user2Token });
            assert.equal(meAfterTick.status, 200);
            assert.equal(meAfterTick.data.realized_pnl, round2(realizedBeforeTick + expectedPnl));

            const logsRes = await httpJson(baseUrl, '/api/automation/logs?limit=20', { token: user2Token });
            assert.equal(logsRes.status, 200);
            const slLog = (logsRes.data?.logs || []).find(
                (entry) => entry.trade_id === slTrade.id && entry.signal === 'STOP_LOSS'
            );
            assert.ok(slLog, 'Expected STOP_LOSS entry in automation_logs');
        });

        // f) SSE /api/market/stream?token=...
        await runCheck('f) SSE /api/market/stream?token=... connects (200, text/event-stream), receives connected event, and closes cleanly', async () => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);

            try {
                const res = await fetch(
                    `${baseUrl}/api/market/stream?token=${encodeURIComponent(user1Token)}&symbols=BTC/USD`,
                    { signal: controller.signal }
                );
                assert.equal(res.status, 200);
                const contentType = res.headers.get('content-type') || '';
                assert.ok(contentType.includes('text/event-stream'), `Unexpected content-type: ${contentType}`);
                assert.ok(res.body, 'SSE response body missing');

                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';
                let connectedPayload = null;

                while (!connectedPayload) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });

                    const frames = buffer.split('\n\n');
                    buffer = frames.pop() || '';

                    for (const frame of frames) {
                        const lines = frame.split('\n');
                        const eventLine = lines.find((l) => l.startsWith('event: '));
                        const dataLine = lines.find((l) => l.startsWith('data: '));
                        if (eventLine === 'event: connected' && dataLine) {
                            connectedPayload = JSON.parse(dataLine.slice(6));
                            break;
                        }
                    }
                }

                assert.ok(connectedPayload, 'Did not receive SSE connected event');
                assert.equal(connectedPayload.userId, user1Id);
                assert.equal(connectedPayload.username, user1Creds.username);
                assert.deepEqual(connectedPayload.subscribedSymbols, ['BTC/USD']);

                await reader.cancel();
            } finally {
                clearTimeout(timeout);
                controller.abort();
            }
        });

        console.log('\nAll ForexFlow API smoke-test checks passed (6/6).');
    } catch (err) {
        exitCode = 1;
        console.error('\n[FAIL] API verification failed:', err && err.stack ? err.stack : err);
    } finally {
        try {
            await cleanupTestUsers(createdUserIds);
        } catch (cleanupErr) {
            console.error('[WARN] Failed to clean up test users:', cleanupErr.message);
            exitCode = 1;
        }

        try {
            await stopServer();
        } catch (stopErr) {
            console.error('[WARN] Failed to stop server cleanly:', stopErr.message);
        }

        if (sqliteDb && typeof sqliteDb.close === 'function') {
            await new Promise((resolve) => sqliteDb.close(() => resolve()));
        }
    }

    process.exit(exitCode);
}

main();
