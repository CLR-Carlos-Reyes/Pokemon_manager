export const CONDITIONS = ['Mint', 'Near Mint', 'Lightly Played', 'Moderately Played', 'Heavily Played', 'Damaged'];

const VARIANT_LABELS = {
  normal: 'Normal',
  holofoil: 'Holofoil',
  reverseHolofoil: 'Reverse Holo',
  '1stEditionHolofoil': '1st Edition Holo',
  '1stEditionNormal': '1st Edition',
  unlimitedHolofoil: 'Unlimited Holo',
};

export const variantLabel = (v) => VARIANT_LABELS[v] || v || 'Normal';

export const money = (n) =>
  typeof n === 'number' && !Number.isNaN(n)
    ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : '—';

// Market price of a card for a given printing, or the first price listed.
export function marketPrice(card, variant) {
  const prices = card?.prices || [];
  const match = prices.find((p) => p.variant === variant && p.market != null);
  const first = prices.find((p) => p.market != null);
  return (match || first)?.market ?? null;
}

export const TYPE_COLORS = {
  Fire: '#f08030',
  Water: '#6890f0',
  Grass: '#78c850',
  Lightning: '#f8d030',
  Psychic: '#f85888',
  Fighting: '#c03028',
  Darkness: '#705848',
  Metal: '#b8b8d0',
  Dragon: '#7038f8',
  Fairy: '#ee99ac',
  Colorless: '#a8a878',
  Trainer: '#5c6b7a',
  Energy: '#3b8f8f',
};
