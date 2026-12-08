const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend root, falling back to repo root if needed
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const express = require('express');
const cors = require('cors');

const { dbReady } = require('./config/db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/userRoutes');
const marketRoutes = require('./routes/marketRoutes');
const tradeRoutes = require('./routes/tradeRoutes');
const automationRoutes = require('./routes/automationRoutes');
const errorHandler = require('./middleware/errorHandler');
const { startAutomationEngine, stopAutomationEngine } = require('./services/automationEngine');

const DEFAULT_ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://localhost:4173',
    'capacitor://localhost',
    'http://localhost',
];

function getAllowedOrigins() {
    const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins]);
}

const authRateWindowMs = 60_000;
const authRateMap = new Map();

function authRateLimiter(req, res, next) {
    if (process.env.DISABLE_AUTH_RATE_LIMIT === 'true') {
        return next();
    }

    const maxRequests = Number(process.env.AUTH_RATE_LIMIT_MAX) || 60;
    const now = Date.now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';

    if (authRateMap.size > 1000) {
        for (const [ip, record] of authRateMap.entries()) {
            if (now >= record.resetAt) {
                authRateMap.delete(ip);
            }
        }
    }

    const existing = authRateMap.get(clientIp);
    if (!existing || now >= existing.resetAt) {
        authRateMap.set(clientIp, { count: 1, resetAt: now + authRateWindowMs });
        return next();
    }

    if (existing.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
            error: 'Too many authentication requests. Please try again shortly.',
        });
    }

    existing.count += 1;
    return next();
}

const app = express();
app.set('trust proxy', 1);

app.use(
    cors({
        origin(origin, callback) {
            if (!origin) {
                return callback(null, true);
            }
            const allowed = getAllowedOrigins();
            if (allowed.has(origin)) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        credentials: true,
    })
);

app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        service: 'forexflow-backend',
        timestamp: new Date().toISOString(),
    });
});

// Mount API routes
app.use('/api/auth', authRateLimiter, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/automation', automationRoutes);

// 404 handler for unknown /api routes
app.use('/api', (req, res) => {
    res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

// Global error handler — mounted AFTER all routes and BEFORE app.listen
app.use(errorHandler);

let activeServer = null;

async function startServer(port) {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is required.');
    }

    await dbReady;

    const listenPort = port !== undefined && port !== null
        ? port
        : (process.env.PORT || 3001);

    const server = await new Promise((resolve, reject) => {
        const srv = app.listen(listenPort, () => resolve(srv));
        srv.on('error', reject);
    });

    activeServer = server;
    startAutomationEngine();

    server.on('close', () => {
        stopAutomationEngine();
        if (activeServer === server) {
            activeServer = null;
        }
    });

    const addr = server.address();
    const resolvedPort = typeof addr === 'object' && addr ? addr.port : listenPort;
    console.log(`Forexflow backend listening on port ${resolvedPort}`);

    return server;
}

async function stopServer() {
    stopAutomationEngine();
    if (!activeServer) return;
    const srv = activeServer;
    activeServer = null;
    await new Promise((resolve) => srv.close(() => resolve()));
}

if (require.main === module) {
    if (!process.env.JWT_SECRET) {
        console.error('[FATAL] JWT_SECRET environment variable is missing. Refusing to start.');
        process.exit(1);
    }

    startServer().catch((err) => {
        console.error('[FATAL] Failed to start Forexflow backend:', err.message);
        process.exit(1);
    });

    const shutdown = () => {
        stopServer()
            .then(() => process.exit(0))
            .catch(() => process.exit(1));
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

module.exports = {
    app,
    startServer,
    stopServer,
};
