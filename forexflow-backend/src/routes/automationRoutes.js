const crypto = require('crypto');
const express = require('express');
const { dbGet, dbAll, dbRun } = require('../config/db');
const { getInstrument, isSupportedInstrument } = require('../config/instruments');
const { normalizeInterval } = require('../services/marketService');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const SUPPORTED_STRATEGIES = new Set(['EMA_CROSS_RSI']);

// Protect all automation endpoints
router.use(protect);

// GET /api/automation/rules
router.get('/rules', async (req, res, next) => {
    try {
        const rules = await dbAll(
            'SELECT * FROM automation_rules WHERE user_id = ? ORDER BY created_at DESC, rowid DESC',
            [req.user.id]
        );
        return res.status(200).json({ success: true, rules });
    } catch (err) {
        return next(err);
    }
});

// POST /api/automation/rules
router.post('/rules', async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const { pair, timeframe } = body;
        const rawStrategy = body.strategy_type !== undefined ? body.strategy_type : body.strategyType;
        const rawRisk = body.risk_percent !== undefined ? body.risk_percent : body.riskPercent;

        if (typeof pair !== 'string' || !isSupportedInstrument(pair)) {
            return res.status(400).json({ error: `Invalid or unsupported instrument pair: ${pair ?? 'missing'}.` });
        }
        const instrument = getInstrument(pair);

        let normalizedTimeframe = '1h';
        if (timeframe !== undefined) {
            if (typeof timeframe !== 'string' || !timeframe.trim()) {
                return res.status(400).json({ error: 'Timeframe must be a valid non-empty string.' });
            }
            normalizedTimeframe = normalizeInterval(timeframe);
        }

        const strategyType = rawStrategy === undefined
            ? 'EMA_CROSS_RSI'
            : (typeof rawStrategy === 'string' ? rawStrategy.trim().toUpperCase() : '');

        if (!SUPPORTED_STRATEGIES.has(strategyType)) {
            return res.status(400).json({
                error: `Unsupported strategy_type. Supported: ${Array.from(SUPPORTED_STRATEGIES).join(', ')}`,
            });
        }

        const riskPercent = rawRisk === undefined ? 1.0 : rawRisk;
        if (typeof riskPercent !== 'number' || !Number.isFinite(riskPercent) || riskPercent <= 0 || riskPercent > 10) {
            return res.status(400).json({
                error: 'risk_percent must be a finite number greater than 0 and at most 10.',
            });
        }

        const id = crypto.randomUUID();
        const enabled = body.enabled === false || body.enabled === 0 ? 0 : 1;

        await dbRun(
            `INSERT INTO automation_rules (id, user_id, pair, timeframe, strategy_type, risk_percent, enabled)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [id, req.user.id, instrument.symbol, normalizedTimeframe, strategyType, riskPercent, enabled]
        );

        const rule = await dbGet(
            'SELECT * FROM automation_rules WHERE id = ? AND user_id = ?',
            [id, req.user.id]
        );

        return res.status(201).json({ success: true, rule });
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/automation/rules/:id/toggle
router.patch('/rules/:id/toggle', async (req, res, next) => {
    try {
        const rule = await dbGet(
            'SELECT * FROM automation_rules WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );

        if (!rule) {
            return res.status(404).json({ error: 'Automation rule not found.' });
        }

        const nextEnabled = typeof req.body?.enabled === 'boolean'
            ? (req.body.enabled ? 1 : 0)
            : (rule.enabled ? 0 : 1);

        await dbRun(
            'UPDATE automation_rules SET enabled = ? WHERE id = ? AND user_id = ?',
            [nextEnabled, req.params.id, req.user.id]
        );

        const updatedRule = await dbGet(
            'SELECT * FROM automation_rules WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );

        return res.status(200).json({ success: true, rule: updatedRule });
    } catch (err) {
        return next(err);
    }
});

// DELETE /api/automation/rules/:id
router.delete('/rules/:id', async (req, res, next) => {
    try {
        const result = await dbRun(
            'DELETE FROM automation_rules WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );

        if (!result || result.changes === 0) {
            return res.status(404).json({ error: 'Automation rule not found.' });
        }

        return res.status(200).json({ success: true, deletedId: req.params.id });
    } catch (err) {
        return next(err);
    }
});

// GET /api/automation/logs
router.get('/logs', async (req, res, next) => {
    try {
        const parsedLimit = Number.parseInt(req.query.limit, 10);
        const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
            ? Math.min(parsedLimit, 200)
            : 50;

        const logs = await dbAll(
            'SELECT * FROM automation_logs WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
            [req.user.id, limit]
        );

        return res.status(200).json({ success: true, logs });
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
