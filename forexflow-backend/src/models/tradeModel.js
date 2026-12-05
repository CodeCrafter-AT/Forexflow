const { dbGet, dbAll, dbRun } = require('../config/db');

const defaultExecutor = { get: dbGet, all: dbAll, run: dbRun };
const exec = (tx) => tx || defaultExecutor;

class TradeModel {
    static async getRecentTradesByUserId(userId, limit = 50, tx) {
        return exec(tx).all(
            'SELECT * FROM trades WHERE user_id = ? ORDER BY rowid DESC LIMIT ?',
            [userId, limit]
        );
    }

    static async getAllByUserId(userId, tx) {
        return exec(tx).all(
            'SELECT * FROM trades WHERE user_id = ? ORDER BY rowid DESC',
            [userId]
        );
    }

    static async getOpenTradesByUserId(userId, tx) {
        return exec(tx).all(
            "SELECT * FROM trades WHERE user_id = ? AND status = 'OPEN' ORDER BY rowid DESC",
            [userId]
        );
    }

    static async getAllOpenTrades(tx) {
        return exec(tx).all(
            "SELECT * FROM trades WHERE status = 'OPEN' ORDER BY rowid ASC"
        );
    }

    static async getTradeById(tradeId, userId, tx) {
        return exec(tx).get(
            'SELECT * FROM trades WHERE id = ? AND user_id = ?',
            [tradeId, userId]
        );
    }

    static async insertTrade(
        {
            id,
            userId,
            pair,
            type,
            entry,
            lots,
            margin,
            stopLoss = null,
            takeProfit = null,
            status = 'OPEN',
            date = null,
        },
        tx
    ) {
        if (date) {
            return exec(tx).run(
                `INSERT INTO trades (id, user_id, pair, type, entry, lots, margin, stop_loss, take_profit, status, date)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, userId, pair, type, entry, lots, margin, stopLoss, takeProfit, status, date]
            );
        }

        return exec(tx).run(
            `INSERT INTO trades (id, user_id, pair, type, entry, lots, margin, stop_loss, take_profit, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, userId, pair, type, entry, lots, margin, stopLoss, takeProfit, status]
        );
    }

    static async closeTrade({ tradeId, userId, exitPrice, pnl, closedAt = null }, tx) {
        const closedTimestamp = closedAt || new Date().toISOString();
        return exec(tx).run(
            `UPDATE trades
             SET status = 'CLOSED', exit_price = ?, pnl = ?, closed_at = ?
             WHERE id = ? AND user_id = ? AND status = 'OPEN'`,
            [exitPrice, pnl, closedTimestamp, tradeId, userId]
        );
    }

    static async deleteTradesByUserId(userId, tx) {
        return exec(tx).run(
            'DELETE FROM trades WHERE user_id = ?',
            [userId]
        );
    }

    static async getIdempotencyKey(key, userId, endpoint, tx) {
        const row = await exec(tx).get(
            `SELECT key, user_id, endpoint, status_code, response_json, created_at
             FROM idempotency_keys
             WHERE key = ? AND user_id = ? AND endpoint = ?`,
            [key, userId, endpoint]
        );
        if (!row) return null;
        return {
            ...row,
            response: JSON.parse(row.response_json),
        };
    }

    static async getIdempotencyRecord(key, tx) {
        const row = await exec(tx).get(
            `SELECT key, user_id, endpoint, status_code, response_json, created_at
             FROM idempotency_keys
             WHERE key = ?`,
            [key]
        );
        if (!row) return null;
        return {
            ...row,
            response: JSON.parse(row.response_json),
        };
    }

    static async saveIdempotencyKey({ key, userId, endpoint, statusCode, response }, tx) {
        const responseJson = typeof response === 'string' ? response : JSON.stringify(response);
        return exec(tx).run(
            `INSERT OR IGNORE INTO idempotency_keys (key, user_id, endpoint, status_code, response_json)
             VALUES (?, ?, ?, ?, ?)`,
            [key, userId, endpoint, statusCode, responseJson]
        );
    }
}

module.exports = TradeModel;
