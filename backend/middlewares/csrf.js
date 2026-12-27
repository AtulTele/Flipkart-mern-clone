
const crypto = require('crypto');
const { doubleCsrf } = require('csrf-csrf');

const doubleCsrfUtilities = doubleCsrf({
    getSecret: () => {
        if (!process.env.CSRF_SECRET) {
            throw new Error('CSRF_SECRET is not configured');
        }

        return process.env.CSRF_SECRET;
    },

    getSessionIdentifier: (req) => {
        return req.cookies.csrf_session;
    },

    cookieName: 'csrf_token',

    cookieOptions: {
        httpOnly: true,
        sameSite: 'strict',
        secure: false, // Current deployment uses HTTP
        path: '/',
    },

    getCsrfTokenFromRequest: (req) => {
        return req.headers['x-csrf-token'];
    },

    ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
});

const {
    generateCsrfToken,
    doubleCsrfProtection,
} = doubleCsrfUtilities;

// Create an anonymous CSRF session if one does not exist
const issueCsrfSession = (req, res, next) => {
    if (!req.cookies.csrf_session) {
        const sessionId = crypto.randomBytes(32).toString('hex');

        res.cookie('csrf_session', sessionId, {
            httpOnly: true,
            sameSite: 'strict',
            secure: false, // Current deployment uses HTTP
            path: '/',
        });

        req.cookies.csrf_session = sessionId;
    }

    next();
};

module.exports = {
    generateCsrfToken,
    doubleCsrfProtection,
    issueCsrfSession,
};
