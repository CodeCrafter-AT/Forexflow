const jwt = require('jsonwebtoken');

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        const err = new Error('JWT_SECRET environment variable is not configured.');
        err.statusCode = 500;
        throw err;
    }
    return secret;
}

/**
 * Verify a raw JWT string (for both HTTP Bearer auth and SSE query/header auth).
 * @param {string} token
 * @returns {{ id: number, username: string }}
 */
function verifyJwtToken(token) {
    if (!token || typeof token !== 'string') {
        const err = new Error('Not authorized. Token missing.');
        err.statusCode = 401;
        throw err;
    }

    const secret = getJwtSecret();
    const decoded = jwt.verify(token, secret);

    if (!decoded || decoded.id == null || !decoded.username) {
        const err = new Error('Not authorized. Invalid token payload.');
        err.statusCode = 401;
        throw err;
    }

    return {
        id: decoded.id,
        username: decoded.username,
    };
}

/**
 * Express authentication middleware requiring a valid Bearer JWT.
 */
const protect = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Not authorized to access this route. Token missing.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({ error: 'Not authorized to access this route. Token missing.' });
    }

    try {
        req.user = verifyJwtToken(token);
        return next();
    } catch (err) {
        if (err.statusCode === 500) {
            return next(err);
        }
        return res.status(401).json({ error: 'Not authorized. Session invalid or expired.' });
    }
};

module.exports = protect;
module.exports.protect = protect;
module.exports.verifyJwtToken = verifyJwtToken;
