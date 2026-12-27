
const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const fileUpload = require('express-fileupload');
const errorMiddleware = require('./middlewares/error');

const app = express();


// Config
if (process.env.NODE_ENV !== 'production') {
    require('dotenv').config({ path: 'backend/config/config.env' });
}

// CSRF middleware
const {
    generateCsrfToken,
    doubleCsrfProtection,
    issueCsrfSession,
} = require('./middlewares/csrf');

// Existing middleware
app.use(express.json());
app.use(cookieParser());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(fileUpload());

// Initialize CSRF session
app.use(issueCsrfSession);

// CSRF token endpoint
app.get('/api/v1/csrf-token', (req, res) => {
    const csrfToken = generateCsrfToken(req, res);

    res.status(200).json({
        success: true,
        csrfToken,
    });
});

// Protect state-changing API requests
app.use('/api/v1', (req, res, next) => {
    // Paytm server-to-server callback; checksum is verified in paytmResponse.
    if (req.method === 'POST' && req.path === '/callback') {
        return next();
    }

    return doubleCsrfProtection(req, res, next);
});

// Existing routes
const user = require('./routes/userRoute');
const product = require('./routes/productRoute');
const order = require('./routes/orderRoute');
const payment = require('./routes/paymentRoute');

app.use('/api/v1', user);
app.use('/api/v1', product);
app.use('/api/v1', order);
app.use('/api/v1', payment);

// Existing error middleware
app.use(errorMiddleware);

module.exports = app;
