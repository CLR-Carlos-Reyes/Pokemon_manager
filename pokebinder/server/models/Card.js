const mongoose = require('mongoose');

// One document per Pokémon card we have pulled from the TCGdex API.
// This is our local copy (cache) of the API data. The /api endpoints read from here.
// Images are stored as URLs that point to the API's image server.

const priceSchema = new mongoose.Schema(
  {
    variant: String, // e.g. "normal", "holofoil", "reverseHolofoil", "1stEditionHolofoil"
    low: Number,
    mid: Number,
    high: Number,
    market: Number,
  },
  { _id: false }
);

const cardSchema = new mongoose.Schema(
  {
    cardId: { type: String, required: true, unique: true }, // API id, e.g. "base1-4"
    name: { type: String, required: true, index: true },
    supertype: String, // "Pokémon", "Trainer", "Energy"
    subtypes: [String],
    hp: String,
    types: [String], // e.g. ["Fire"]
    rarity: String,
    number: String, // number within the set, e.g. "4"
    artist: String,
    set: {
      id: String,
      name: String,
      series: String,
      printedTotal: Number,
      releaseDate: String,
      symbol: String,
      logo: String,
    },
    imageSmall: String, // URL of the small card image
    imageLarge: String, // URL of the high-res card image
    prices: [priceSchema], // TCGplayer prices in USD, one entry per variant
    variants: [String], // printings that exist: normal, holofoil, reverseHolofoil...
    tcgplayerUrl: String,
    pricesUpdatedAt: String, // date TCGplayer last updated the prices
  },
  { timestamps: true }
);

module.exports = mongoose.model('Card', cardSchema);
