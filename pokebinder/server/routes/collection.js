const express = require('express');
const mongoose = require('mongoose');
const Card = require('../models/Card');
const CollectionItem = require('../models/CollectionItem');
const { CONDITIONS } = require('../models/CollectionItem');
const { getCardById } = require('../services/tcgApi');
const { upsertCards } = require('../services/cardStore');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

// ---------------------------------------------------------------------------
// Aggregation stages shared by the list and stats endpoints.
// They join each collection item with its card ($lookup) and work out
// unitPrice (market price of the owned printing) and totalValue (price x quantity).
// ---------------------------------------------------------------------------
function valueStages() {
  return [
    {
      $lookup: {
        from: Card.collection.name, // "cards"
        localField: 'card',
        foreignField: '_id',
        as: 'card',
      },
    },
    { $unwind: '$card' },
    {
      $addFields: {
        unitPrice: {
          $let: {
            vars: {
              // the price entry that matches the printing the user owns
              matched: {
                $filter: {
                  input: { $ifNull: ['$card.prices', []] },
                  as: 'p',
                  cond: { $eq: ['$$p.variant', '$variant'] },
                },
              },
            },
            in: {
              $ifNull: [
                { $arrayElemAt: ['$$matched.market', 0] },
                // fall back to the first price listed if that printing has no price
                { $ifNull: [{ $arrayElemAt: ['$card.prices.market', 0] }, 0] },
              ],
            },
          },
        },
      },
    },
    { $addFields: { totalValue: { $round: [{ $multiply: ['$unitPrice', '$quantity'] }, 2] } } },
  ];
}

const SORTS = {
  recent: { createdAt: -1 },
  value: { totalValue: -1, 'card.name': 1 },
  price: { unitPrice: -1, 'card.name': 1 },
  name: { 'card.name': 1, createdAt: -1 },
  set: { 'card.set.releaseDate': -1, 'card.set.name': 1, 'card.name': 1 },
};

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// Runs the pipeline for a single item, so PUT/POST responses look the same as list items.
async function loadItem(id) {
  const [item] = await CollectionItem.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(id)) } },
    ...valueStages(),
  ]);
  return item;
}

// GET /api/collection?set=base1&rarity=Rare%20Holo&type=Fire&sort=value
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { set, rarity, type, sort = 'recent' } = req.query;
    const match = {};
    if (set) match['card.set.id'] = set;
    if (rarity) match['card.rarity'] = rarity;
    if (type) match['card.types'] = type;

    const items = await CollectionItem.aggregate([
      ...valueStages(),
      { $match: match },
      { $sort: SORTS[sort] || SORTS.recent },
    ]);
    res.json({ count: items.length, items });
  })
);

// GET /api/collection/stats
// The collection value dashboard: totals, value by set (with completion %), by rarity, by type, top cards.
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [result] = await CollectionItem.aggregate([
      ...valueStages(),
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalCards: { $sum: '$quantity' },
                unique: { $addToSet: '$cardId' },
                totalValue: { $sum: '$totalValue' },
              },
            },
            {
              $project: {
                _id: 0,
                totalCards: 1,
                uniqueCards: { $size: '$unique' },
                totalValue: { $round: ['$totalValue', 2] },
              },
            },
          ],
          bySet: [
            {
              $group: {
                _id: '$card.set.id',
                name: { $first: '$card.set.name' },
                series: { $first: '$card.set.series' },
                logo: { $first: '$card.set.logo' },
                releaseDate: { $first: '$card.set.releaseDate' },
                printedTotal: { $first: '$card.set.printedTotal' },
                owned: { $addToSet: '$cardId' },
                totalCards: { $sum: '$quantity' },
                value: { $sum: '$totalValue' },
              },
            },
            {
              $project: {
                _id: 0,
                setId: '$_id',
                name: 1,
                series: 1,
                logo: 1,
                releaseDate: 1,
                printedTotal: 1,
                totalCards: 1,
                ownedUnique: { $size: '$owned' },
                value: { $round: ['$value', 2] },
                completion: {
                  $cond: [
                    { $gt: ['$printedTotal', 0] },
                    {
                      $min: [
                        100,
                        { $round: [{ $multiply: [{ $divide: [{ $size: '$owned' }, '$printedTotal'] }, 100] }, 1] },
                      ],
                    },
                    null,
                  ],
                },
              },
            },
            { $sort: { value: -1 } },
          ],
          byRarity: [
            { $group: { _id: '$card.rarity', count: { $sum: '$quantity' }, value: { $sum: '$totalValue' } } },
            { $project: { _id: 0, rarity: '$_id', count: 1, value: { $round: ['$value', 2] } } },
            { $sort: { value: -1 } },
          ],
          byType: [
            {
              $group: {
                _id: { $ifNull: [{ $arrayElemAt: ['$card.types', 0] }, '$card.supertype'] },
                count: { $sum: '$quantity' },
                value: { $sum: '$totalValue' },
              },
            },
            { $project: { _id: 0, type: '$_id', count: 1, value: { $round: ['$value', 2] } } },
            { $sort: { count: -1 } },
          ],
          mostValuable: [
            { $sort: { unitPrice: -1 } },
            { $limit: 5 },
            {
              $project: {
                cardId: 1,
                variant: 1,
                condition: 1,
                quantity: 1,
                unitPrice: 1,
                totalValue: 1,
                'card.name': 1,
                'card.imageSmall': 1,
                'card.set.name': 1,
              },
            },
          ],
        },
      },
    ]);

    res.json({
      totals: result.totals[0] || { totalCards: 0, uniqueCards: 0, totalValue: 0 },
      bySet: result.bySet,
      byRarity: result.byRarity,
      byType: result.byType,
      mostValuable: result.mostValuable,
    });
  })
);

// POST /api/collection/refresh-prices
// Re-downloads every owned card from the API and updates its prices (and images) in MongoDB.
router.post(
  '/refresh-prices',
  asyncHandler(async (req, res) => {
    const cardIds = await CollectionItem.distinct('cardId');
    const fresh = [];
    const failed = [];
    for (const id of cardIds) {
      try {
        fresh.push(await getCardById(id));
      } catch (err) {
        failed.push(id);
      }
    }
    await upsertCards(fresh.filter(Boolean));
    res.json({ updated: fresh.length, failed, updatedAt: new Date().toISOString() });
  })
);

// POST /api/collection   body: { cardId, quantity, condition, variant, notes }
// Adds a card to the binder. If the same card + printing + condition is already there,
// the quantity goes up instead of creating a duplicate.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { cardId, quantity = 1, condition = 'Near Mint', variant, notes = '' } = req.body;
    if (!cardId) return res.status(400).json({ message: 'cardId is required.' });
    if (!CONDITIONS.includes(condition)) {
      return res.status(400).json({ message: `Condition must be one of: ${CONDITIONS.join(', ')}` });
    }
    const qty = parseInt(quantity, 10);
    if (!Number.isInteger(qty) || qty < 1) return res.status(400).json({ message: 'Quantity must be at least 1.' });

    // Make sure the card is in our database (it normally is, because it came from a search).
    let card = await Card.findOne({ cardId });
    if (!card) {
      const apiCard = await getCardById(cardId);
      if (!apiCard) return res.status(404).json({ message: 'Card not found.' });
      await upsertCards([apiCard]);
      card = await Card.findOne({ cardId });
    }

    const chosenVariant = variant || card.prices?.[0]?.variant || 'normal';

    const item = await CollectionItem.findOneAndUpdate(
      { cardId, variant: chosenVariant, condition },
      {
        $inc: { quantity: qty },
        $set: { card: card._id, ...(notes ? { notes } : {}) },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );

    res.status(201).json(await loadItem(item._id));
  })
);

// PUT /api/collection/:id   body: any of { quantity, condition, variant, notes }
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid id.' });

    const updates = {};
    for (const field of ['quantity', 'condition', 'variant', 'notes']) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const item = await CollectionItem.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!item) return res.status(404).json({ message: 'Collection item not found.' });

    res.json(await loadItem(item._id));
  })
);

// DELETE /api/collection/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid id.' });
    const item = await CollectionItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Collection item not found.' });
    res.json({ message: 'Removed from binder.', id: item._id });
  })
);

module.exports = router;
