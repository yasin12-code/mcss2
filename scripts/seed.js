require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('./seedData');

async function run() {
  try {
    await connectDB();
    await seedDatabase({ clear: true, quiet: false });
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    await disconnectDB();
    process.exit(1);
  }
}

run();
