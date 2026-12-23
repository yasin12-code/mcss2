require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    await connectDB();
    console.log('[DB] Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`[Server] MCSS running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err.message);
    process.exit(1);
  }
}

startServer();
