const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');

let replSet;

async function startTestDb() {
  replSet = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 30000 }],
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);
  return uri;
}

async function stopTestDb() {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
}

module.exports = { startTestDb, stopTestDb };
