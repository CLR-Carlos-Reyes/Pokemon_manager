// Optional: fills the "cards" collection with a whole set so the app has data right away.
// Usage:  npm run seed            (imports Base Set)
//         npm run seed -- swsh3   (imports any TCGdex set id)
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { searchCards } = require('../services/tcgApi');
const { upsertCards } = require('../services/cardStore');

async function run() {
  const setId = process.argv[2] || 'base1';
  await connectDB();

  console.log(`Downloading set "${setId}" from TCGdex (this can take a minute)...`);
  const cards = await searchCards('', { setId });
  const saved = await upsertCards(cards);

  console.log(`Done. ${saved.length} cards from set "${setId}" are in MongoDB.`);
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
