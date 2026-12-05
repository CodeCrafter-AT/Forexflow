const { dbAll, runInTransaction } = require('../config/db');
const { isSupportedInstrument } = require('../config/instruments');
const UserModel = require('../models/userModel');

function toSafeUser(user) {
    if (!user) return null;
    const base = user.active_base || 'EUR';
    const target = user.active_target || 'USD';
    return {
        id: user.id,
        username: user.username,
        balance: user.balance,
        realized_pnl: user.realized_pnl ?? 0.0,
        leverage: user.leverage ?? 500,
        active_base: base,
        active_target: target,
        activeSymbol: { base, target },
        created_at: user.created_at,
    };
}

/**
 * Enforce that legacy :username params cannot access another user's data.
 * Always returns false (after sending 403) if the param mismatches req.user.username.
 */
function verifyUsernameScope(req, res) {
    if (req.params.username !== undefined) {
        const paramUsername = String(req.params.username).trim().toLowerCase();
        const authUsername = String(req.user.username || '').trim().toLowerCase();
        if (paramUsername !== authUsername) {
            res.status(403).json({ error: 'Forbidden: cannot access another user profile' });
            return false;
        }
    }
    return true;
}

/**
 * Get authenticated user's portfolio, balance, active symbol, and trade history.
 */
exports.getPortfolio = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const user = await UserModel.getUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const trades = await dbAll(
            'SELECT * FROM trades WHERE user_id = ? ORDER BY date DESC, rowid DESC',
            [user.id]
        );

        const safeUser = toSafeUser(user);
        return res.status(200).json({
            success: true,
            user: safeUser,
            balance: user.balance,
            realized_pnl: user.realized_pnl ?? 0.0,
            activeSymbol: safeUser.activeSymbol,
            tradeHistory: trades,
            trades,
        });
    } catch (err) {
        return next(err);
    }
};

/**
 * Update the authenticated user's active currency/instrument symbol pair.
 */
exports.updateSymbol = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const { base, target } = req.body || {};
        if (typeof base !== 'string' || typeof target !== 'string') {
            return res.status(400).json({ error: 'Both base and target symbols are required.' });
        }

        const normBase = base.trim().toUpperCase();
        const normTarget = target.trim().toUpperCase();
        const pair = `${normBase}/${normTarget}`;

        const validPair = isSupportedInstrument(pair) || (
            /^[A-Z]{3}$/.test(normBase) &&
            /^[A-Z]{3}$/.test(normTarget) &&
            normBase !== normTarget
        );

        if (!validPair) {
            return res.status(400).json({ error: 'Invalid base or target symbol.' });
        }

        const result = await UserModel.updateActiveSymbolById(req.user.id, normBase, normTarget);
        if (result.changes === 0) {
            return res.status(404).json({ error: 'User not found.' });
        }

        return res.status(200).json({
            success: true,
            activeSymbol: { base: normBase, target: normTarget },
        });
    } catch (err) {
        return next(err);
    }
};

/**
 * Atomically reset user balance to 100000.0, realized_pnl to 0.0, and close all OPEN trades.
 */
exports.resetAccount = async (req, res, next) => {
    try {
        if (!verifyUsernameScope(req, res)) return;

        const result = await runInTransaction(async (tx) => {
            const user = await UserModel.getUserById(req.user.id, tx);
            if (!user) {
                return { notFound: true };
            }

            await UserModel.resetAccount(req.user.id, 100000.0, tx);

            const closedAt = new Date().toISOString();
            await tx.run(
                `UPDATE trades
                 SET status = 'CLOSED', pnl = 0.0, closed_at = COALESCE(closed_at, ?)
                 WHERE user_id = ? AND status = 'OPEN'`,
                [closedAt, req.user.id]
            );

            const trades = await tx.all(
                'SELECT * FROM trades WHERE user_id = ? ORDER BY date DESC, rowid DESC',
                [req.user.id]
            );

            return { notFound: false, trades };
        });

        if (result.notFound) {
            return res.status(404).json({ error: 'User not found.' });
        }

        return res.status(200).json({
            success: true,
            balance: 100000.0,
            newBalance: 100000.0,
            realized_pnl: 0.0,
            trades: result.trades,
        });
    } catch (err) {
        return next(err);
    }
};
