const { dbGet, dbRun } = require('../config/db');

const defaultExecutor = { get: dbGet, run: dbRun };
const exec = (tx) => tx || defaultExecutor;

class UserModel {
    static async getUserByUsername(username, tx) {
        return exec(tx).get(
            'SELECT * FROM users WHERE username = ?',
            [username]
        );
    }

    static async getUserById(id, tx) {
        return exec(tx).get(
            `SELECT id, username, balance, realized_pnl, leverage, active_base, active_target, created_at
             FROM users
             WHERE id = ?`,
            [id]
        );
    }

    static async createUser({ username, password, balance = 100000.0, leverage = 500 }, tx) {
        const result = await exec(tx).run(
            `INSERT INTO users (username, password, balance, leverage)
             VALUES (?, ?, ?, ?)`,
            [username, password, balance, leverage]
        );
        return UserModel.getUserById(result.lastID, tx);
    }

    static async updateActiveSymbol(username, base, target, tx) {
        return exec(tx).run(
            'UPDATE users SET active_base = ?, active_target = ? WHERE username = ?',
            [base, target, username]
        );
    }

    static async updateActiveSymbolById(id, base, target, tx) {
        return exec(tx).run(
            'UPDATE users SET active_base = ?, active_target = ? WHERE id = ?',
            [base, target, id]
        );
    }

    static async updateUserBalance(id, newBalance, tx) {
        return exec(tx).run(
            'UPDATE users SET balance = ? WHERE id = ?',
            [newBalance, id]
        );
    }

    static async updateUserBalanceAndRealizedPnl(id, newBalance, pnlDelta, tx) {
        return exec(tx).run(
            'UPDATE users SET balance = ?, realized_pnl = realized_pnl + ? WHERE id = ?',
            [newBalance, pnlDelta, id]
        );
    }

    static async updateLeverage(id, leverage, tx) {
        return exec(tx).run(
            'UPDATE users SET leverage = ? WHERE id = ?',
            [leverage, id]
        );
    }

    static async resetAccount(id, balance = 100000.0, tx) {
        return exec(tx).run(
            'UPDATE users SET balance = ?, realized_pnl = 0.0 WHERE id = ?',
            [balance, id]
        );
    }
}

module.exports = UserModel;
