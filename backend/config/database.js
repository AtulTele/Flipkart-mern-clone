
const mongoose = require('mongoose');

const connectDatabase = async () => {
    const MONGO_URI = process.env.MONGO_URI;

    if (!MONGO_URI) {
        throw new Error('MONGO_URI is not configured');
    }

    try {
        await mongoose.connect(MONGO_URI);

        console.log('Mongoose Connected');
    } catch (error) {
        console.error('MongoDB Connection Error:', error.message);
        throw error;
    }
};

module.exports = connectDatabase;
