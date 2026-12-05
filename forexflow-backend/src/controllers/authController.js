const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { dbAll } = require('../config/db');
const UserModel = require('../models/userModel');

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        const err = new Error('JWT_SECRET environment variable is not configured.');
        err.statusCode = 500;
        throw err;
    }
    return secret;
}

function signToken(user) {
    return jwt.sign(
        { id: user.id, username: user.username },
        getJwtSecret(),
        { expiresIn: '24h' }
    );
}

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

async function getUserTrades(userId) {
    return dbAll(
        'SELECT * FROM trades WHERE user_id = ? ORDER BY date DESC, rowid DESC',
        [userId]
    );
}

/**
 * Register a new trading account (/register and /signup).
 */
exports.register = async (req, res, next) => {
    try {
        const { username, password } = req.body || {};

        if (typeof username !== 'string' || username.trim().length < 3) {
            return res.status(400).json({ error: 'Username must be a string with at least 3 characters.' });
        }
        if (typeof password !== 'string' || password.length < 4) {
            return res.status(400).json({ error: 'Password must be a string with at least 4 characters.' });
        }

        const trimmedUsername = username.trim();
        const existingUser = await UserModel.getUserByUsername(trimmedUsername);
        if (existingUser) {
            return res.status(409).json({ error: 'Username already exists.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const createdUser = await UserModel.createUser({
            username: trimmedUsername,
            password: hashedPassword,
            balance: 100000.0,
            leverage: 500,
        });

        const token = signToken(createdUser);
        return res.status(201).json({
            success: true,
            token,
            user: toSafeUser(createdUser),
            trades: [],
        });
    } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT' || (err.message && err.message.includes('UNIQUE'))) {
            return res.status(409).json({ error: 'Username already exists.' });
        }
        return next(err);
    }
};

/**
 * Authenticate an existing user and return JWT + portfolio trades.
 */
exports.login = async (req, res, next) => {
    try {
        const { username, password } = req.body || {};

        if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
            return res.status(400).json({ error: 'Username and password are required.' });
        }

        const user = await UserModel.getUserByUsername(username.trim());
        if (!user || !user.password) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        const token = signToken(user);
        const trades = await getUserTrades(user.id);

        return res.status(200).json({
            success: true,
            token,
            user: toSafeUser(user),
            trades,
        });
    } catch (err) {
        return next(err);
    }
};

/**
 * Return the authenticated user's profile and trades.
 */
exports.me = async (req, res, next) => {
    try {
        const user = await UserModel.getUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const trades = await getUserTrades(user.id);
        return res.status(200).json({
            success: true,
            user: toSafeUser(user),
            trades,
        });
    } catch (err) {
        return next(err);
    }
};
