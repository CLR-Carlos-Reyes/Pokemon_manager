const express = require('express');
const Card = require('../models/Card');
const { searchCards } = require('../services/tcgApi');
const { upsertCards } = require('../services/cardStore');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/cards/search?q=charizard&set=base1
// 1. Ask the TCGdex API for matching cards
// 2. Save them in MongoDB (insert new ones, update existing ones)
// 3. Return the documents read back from MongoDB
// If the external API is down, fall back to cards already saved in MongoDB.
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = (req.query.q || '').trim();
    const setId = (req.query.set || '').trim();
    if (!q && !setId) {
      return res.status(400).json({ message: 'Enter a card name to search for.' });
    }

    try {
      const apiCards = await searchCards(q, { setId });
      const cards = await upsertCards(apiCards);
      return res.json({ source: 'api', count: cards.length, cards });
    } catch (err) {
      console.warn('External API failed, using MongoDB cache:', err.message);
      const filter = {};
      if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
      if (setId) filter['set.id'] = setId;
      const cards = await Card.find(filter).sort({ 'set.releaseDate': -1 }).limit(24).lean();
      return res.json({
        source: 'cache',
        warning: 'The TCGdex API is unavailable right now, so these results come from cards already saved in the database.',
        count: cards.length,
        cards,
      });
    }
  })
);

// GET /api/cards?limit=50
// Lists the cards already stored in MongoDB (handy for showing the database in the demo).
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const [cards, total] = await Promise.all([
      Card.find().sort({ updatedAt: -1 }).limit(limit).lean(),
      Card.countDocuments(),
    ]);
    res.json({ total, count: cards.length, cards });
  })
);

// GET /api/cards/:cardId  e.g. /api/cards/base1-4
router.get(
  '/:cardId',
  asyncHandler(async (req, res) => {
    const card = await Card.findOne({ cardId: req.params.cardId }).lean();
    if (!card) return res.status(404).json({ message: 'Card not found in the database.' });
    res.json(card);
  })
);

module.exports = router;
