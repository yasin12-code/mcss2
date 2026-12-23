const app = require('../app');
const { connectDB } = require('../config/db');

module.exports = async function handler(req, res) {
  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    console.error('[Vercel] Database connection error:', err.message);
    return res.status(500).json({
      error: 'Database connection failed. Check MONGODB_URI and Atlas Network Access.',
    });
  }
};
