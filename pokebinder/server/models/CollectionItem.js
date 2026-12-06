const mongoose = require('mongoose');

// One document per card the user owns in real life.
// It points to a Card document and adds the user's own details.

const CONDITIONS = ['Mint', 'Near Mint', 'Lightly Played', 'Moderately Played', 'Heavily Played', 'Damaged'];

const collectionItemSchema = new mongoose.Schema(
  {
    card: { type: mongoose.Schema.Types.ObjectId, ref: 'Card', required: true },
    cardId: { type: String, required: true }, // API id, kept here too for easy lookups
    quantity: { type: Number, default: 1, min: [1, 'Quantity must be at least 1'] },
    condition: { type: String, enum: CONDITIONS, default: 'Near Mint' },
    variant: { type: String, default: 'normal' }, // which printing: normal, holofoil, reverseHolofoil...
    notes: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

// The same card can be owned in different printings or conditions,
// but not twice with the exact same printing + condition.
collectionItemSchema.index({ cardId: 1, variant: 1, condition: 1 }, { unique: true });

module.exports = mongoose.model('CollectionItem', collectionItemSchema);
module.exports.CONDITIONS = CONDITIONS;
