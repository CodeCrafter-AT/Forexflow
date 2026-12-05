/**
 * Global Express error handling middleware.
 */
const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const rawStatus = err.statusCode || err.status || 500;
    const statusCode = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600
        ? rawStatus
        : 500;

    if (statusCode >= 500) {
        console.error(`[SERVER ERROR] ${req.method} ${req.originalUrl}:`, err.stack || err.message);
    }

    const isProd = process.env.NODE_ENV === 'production';
    const isSqliteError = typeof err.code === 'string' && err.code.startsWith('SQLITE_');

    let message = err.message || 'Internal Server Error';
    if (statusCode >= 500 && (isProd || isSqliteError)) {
        message = 'Internal Server Error';
    }

    return res.status(statusCode).json({ error: message });
};

module.exports = errorHandler;
