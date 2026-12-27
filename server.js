
const path = require('path');
const express = require('express');
const cloudinary = require('cloudinary');

const app = require('./backend/app');
const connectDatabase = require('./backend/config/database');

const PORT = process.env.PORT || 4000;

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
    process.exit(1);
});

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Deployment configuration
const rootDir = path.resolve();

if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(rootDir, 'frontend/build')));

    app.get('*', (req, res) => {
        res.sendFile(
            path.join(rootDir, 'frontend', 'build', 'index.html')
        );
    });
} else {
    app.get('/', (req, res) => {
        res.send('Server is Running! 🚀');
    });
}

// Start application only after database connection succeeds
const startServer = async () => {
    try {
        await connectDatabase();

        const server = app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });

        // Handle unhandled promise rejections
        process.on('unhandledRejection', (err) => {
            console.error('Unhandled Promise Rejection:', err);

            server.close(() => {
                process.exit(1);
            });
        });

    } catch (error) {
        console.error('Application startup failed:', error);
        process.exit(1);
    }
};

startServer();
