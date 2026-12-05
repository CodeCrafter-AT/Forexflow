const crypto = require('crypto');
const { runInTransaction } = require('../config/db');
const { getInstrument, isSupportedInstrument } = require('../config/instruments');
const UserModel = require('../models/userModel');
const TradeModel = require('../models/tradeModel');
const marketService = require('../services/marketService');

function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/**
 * Enforce that legacy :username params cannot access or mutate another user's account.
 * Returns false after sending HTTP 403 if the param mismatches req.user.username.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {boolean}
 */
function verifyUsernameScope(req, res) {
    if (req.params && req.params.username !== undefined) {
        const paramUsername = String(req.params.username).trim().toLowerCase();
        const authUsername = String(req.user?.username || '').trim().toLowerCase();
        if (!authUsername || paramUsername !== authUsername) {
            res.status(403).json({ error: 'Forbidden: cannot access another user trades' });
            return false;
        }
    }
    return true;
}

function extractIdempotencyKey(req) {
    const raw = typeof req.get === 'function'
        ? req.get('X-Idempotency-Key')
        : req.headers?.['x-idempotency-key'];
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed ? trimmed : null;
}

async function resolveIdempotencyHit(idempotencyKey, userId, endpoint, tx) {
    if (!idempotencyKey) return null;
    const scoped = await TradeModel.getIdempotencyKey(idempotencyKey, userId, endpoint, tx);
    if (scoped) {
        return {
            statusCode: scoped.status_code,
            body: scoped.response,
            replayed: true,
        };
    }

    const existing = await TradeModel.getIdempotencyRecord(idempotencyKey, tx);
    if (existing && (existing.user_id !== userId || existing.endpoint !== endpoint)) {
        throw createHttpError(409, 'Idempotency key has already been used for a different request.');
    }

    return null;
}

/**
 * Authoritative transactional helper to open a trade for a user.
 * Shared by HTTP endpoints and the server-side automation engine.
 * @param {{ userId: number, pair: string, type: 'BUY'|'SELL', lots: number, stopLoss?: number|null, takeProfit?: number|null, idempotencyKey?: string|null, endpoint?: string|null }} params
 */
async function openTradeForUser({
    userId,
    pair,
    type,
    lots,
    stopLoss = null,
    takeProfit = null,
    idempotencyKey = null,
    endpoint = null,
}) {
    const normalizedEndpoint = endpoint || 'POST /api/trades';
    const key = typeof idempotencyKey === 'string' && idempotencyKey.trim()
        ? idempotencyKey.trim()
        : null;

    const preHit = await resolveIdempotencyHit(key, userId, normalizedEndpoint);
    if (preHit) {
        return preHit;
    }

    if (typeof pair !== 'string' || !isSupportedInstrument(pair)) {
        throw createHttpError(400, `Unsupported instrument pair: ${pair}`);
    }
    const instrument = getInstrument(pair);

    const normalizedType = typeof type === 'string' ? type.trim().toUpperCase() : '';
    if (normalizedType !== 'BUY' && normalizedType !== 'SELL') {
        throw createHttpError(400, 'Trade type must be BUY or SELL.');
    }

    if (typeof lots !== 'number' || !Number.isFinite(lots) || lots <= 0) {
        throw createHttpError(400, 'Lot size must be a finite positive number.');
    }

    let sl = null;
    if (stopLoss !== undefined && stopLoss !== null && stopLoss !== 0) {
        if (typeof stopLoss !== 'number' || !Number.isFinite(stopLoss) || stopLoss <= 0) {
            throw createHttpError(400, 'Stop loss must be a finite positive number.');
        }
        sl = stopLoss;
    }

    let tp = null;
    if (takeProfit !== undefined && takeProfit !== null && takeProfit !== 0) {
        if (typeof takeProfit !== 'number' || !Number.isFinite(takeProfit) || takeProfit <= 0) {
            throw createHttpError(400, 'Take profit must be a finite positive number.');
        }
        tp = takeProfit;
    }

    // Fetch authoritative live quote outside DB transaction
    const quote = await marketService.getLiveQuote(instrument.symbol);
    const entry = normalizedType === 'BUY' ? quote.ask : quote.bid;

    if (!Number.isFinite(entry) || entry <= 0) {
        throw createHttpError(502, `Unable to obtain valid market quote for ${instrument.symbol}.`);
    }

    if (normalizedType === 'BUY') {
        if (sl !== null && sl >= entry) {
            throw createHttpError(400, `Stop loss (${sl}) for BUY must be below entry price (${entry}).`);
        }
        if (tp !== null && tp <= entry) {
            throw createHttpError(400, `Take profit (${tp}) for BUY must be above entry price (${entry}).`);
        }
    } else {
        if (sl !== null && sl <= entry) {
            throw createHttpError(400, `Stop loss (${sl}) for SELL must be above entry price (${entry}).`);
        }
        if (tp !== null && tp >= entry) {
            throw createHttpError(400, `Take profit (${tp}) for SELL must be below entry price (${entry}).`);
        }
    }

    return runInTransaction(async (tx) => {
        const txHit = await resolveIdempotencyHit(key, userId, normalizedEndpoint, tx);
        if (txHit) {
            return txHit;
        }

        const user = await UserModel.getUserById(userId, tx);
        if (!user) {
            throw createHttpError(404, 'User not found.');
        }

        const leverage = user.leverage || 500;
        const margin = Number(((entry * lots * instrument.contractSize) / leverage).toFixed(2));
        if (!Number.isFinite(margin) || margin <= 0) {
            throw createHttpError(400, 'Calculated margin must be greater than zero.');
        }

        const openTrades = await TradeModel.getOpenTradesByUserId(userId, tx);
        const usedMargin = openTrades.reduce((sum, t) => sum + (t.margin || 0), 0);
        const equity = user.balance + usedMargin;
        const marginLevel = usedMargin > 0 ? (equity / usedMargin) * 100 : Infinity;

        if (marginLevel <= 50) {
            throw createHttpError(
                400,
                `STOP-OUT: Margin level at ${marginLevel.toFixed(1)}%. Close open positions before opening new ones.`
            );
        }

        if (user.balance < margin) {
            throw createHttpError(
                400,
                `Insufficient margin. Required: $${margin.toFixed(2)}, Available: $${user.balance.toFixed(2)}`
            );
        }

        const newBalance = Number((user.balance - margin).toFixed(2));
        await UserModel.updateUserBalance(userId, newBalance, tx);

        const tradeId = crypto.randomUUID();
        const nowIso = new Date().toISOString();

        await TradeModel.insertTrade(
            {
                id: tradeId,
                userId,
                pair: instrument.symbol,
                type: normalizedType,
                entry,
                lots,
                margin,
                stopLoss: sl,
                takeProfit: tp,
                status: 'OPEN',
                date: nowIso,
            },
            tx
        );

        const createdTrade = await TradeModel.getTradeById(tradeId, userId, tx);
        const responseBody = {
            success: true,
            newBalance,
            balance: newBalance,
            trade: createdTrade,
        };

        if (key) {
            await TradeModel.saveIdempotencyKey(
                {
                    key,
                    userId,
                    endpoint: normalizedEndpoint,
                    statusCode: 201,
                    response: responseBody,
                },
                tx
            );
        }

        return {
            statusCode: 201,
            body: responseBody,
            trade: createdTrade,
            newBalance,
            replayed: false,
        };
    });
}

/**
 * Authoritative transactional helper to close an OPEN trade for a user.
 * Shared by HTTP endpoints and the server-side automation engine.
 * @param {{ tradeId: string, userId: number, reason?: string, idempotencyKey?: string|null, endpoint?: string|null }} params
 */
async function closeTradeForUser({
    tradeId,
    userId,
    reason = 'MANUAL',
    idempotencyKey = null,
    endpoint = null,
}) {
    const normalizedEndpoint = endpoint || `PUT /api/trades/${tradeId}/close`;
    const key = typeof idempotencyKey === 'string' && idempotencyKey.trim()
        ? idempotencyKey.trim()
        : null;

    const preHit = await resolveIdempotencyHit(key, userId, normalizedEndpoint);
    if (preHit) {
        return preHit;
    }

    if (!tradeId || typeof tradeId !== 'string') {
        throw createHttpError(400, 'Missing tradeId.');
    }

    const existingTrade = await TradeModel.getTradeById(tradeId, userId);
    if (!existingTrade) {
        throw createHttpError(404, 'Trade not found.');
    }
    if (existingTrade.status !== 'OPEN') {
        throw createHttpError(409, 'Trade is already closed.');
    }

    const instrument = getInstrument(existingTrade.pair);
    if (!instrument) {
        throw createHttpError(400, `Unsupported instrument on trade: ${existingTrade.pair}`);
    }

    // Fetch authoritative live quote outside DB transaction
    const quote = await marketService.getLiveQuote(instrument.symbol);
    const exitPrice = existingTrade.type === 'BUY' ? quote.bid : quote.ask;

    if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
        throw createHttpError(502, `Unable to obtain valid exit quote for ${instrument.symbol}.`);
    }

    const priceDiff = existingTrade.type === 'BUY'
        ? exitPrice - existingTrade.entry
        : existingTrade.entry - exitPrice;

    const rawPnl = Number((priceDiff * existingTrade.lots * instrument.contractSize).toFixed(2));

    const txResult = await runInTransaction(async (tx) => {
        const txHit = await resolveIdempotencyHit(key, userId, normalizedEndpoint, tx);
        if (txHit) {
            return txHit;
        }

        const user = await UserModel.getUserById(userId, tx);
        if (!user) {
            throw createHttpError(404, 'User not found.');
        }

        const txTrade = await TradeModel.getTradeById(tradeId, userId, tx);
        if (!txTrade) {
            throw createHttpError(404, 'Trade not found.');
        }
        if (txTrade.status !== 'OPEN') {
            throw createHttpError(409, 'Trade is already closed.');
        }

        const closedAt = new Date().toISOString();
        const closeUpdate = await TradeModel.closeTrade(
            {
                tradeId,
                userId,
                exitPrice,
                pnl: rawPnl,
                closedAt,
            },
            tx
        );

        if (!closeUpdate || closeUpdate.changes !== 1) {
            throw createHttpError(409, 'Trade is already closed.');
        }

        const newBalance = Number((user.balance + txTrade.margin + rawPnl).toFixed(2));
        await UserModel.updateUserBalanceAndRealizedPnl(userId, newBalance, rawPnl, tx);

        const updatedUser = await UserModel.getUserById(userId, tx);
        const closedTrade = await TradeModel.getTradeById(tradeId, userId, tx);
        const realizedPnl = Number((updatedUser?.realized_pnl ?? 0).toFixed(2));

        const responseBody = {
            success: true,
            newBalance,
            balance: newBalance,
            realizedPnl,
            pnl: rawPnl,
            exitPrice,
            reason,
            result: rawPnl >= 0 ? 'WIN' : 'LOSS',
            status: 'CLOSED',
            trade: closedTrade,
        };

        if (key) {
            await TradeModel.saveIdempotencyKey(
                {
                    key,
                    userId,
                    endpoint: normalizedEndpoint,
                    statusCode: 200,
                    response: responseBody,
                },
                tx
            );
        }

        return {
            statusCode: 200,
            body: responseBody,
            trade: closedTrade,
            newBalance,
            realizedPnl,
            replayed: false,
        };
    });

    if (!txResult.replayed) {
        marketService.emitUserEvent(userId, 'TRADE_CLOSED', {
            trade: txResult.trade,
            newBalance: txResult.newBalance,
            realizedPnl: txResult.realizedPnl,
            reason,
        });
    }

    return txResult;
}

/**
 * POST /api/trades and legacy POST /api/trades/portfolio/:username/trade
 */
exports.executeTrade = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const { pair, type, lots } = req.body;
        const stopLoss = req.body.stop_loss !== undefined ? req.body.stop_loss : req.body.stopLoss;
        const takeProfit = req.body.take_profit !== undefined ? req.body.take_profit : req.body.takeProfit;
        const idempotencyKey = extractIdempotencyKey(req);
        const endpoint = `${req.method} ${req.baseUrl}${req.route?.path || req.path}`;

        const result = await openTradeForUser({
            userId: req.user.id,
            pair,
            type,
            lots,
            stopLoss,
            takeProfit,
            idempotencyKey,
            endpoint,
        });

        return res.status(result.statusCode).json(result.body);
    } catch (err) {
        return next(err);
    }
};

/**
 * PUT /api/trades/:id/close and legacy PUT /api/trades/portfolio/:username/trade/close
 */
exports.closeTrade = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const tradeId = req.params.id || req.body?.tradeId || req.body?.id;
        if (!tradeId || typeof tradeId !== 'string') {
            return res.status(400).json({ error: 'Missing tradeId.' });
        }

        const idempotencyKey = extractIdempotencyKey(req);
        const endpoint = `PUT /api/trades/${tradeId}/close`;

        const result = await closeTradeForUser({
            tradeId,
            userId: req.user.id,
            reason: 'MANUAL',
            idempotencyKey,
            endpoint,
        });

        return res.status(result.statusCode).json(result.body);
    } catch (err) {
        return next(err);
    }
};

/**
 * GET /api/trades
 */
exports.listTrades = async (req, res, next) => {
    try {
        const statusFilter = typeof req.query.status === 'string'
            ? req.query.status.trim().toUpperCase()
            : null;
        const rawLimit = req.query.limit !== undefined ? Number.parseInt(req.query.limit, 10) : null;

        let trades = await TradeModel.getAllByUserId(req.user.id);
        if (statusFilter === 'OPEN' || statusFilter === 'CLOSED') {
            trades = trades.filter((t) => t.status === statusFilter);
        }
        if (Number.isFinite(rawLimit) && rawLimit > 0) {
            trades = trades.slice(0, rawLimit);
        }

        return res.status(200).json({
            success: true,
            trades,
        });
    } catch (err) {
        return next(err);
    }
};

/**
 * GET /api/trades/stats and legacy GET /api/trades/stats/:username
 */
exports.getStats = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const user = await UserModel.getUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const trades = await TradeModel.getAllByUserId(user.id);
        const openTrades = trades.filter((t) => t.status === 'OPEN');
        const closedTrades = trades.filter((t) => t.status === 'CLOSED');

        const openTradesCount = openTrades.length;
        const closedTradesCount = closedTrades.length;
        const totalTrades = trades.length;

        const netPnl = Number((user.realized_pnl ?? 0).toFixed(2));
        const winningTrades = closedTrades.filter((t) => (t.pnl || 0) > 0).length;
        const losingTrades = closedTradesCount - winningTrades;
        const winRate = closedTradesCount > 0
            ? Number(((winningTrades / closedTradesCount) * 100).toFixed(2))
            : 0;

        const grossProfit = closedTrades
            .filter((t) => (t.pnl || 0) > 0)
            .reduce((sum, t) => sum + (t.pnl || 0), 0);
        const grossLoss = closedTrades
            .filter((t) => (t.pnl || 0) < 0)
            .reduce((sum, t) => sum + Math.abs(t.pnl || 0), 0);

        const profitFactor = grossLoss > 0
            ? Number((grossProfit / grossLoss).toFixed(2))
            : (grossProfit > 0 ? null : 0);

        const lockedMargin = openTrades.reduce((sum, t) => sum + (t.margin || 0), 0);
        const closedPnlSum = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
        const currentEquity = user.balance + lockedMargin;
        const initialEquity = Number((currentEquity - closedPnlSum).toFixed(2));

        const chronologicalClosed = [...closedTrades].sort((a, b) => {
            const ta = Date.parse(a.closed_at || a.date || 0) || 0;
            const tb = Date.parse(b.closed_at || b.date || 0) || 0;
            return ta - tb;
        });

        let runningEquity = initialEquity;
        let peakEquity = initialEquity;
        let maxDrawdownPercent = 0;

        const equityCurve = [
            {
                tradeId: null,
                pair: null,
                timestamp: user.created_at || null,
                pnl: 0,
                equity: runningEquity,
            },
        ];

        for (const t of chronologicalClosed) {
            const tradePnl = Number((t.pnl || 0).toFixed(2));
            runningEquity = Number((runningEquity + tradePnl).toFixed(2));
            if (runningEquity > peakEquity) {
                peakEquity = runningEquity;
            }
            const drawdown = peakEquity > 0 ? ((peakEquity - runningEquity) / peakEquity) * 100 : 0;
            if (drawdown > maxDrawdownPercent) {
                maxDrawdownPercent = drawdown;
            }
            equityCurve.push({
                tradeId: t.id,
                pair: t.pair,
                timestamp: t.closed_at || t.date || null,
                pnl: tradePnl,
                equity: runningEquity,
            });
        }

        maxDrawdownPercent = Number(maxDrawdownPercent.toFixed(2));

        const statsPayload = {
            netPnl,
            totalTrades,
            winRate,
            profitFactor,
            maxDrawdownPercent,
            openTradesCount,
            closedTradesCount,
            equityCurve,
            balance: Number(user.balance.toFixed(2)),
            accountHealth: Number(currentEquity.toFixed(2)),
            lockedMargin: Number(lockedMargin.toFixed(2)),
            winningTrades,
            losingTrades,
            grossProfit: Number(grossProfit.toFixed(2)),
            grossLoss: Number(grossLoss.toFixed(2)),
        };

        return res.status(200).json({
            success: true,
            ...statsPayload,
            stats: statsPayload,
        });
    } catch (err) {
        return next(err);
    }
};

exports.openTradeForUser = openTradeForUser;
exports.closeTradeForUser = closeTradeForUser;
