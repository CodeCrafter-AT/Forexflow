const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcryptjs = require('bcryptjs');

const dbPath = path.resolve(__dirname, '../../data/forexflow.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

let db;

function rawGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function rawAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function rawRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

async function initializeDatabase() {
    await rawRun('PRAGMA journal_mode = WAL;');
    await rawRun('PRAGMA busy_timeout = 5000;');
    await rawRun('PRAGMA foreign_keys = ON;');

    await rawRun(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL COLLATE NOCASE,
            password TEXT NOT NULL,
            balance REAL NOT NULL DEFAULT 100000.0,
            realized_pnl REAL NOT NULL DEFAULT 0.0,
            leverage INTEGER NOT NULL DEFAULT 500,
            active_base TEXT NOT NULL DEFAULT 'EUR',
            active_target TEXT NOT NULL DEFAULT 'USD',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await rawRun(`
        CREATE TABLE IF NOT EXISTS trades (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            pair TEXT NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('BUY', 'SELL')),
            entry REAL NOT NULL,
            exit_price REAL,
            lots REAL NOT NULL,
            margin REAL NOT NULL,
            stop_loss REAL,
            take_profit REAL,
            status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'CLOSED')),
            pnl REAL NOT NULL DEFAULT 0.0,
            date DATETIME DEFAULT CURRENT_TIMESTAMP,
            closed_at DATETIME
        )
    `);

    await rawRun(`
        CREATE TABLE IF NOT EXISTS idempotency_keys (
            key TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            endpoint TEXT NOT NULL,
            status_code INTEGER NOT NULL,
            response_json TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await rawRun(`
        CREATE TABLE IF NOT EXISTS automation_rules (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            pair TEXT NOT NULL,
            timeframe TEXT NOT NULL,
            strategy_type TEXT NOT NULL DEFAULT 'EMA_CROSS_RSI',
            risk_percent REAL NOT NULL DEFAULT 1.0,
            enabled INTEGER NOT NULL DEFAULT 1,
            last_triggered_candle TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await rawRun(`
        CREATE TABLE IF NOT EXISTS automation_logs (
            id TEXT PRIMARY KEY,
            rule_id TEXT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            pair TEXT NOT NULL,
            signal TEXT NOT NULL,
            reason TEXT NOT NULL,
            trade_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await rawRun(`CREATE INDEX IF NOT EXISTS idx_trades_user_status ON trades(user_id, status)`);
    await rawRun(`CREATE INDEX IF NOT EXISTS idx_automation_rules_user ON automation_rules(user_id, enabled)`);
    await rawRun(`CREATE INDEX IF NOT EXISTS idx_automation_logs_user ON automation_logs(user_id, created_at)`);

    const seedHash = bcryptjs.hashSync('trader123', 10);
    await rawRun(
        `INSERT OR IGNORE INTO users (username, password, balance) VALUES (?, ?, ?)`,
        ['trader1', seedHash, 100000.0]
    );
}

const dbReady = new Promise((resolve, reject) => {
    db = new sqlite3.Database(dbPath, (openErr) => {
        if (openErr) {
            console.error('[DB] Failed to open SQLite database:', openErr.message);
            return reject(openErr);
        }
        initializeDatabase()
            .then(() => {
                console.log(`[DB] Connected to SQLite WAL database at ${dbPath}`);
                resolve(db);
            })
            .catch((initErr) => {
                console.error('[DB] Schema initialization failed:', initErr.message);
                reject(initErr);
            });
    });
});

async function dbGet(sql, params = []) {
    await dbReady;
    return rawGet(sql, params);
}

async function dbAll(sql, params = []) {
    await dbReady;
    return rawAll(sql, params);
}

async function dbRun(sql, params = []) {
    await dbReady;
    return rawRun(sql, params);
}

let txQueue = Promise.resolve();

/**
 * Execute an async callback inside an exclusive SQLite IMMEDIATE transaction.
 * Serialized through an in-process mutex queue to prevent transaction interleaving.
 * @param {(tx: { get: Function, all: Function, run: Function }) => Promise<any>} fn
 * @returns {Promise<any>}
 */
function runInTransaction(fn) {
    const execute = async () => {
        await dbReady;
        await rawRun('BEGIN IMMEDIATE');
        const tx = {
            get: (sql, params = []) => rawGet(sql, params),
            all: (sql, params = []) => rawAll(sql, params),
            run: (sql, params = []) => rawRun(sql, params),
        };
        try {
            const result = await fn(tx);
            await rawRun('COMMIT');
            return result;
        } catch (err) {
            try {
                await rawRun('ROLLBACK');
            } catch (rollbackErr) {
                console.error('[DB] Rollback failed:', rollbackErr.message);
            }
            throw err;
        }
    };

    const resultPromise = txQueue.then(execute, execute);
    txQueue = resultPromise.catch(() => {});
    return resultPromise;
}

module.exports = {
    db,
    dbReady,
    dbGet,
    dbAll,
    dbRun,
    runInTransaction,
};
