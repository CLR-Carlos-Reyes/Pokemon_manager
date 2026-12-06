// Saves API cards into MongoDB. Used by the search route, the price refresh and the seed script.
const Card = require('../models/Card');
const { toCardDoc } = require('./tcgApi');

// Insert new cards or update existing ones (matched by cardId) in a single round trip.
// Returns the saved Card documents from MongoDB, in the same order as the input.
async function upsertCards(apiCards) {
  if (!apiCards.length) return [];

  const docs = apiCards.map(toCardDoc);
  await Card.bulkWrite(
    docs.map((doc) => ({
      updateOne: {
        filter: { cardId: doc.cardId },
        update: { $set: doc },
        upsert: true,
      },
    }))
  );

  const ids = docs.map((d) => d.cardId);
  const saved = await Card.find({ cardId: { $in: ids } }).lean();
  const byId = new Map(saved.map((c) => [c.cardId, c]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

module.exports = { upsertCards };
