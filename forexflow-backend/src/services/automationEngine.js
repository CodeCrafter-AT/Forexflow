const crypto = require('crypto');
const { dbGet, dbAll, dbRun } = require('../config/db');
const { getInstrument } = require('../config/instruments');
const UserModel = require('../models/userModel');
const TradeModel = require('../models/tradeModel');
const marketService = require('./marketService');
const { openTradeForUser, closeTradeForUser } = require('../controllers/tradeController');

const DEFAULT_INTERVAL_MS = 10_000;

async function insertAutomationLog({ ruleId = null, userId, pair, signal, reason, tradeId = null }) {
    const id = crypto.randomUUID();
    await dbRun(
        `INSERT INTO automation_logs (id, rule_id, user_id, pair, signal, reason, trade_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, ruleId, userId, pair, signal, reason, tradeId]
    );
    return id;
}

class AutomationEngine {
    constructor(intervalMs = Number(process.env.AUTOMATION_INTERVAL_MS) || DEFAULT_INTERVAL_MS) {
        this.intervalMs = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : DEFAULT_INTERVAL_MS;
        this.timer = null;
        this.tickInFlight = false;
    }

    start(customIntervalMs) {
        if (this.timer) {
            return;
        }
        if (Number.isFinite(customIntervalMs) && customIntervalMs > 0) {
            this.intervalMs = customIntervalMs;
        }
        this.timer = setInterval(() => {
            this.runTick().catch((err) => {
                console.error('[AutomationEngine] Tick error:', err.message);
            });
        }, this.intervalMs);

        if (typeof this.timer.unref === 'function') {
            this.timer.unref();
        }
        console.log(`[AutomationEngine] Started (interval=${this.intervalMs}ms)`);
    }

    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            console.log('[AutomationEngine] Stopped');
        }
    }

    async runTick() {
        if (this.tickInFlight) {
            return;
        }
        this.tickInFlight = true;

        try {
            const [openTrades, enabledRules] = await Promise.all([
                TradeModel.getAllOpenTrades(),
                dbAll('SELECT * FROM automation_rules WHERE enabled = 1'),
            ]);

            if (openTrades.length === 0 && enabledRules.length === 0) {
                return;
            }

            if (openTrades.length > 0) {
                await this.evaluateOpenTrades(openTrades);
            }

            if (enabledRules.length > 0) {
                await this.evaluateAutomationRules(enabledRules);
            }
        } finally {
            this.tickInFlight = false;
        }
    }

    async evaluateOpenTrades(openTrades) {
        const distinctPairs = [...new Set(openTrades.map((t) => t.pair))];
        const quotesByPair = new Map();

        await Promise.all(
            distinctPairs.map(async (pair) => {
                try {
                    const quote = await marketService.getLiveQuote(pair);
                    if (quote) {
                        marketService.emitMarketTick(quote);
                        quotesByPair.set(pair, quote);
                    }
                } catch (err) {
                    console.error(`[AutomationEngine] Failed quote fetch for ${pair}:`, err.message);
                }
            })
        );

        const tradesByUser = new Map();
        for (const trade of openTrades) {
            if (!tradesByUser.has(trade.user_id)) {
                tradesByUser.set(trade.user_id, []);
            }
            tradesByUser.get(trade.user_id).push(trade);
        }

        for (const [userId, userTrades] of tradesByUser.entries()) {
            const user = await UserModel.getUserById(userId);
            if (!user) continue;

            let usedMargin = 0;
            let totalFloatingPnl = 0;

            for (const trade of userTrades) {
                usedMargin += trade.margin || 0;
                const quote = quotesByPair.get(trade.pair);
                const instrument = getInstrument(trade.pair);
                if (!quote || !instrument) continue;

                const markPrice = trade.type === 'BUY' ? quote.bid : quote.ask;
                const priceDiff = trade.type === 'BUY'
                    ? markPrice - trade.entry
                    : trade.entry - markPrice;
                totalFloatingPnl += priceDiff * trade.lots * instrument.contractSize;
            }

            const equity = user.balance + usedMargin + totalFloatingPnl;
            const marginLevel = usedMargin > 0 ? (equity / usedMargin) * 100 : Infinity;

            if (usedMargin > 0 && marginLevel <= 50) {
                for (const trade of userTrades) {
                    try {
                        await closeTradeForUser({
                            tradeId: trade.id,
                            userId,
                            reason: 'MARGIN_CALL',
                        });
                        await insertAutomationLog({
                            ruleId: null,
                            userId,
                            pair: trade.pair,
                            signal: 'MARGIN_CALL',
                            reason: `Stop-out liquidation at margin level ${marginLevel.toFixed(1)}% (<= 50%)`,
                            tradeId: trade.id,
                        });
                    } catch (err) {
                        if (err.statusCode !== 409) {
                            console.error(`[AutomationEngine] Margin call close error (${trade.id}):`, err.message);
                        }
                    }
                }
                continue;
            }

            for (const trade of userTrades) {
                const quote = quotesByPair.get(trade.pair);
                if (!quote) continue;

                const sl = trade.stop_loss;
                const tp = trade.take_profit;
                let triggerReason = null;
                let triggerPrice = null;

                if (trade.type === 'BUY') {
                    if (sl != null && sl > 0 && quote.bid <= sl) {
                        triggerReason = 'STOP_LOSS';
                        triggerPrice = quote.bid;
                    } else if (tp != null && tp > 0 && quote.bid >= tp) {
                        triggerReason = 'TAKE_PROFIT';
                        triggerPrice = quote.bid;
                    }
                } else {
                    if (sl != null && sl > 0 && quote.ask >= sl) {
                        triggerReason = 'STOP_LOSS';
                        triggerPrice = quote.ask;
                    } else if (tp != null && tp > 0 && quote.ask <= tp) {
                        triggerReason = 'TAKE_PROFIT';
                        triggerPrice = quote.ask;
                    }
                }

                if (triggerReason) {
                    try {
                        await closeTradeForUser({
                            tradeId: trade.id,
                            userId,
                            reason: triggerReason,
                        });
                        await insertAutomationLog({
                            ruleId: null,
                            userId,
                            pair: trade.pair,
                            signal: triggerReason,
                            reason: `${triggerReason} triggered at ${triggerPrice}`,
                            tradeId: trade.id,
                        });
                    } catch (err) {
                        if (err.statusCode !== 409) {
                            console.error(`[AutomationEngine] SL/TP close error (${trade.id}):`, err.message);
                        }
                    }
                }
            }
        }
    }

    async evaluateAutomationRules(enabledRules) {
        for (const rule of enabledRules) {
            if (rule.strategy_type && rule.strategy_type !== 'EMA_CROSS_RSI') {
                continue;
            }

            try {
                const analysis = await marketService.getMarketAnalysis(rule.pair, rule.timeframe);
                const ema20Series = analysis?.emaSeries?.ema20 || [];
                const ema50Series = analysis?.emaSeries?.ema50 || [];

                if (ema20Series.length < 2 || ema50Series.length < 2) {
                    continue;
                }

                const prev20 = ema20Series[ema20Series.length - 2];
                const curr20 = ema20Series[ema20Series.length - 1];
                const prev50 = ema50Series[ema50Series.length - 2];
                const curr50 = ema50Series[ema50Series.length - 1];

                const candleTimestamp = String(curr20.time);
                if (rule.last_triggered_candle && rule.last_triggered_candle === candleTimestamp) {
                    continue;
                }

                const rsi14 = analysis.rsi14;
                const atr14 = analysis.atr14;
                let signal = null;

                if (
                    prev20.value <= prev50.value
                    && curr20.value > curr50.value
                    && rsi14 != null
                    && rsi14 > 50
                    && rsi14 < 70
                ) {
                    signal = 'BUY';
                } else if (
                    prev20.value >= prev50.value
                    && curr20.value < curr50.value
                    && rsi14 != null
                    && rsi14 < 50
                    && rsi14 > 30
                ) {
                    signal = 'SELL';
                }

                if (!signal) {
                    continue;
                }

                const user = await UserModel.getUserById(rule.user_id);
                if (!user || user.balance <= 0) {
                    continue;
                }

                // 3% daily drawdown circuit breaker
                const dailyStats = await dbGet(
                    `SELECT
                        COALESCE(SUM(CASE WHEN pnl < 0 THEN ABS(pnl) ELSE 0 END), 0) AS daily_losses,
                        COALESCE(SUM(pnl), 0) AS daily_net_pnl
                     FROM trades
                     WHERE user_id = ?
                       AND status = 'CLOSED'
                       AND date(COALESCE(closed_at, date)) = date('now')`,
                    [rule.user_id]
                );

                const dailyLosses = dailyStats?.daily_losses || 0;
                const dailyNetPnl = dailyStats?.daily_net_pnl || 0;
                const drawdownThreshold = user.balance * 0.03;

                if (dailyNetPnl <= -drawdownThreshold || dailyLosses >= drawdownThreshold) {
                    await dbRun(
                        'UPDATE automation_rules SET last_triggered_candle = ? WHERE id = ?',
                        [candleTimestamp, rule.id]
                    );
                    await insertAutomationLog({
                        ruleId: rule.id,
                        userId: rule.user_id,
                        pair: rule.pair,
                        signal: 'CIRCUIT_BREAKER',
                        reason: `3% daily drawdown circuit breaker active (daily net PnL: $${dailyNetPnl.toFixed(2)}, losses: $${dailyLosses.toFixed(2)})`,
                        tradeId: null,
                    });
                    continue;
                }

                const instrument = getInstrument(rule.pair);
                if (!instrument || !Number.isFinite(atr14) || atr14 <= 0 || !analysis.quote) {
                    continue;
                }

                const entry = signal === 'BUY' ? analysis.quote.ask : analysis.quote.bid;
                if (!Number.isFinite(entry) || entry <= 0) {
                    continue;
                }

                const slDistance = 1.5 * atr14;
                const tpDistance = 2.5 * atr14;
                const factor = 10 ** instrument.decimals;
                const roundPrice = (v) => Math.round((v + Number.EPSILON) * factor) / factor;

                const stopLoss = roundPrice(signal === 'BUY' ? entry - slDistance : entry + slDistance);
                const takeProfit = roundPrice(signal === 'BUY' ? entry + tpDistance : entry - tpDistance);
                if (stopLoss <= 0 || takeProfit <= 0) {
                    continue;
                }

                const riskPercent = Number.isFinite(rule.risk_percent) && rule.risk_percent > 0
                    ? rule.risk_percent
                    : 1.0;
                const riskAmount = user.balance * (riskPercent / 100);
                const riskPerLot = slDistance * instrument.contractSize;
                if (!Number.isFinite(riskPerLot) || riskPerLot <= 0) {
                    continue;
                }

                const rawLots = riskAmount / riskPerLot;
                const leverage = user.leverage || 500;
                const maxAffordableLots = Math.floor(
                    ((user.balance * 0.9 * leverage) / (entry * instrument.contractSize)) * 100
                ) / 100;

                let lots = Math.max(0.01, Math.floor(rawLots * 100) / 100);
                if (maxAffordableLots >= 0.01) {
                    lots = Math.min(lots, maxAffordableLots);
                }
                lots = Number(lots.toFixed(2));

                const opened = await openTradeForUser({
                    userId: rule.user_id,
                    pair: rule.pair,
                    type: signal,
                    lots,
                    stopLoss,
                    takeProfit,
                    endpoint: `AUTOMATION:${rule.id}`,
                });

                await dbRun(
                    'UPDATE automation_rules SET last_triggered_candle = ? WHERE id = ?',
                    [candleTimestamp, rule.id]
                );

                const reasonMsg = `EMA20/EMA50 ${signal} cross (RSI14=${rsi14}, ATR14=${atr14}, lots=${lots})`;
                await insertAutomationLog({
                    ruleId: rule.id,
                    userId: rule.user_id,
                    pair: rule.pair,
                    signal,
                    reason: reasonMsg,
                    tradeId: opened.trade.id,
                });

                marketService.emitUserEvent(rule.user_id, 'AUTOMATION_TRIGGERED', {
                    ruleId: rule.id,
                    pair: rule.pair,
                    timeframe: rule.timeframe,
                    signal,
                    candle: candleTimestamp,
                    trade: opened.trade,
                    newBalance: opened.newBalance,
                    reason: reasonMsg,
                });
            } catch (err) {
                console.error(`[AutomationEngine] Rule ${rule.id} error:`, err.message);
            }
        }
    }
}

const defaultEngine = new AutomationEngine();

function startAutomationEngine(intervalMs) {
    defaultEngine.start(intervalMs);
    return defaultEngine;
}

function stopAutomationEngine() {
    defaultEngine.stop();
}

module.exports = {
    AutomationEngine,
    automationEngine: defaultEngine,
    startAutomationEngine,
    stopAutomationEngine,
};
