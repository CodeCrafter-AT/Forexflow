const express = require('express');
const { listInstruments } = require('../config/instruments');
const { verifyJwtToken } = require('../middleware/authMiddleware');
const {
    marketEvents,
    normalizePair,
    getLiveQuote,
    getCandles,
    getMarketAnalysis,
} = require('../services/marketService');

const router = express.Router();

const HEARTBEAT_INTERVAL_MS = 20_000;

/**
 * Extract pair symbol from route param or query string.
 * @param {import('express').Request} req
 * @returns {string}
 */
function resolvePairInput(req) {
    return req.params.pair || req.query.symbol || req.query.pair || 'EUR/USD';
}

/**
 * Extract bearer token from Authorization header or ?token= query parameter.
 * @param {import('express').Request} req
 * @returns {string}
 */
function extractSseToken(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    if (typeof req.query.token === 'string') {
        return req.query.token.trim();
    }
    return '';
}

/**
 * Parse optional ?symbols= or ?symbol= query param into a normalized Set of symbols,
 * or null to subscribe to all instruments.
 * @param {import('express').Request} req
 * @returns {Set<string>|null}
 */
function parseSubscribedSymbols(req) {
    const raw = req.query.symbols || req.query.symbol;
    if (typeof raw !== 'string' || !raw.trim()) {
        return null;
    }

    const parts = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    if (parts.length === 0) {
        return null;
    }

    return new Set(parts.map((part) => normalizePair(part)));
}

// GET /api/market/instruments
router.get('/instruments', (req, res) => {
    res.json({ instruments: listInstruments() });
});

// GET /api/market/quote and GET /api/market/quote/:pair
async function handleQuote(req, res, next) {
    try {
        const quote = await getLiveQuote(resolvePairInput(req));
        res.json(quote);
    } catch (err) {
        next(err);
    }
}

router.get('/quote', handleQuote);
router.get('/quote/:pair', handleQuote);

// GET /api/market/candles and GET /api/market/candles/:pair
async function handleCandles(req, res, next) {
    try {
        const pair = resolvePairInput(req);
        const interval = req.query.interval || '1h';
        const outputsize = req.query.outputsize !== undefined ? Number(req.query.outputsize) : 200;
        const data = await getCandles(pair, interval, outputsize);
        res.json(data);
    } catch (err) {
        next(err);
    }
}

router.get('/candles', handleCandles);
router.get('/candles/:pair', handleCandles);

// GET /api/market/analysis and GET /api/market/analysis/:pair
async function handleAnalysis(req, res, next) {
    try {
        const pair = resolvePairInput(req);
        const interval = req.query.interval || '1h';
        const analysis = await getMarketAnalysis(pair, interval);
        res.json(analysis);
    } catch (err) {
        next(err);
    }
}

router.get('/analysis', handleAnalysis);
router.get('/analysis/:pair', handleAnalysis);

// GET /api/market/stream (Server-Sent Events)
router.get('/stream', (req, res, next) => {
    let user;
    try {
        const token = extractSseToken(req);
        user = verifyJwtToken(token);
    } catch (err) {
        if (err.statusCode === 500) {
            return next(err);
        }
        return res.status(401).json({ error: 'Not authorized. Invalid or missing token.' });
    }

    let subscribedSymbols;
    try {
        subscribedSymbols = parseSubscribedSymbols(req);
    } catch (err) {
        return next(err);
    }

    req.user = user;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
    }

    let closed = false;

    const sendEvent = (eventName, payload) => {
        if (closed || res.writableEnded) return;
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const onPriceTick = (event) => {
        if (!event || !event.symbol) return;
        if (subscribedSymbols && !subscribedSymbols.has(event.symbol)) return;
        sendEvent('PRICE_TICK', event);
    };

    const onUserScopedEvent = (eventName) => (event) => {
        if (!event || event.userId == null) return;
        if (String(event.userId) !== String(user.id)) return;
        sendEvent(eventName, event);
    };

    const onTradeClosed = onUserScopedEvent('TRADE_CLOSED');
    const onAutomationTriggered = onUserScopedEvent('AUTOMATION_TRIGGERED');

    marketEvents.on('PRICE_TICK', onPriceTick);
    marketEvents.on('TRADE_CLOSED', onTradeClosed);
    marketEvents.on('AUTOMATION_TRIGGERED', onAutomationTriggered);

    sendEvent('connected', {
        userId: user.id,
        username: user.username,
        subscribedSymbols: subscribedSymbols ? Array.from(subscribedSymbols) : null,
        timestamp: Date.now(),
    });

    const heartbeat = setInterval(() => {
        if (closed || res.writableEnded) return;
        res.write(': ping\n\n');
    }, HEARTBEAT_INTERVAL_MS);

    if (typeof heartbeat.unref === 'function') {
        heartbeat.unref();
    }

    const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        marketEvents.off('PRICE_TICK', onPriceTick);
        marketEvents.off('TRADE_CLOSED', onTradeClosed);
        marketEvents.off('AUTOMATION_TRIGGERED', onAutomationTriggered);
        if (!res.writableEnded) {
            res.end();
        }
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
});

module.exports = router;
