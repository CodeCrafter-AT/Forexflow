const { getInstrument, isSupportedInstrument } = require('../config/instruments');

/**
 * Validate incoming trade execution payloads.
 * Rejects unsupported pairs, non-BUY/SELL types, invalid lot sizes,
 * and non-finite or non-positive optional SL/TP values with HTTP 400.
 */
const validateTrade = (req, res, next) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { pair, type, lots } = body;

    if (typeof pair !== 'string' || !isSupportedInstrument(pair)) {
        return res.status(400).json({
            error: `Invalid or unsupported instrument pair: ${pair ?? 'missing'}.`,
        });
    }

    const instrument = getInstrument(pair);

    if (typeof type !== 'string') {
        return res.status(400).json({ error: 'Trade type must be BUY or SELL.' });
    }
    const normalizedType = type.trim().toUpperCase();
    if (normalizedType !== 'BUY' && normalizedType !== 'SELL') {
        return res.status(400).json({ error: 'Trade type must be BUY or SELL.' });
    }

    if (typeof lots !== 'number' || !Number.isFinite(lots) || lots <= 0) {
        return res.status(400).json({ error: 'Lot size must be a finite positive number.' });
    }

    const rawStopLoss = body.stop_loss !== undefined ? body.stop_loss : body.stopLoss;
    let normalizedStopLoss = null;
    if (rawStopLoss !== undefined && rawStopLoss !== null && rawStopLoss !== 0) {
        if (typeof rawStopLoss !== 'number' || !Number.isFinite(rawStopLoss) || rawStopLoss <= 0) {
            return res.status(400).json({
                error: 'Stop loss must be a finite positive number when provided.',
            });
        }
        normalizedStopLoss = rawStopLoss;
    }

    const rawTakeProfit = body.take_profit !== undefined ? body.take_profit : body.takeProfit;
    let normalizedTakeProfit = null;
    if (rawTakeProfit !== undefined && rawTakeProfit !== null && rawTakeProfit !== 0) {
        if (typeof rawTakeProfit !== 'number' || !Number.isFinite(rawTakeProfit) || rawTakeProfit <= 0) {
            return res.status(400).json({
                error: 'Take profit must be a finite positive number when provided.',
            });
        }
        normalizedTakeProfit = rawTakeProfit;
    }

    req.body = {
        ...body,
        pair: instrument.symbol,
        type: normalizedType,
        lots,
        stop_loss: normalizedStopLoss,
        take_profit: normalizedTakeProfit,
    };

    return next();
};

module.exports = validateTrade;
