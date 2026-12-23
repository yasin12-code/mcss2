require('dotenv').config();
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const app = require('../app');
const { connectDB } = require('../config/db');
const { seedDatabase } = require('./seedData');

const PORT = Number(process.env.PORT) || 3000;

async function startLocal() {
  let uri = process.env.MONGODB_URI;
  let replSet = null;

  if (!uri || uri.includes('example.mongodb.net')) {
    console.log('[LocalDev] No Atlas MONGODB_URI configured. Starting local MongoMemoryReplSet...');
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    uri = replSet.getUri();
    await connectDB(uri);
    await seedDatabase({ clear: true, quiet: false });
  } else {
    await connectDB(uri);
    console.log('[DB] Connected to MongoDB Atlas');
  }

  const server = app.listen(PORT, () => {
    console.log(`[Server] MCSS running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    if (replSet) await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startLocal().catch((err) => {
  console.error('[LocalDev] Failed to start:', err);
  process.exit(1);
});
