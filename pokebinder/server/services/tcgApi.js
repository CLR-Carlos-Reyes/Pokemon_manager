// Talks to the external TCGdex API (https://tcgdex.dev): free, no API key needed.
// Uses Node's built-in fetch (Node 18+), so no extra package is needed.
//
// How TCGdex works:
//   GET /cards?name=pikachu  -> a short list: [{ id, localId, name, image }]
//   GET /cards/{id}          -> the full card: set, rarity, types, variants, pricing...
//   GET /sets/{id}           -> set details: release date, series, card count, card list
// So a search = 1 list request + 1 detail request per card.

const BASE_URL = 'https://api.tcgdex.net/v2/en';
const TIMEOUT_MS = 30000;
const RETRIES = 2; // retry temporary errors (5xx / timeouts) this many times
const CONCURRENCY = 8; // how many detail requests to run at the same time

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tcgFetchOnce(path, params = {}) {
  const url = new URL(BASE_URL + path);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 404) return null;
    if (!res.ok) {
      const error = new Error(`TCGdex API responded with ${res.status} ${res.statusText}`);
      error.retryable = res.status >= 500 || res.status === 429;
      throw error;
    }
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      const error = new Error('TCGdex API timed out');
      error.retryable = true;
      throw error;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Calls the API and retries if it answers with a temporary error.
async function tcgFetch(path, params = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await tcgFetchOnce(path, params);
    } catch (err) {
      if (!err.retryable || attempt >= RETRIES) throw err;
      console.warn(`TCGdex API error (${err.message}), retrying...`);
      await sleep(1000 * (attempt + 1));
    }
  }
}

// Runs fn over items, at most `limit` at a time.
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = await fn(items[i]);
      } catch (err) {
        console.warn(`Skipping ${items[i]?.id || items[i]}: ${err.message}`);
        results[i] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Set details (release date, series) are not in the card itself, so we look them up once per set.
const setCache = new Map();
async function getSet(setId) {
  if (!setId) return null;
  if (!setCache.has(setId)) {
    setCache.set(setId, tcgFetch(`/sets/${encodeURIComponent(setId)}`).catch(() => null));
  }
  return setCache.get(setId);
}

// Full card + its set details, ready for toCardDoc.
async function getCardById(cardId) {
  const card = await tcgFetch(`/cards/${encodeURIComponent(cardId)}`);
  if (!card) return null;
  card._setDetails = await getSet(card.set?.id);
  return card;
}

// TCGdex's card list is sorted by id (alphabetically), not by date, so we rank results ourselves.
// Set ids start with their era, newest first: me01 (Mega Evolution), sv03, swsh12, sm11, xy5, base1...
const ERAS = ['me', 'sv', 'swsh', 'sm', 'xy', 'bw', 'col', 'hgss', 'pl', 'dp', 'pop', 'ex', 'ecard', 'neo', 'si', 'gym', 'base', 'wp'];
const setIdOf = (cardId) => cardId.slice(0, cardId.lastIndexOf('-'));
function eraRank(setId) {
  // longest matching prefix wins (so "swsh" isn't mistaken for something shorter)
  let best = { rank: ERAS.length, len: 0 };
  ERAS.forEach((era, i) => {
    if (setId.startsWith(era) && era.length > best.len) best = { rank: i, len: era.length };
  });
  return best.rank;
}
const isPromo = (setId) => /p$/.test(setId); // swshp, smp, xyp, svp...
function compareBriefs(a, b) {
  const sa = setIdOf(a.id);
  const sb = setIdOf(b.id);
  return (
    eraRank(sa) - eraRank(sb) || // newer era first
    Number(isPromo(sa)) - Number(isPromo(sb)) || // main sets before promos
    sb.localeCompare(sa, 'en', { numeric: true }) || // newer set within the era first (sv10 before sv02)
    String(a.localId).localeCompare(String(b.localId), 'en', { numeric: true })
  );
}

// Search cards by name (and/or set). Returns full card objects.
async function searchCards(text, { setId, pageSize = 24 } = {}) {
  const name = (text || '').trim();
  let briefs;

  if (setId) {
    // all cards of one set, optionally filtered by name
    const set = await getSet(setId);
    briefs = (set?.cards || []).filter((c) => !name || c.name.toLowerCase().includes(name.toLowerCase()));
  } else {
    // "contains" match, not case-sensitive. The list is small (id, name, image only)
    // and comes back oldest set first.
    briefs = (await tcgFetch('/cards', { name })) || [];
  }

  // only keep cards that have an image, and skip TCG Pocket (the phone game) cards,
  // whose ids start with a capital letter (A1-036, P-A-005...). Physical sets are lowercase (base1-4).
  briefs = briefs.filter((c) => c.image && !/^[A-Z]/.test(c.id));
  // for a name search, show main-set cards from the newest eras first, then promos, then older eras
  if (!setId) briefs = briefs.sort(compareBriefs).slice(0, pageSize);

  const cards = await mapLimit(briefs, CONCURRENCY, (brief) => getCardById(brief.id));
  return cards.filter((c) => c && c._setDetails?.serie?.id !== 'tcgp');
}

// TCGdex price keys -> the variant names our app uses
const VARIANT_KEYS = {
  normal: 'normal',
  holo: 'holofoil',
  holofoil: 'holofoil',
  reverse: 'reverseHolofoil',
  'reverse-holofoil': 'reverseHolofoil',
  '1st-edition': '1stEditionNormal',
  '1st-edition-holofoil': '1stEditionHolofoil',
  unlimited: 'unlimited',
  'unlimited-holofoil': 'unlimitedHolofoil',
};

// Converts the TCGdex card JSON into the shape of our Card model.
// This is where we choose which fields to keep, including the image URLs.
function toCardDoc(apiCard) {
  const tcgplayer = apiCard.pricing?.tcgplayer || {};
  const prices = Object.entries(tcgplayer)
    .filter(([key, value]) => key !== 'updated' && key !== 'unit' && value && typeof value === 'object')
    .map(([key, p]) => ({
      variant: VARIANT_KEYS[key] || key,
      low: p.lowPrice ?? null,
      mid: p.midPrice ?? null,
      high: p.highPrice ?? null,
      market: p.marketPrice ?? p.midPrice ?? null,
    }));

  // printings that exist for this card (used when there are no prices)
  const v = apiCard.variants || {};
  const variants = [
    v.normal && 'normal',
    v.holo && 'holofoil',
    v.reverse && 'reverseHolofoil',
    v.firstEdition && '1stEditionHolofoil',
  ].filter(Boolean);

  const set = apiCard.set || {};
  const details = apiCard._setDetails || {};
  const asset = (url, ext) => (url ? `${url}.${ext}` : undefined);

  return {
    cardId: apiCard.id,
    name: apiCard.name,
    supertype: apiCard.category, // "Pokemon", "Trainer", "Energy"
    subtypes: [apiCard.stage, apiCard.suffix, apiCard.trainerType, apiCard.energyType].filter(Boolean),
    hp: apiCard.hp != null ? String(apiCard.hp) : undefined,
    types: apiCard.types || [],
    rarity: apiCard.rarity || 'Unknown',
    number: String(apiCard.localId ?? ''),
    artist: apiCard.illustrator,
    set: {
      id: set.id,
      name: set.name,
      series: details.serie?.name,
      printedTotal: set.cardCount?.official ?? details.cardCount?.official,
      releaseDate: details.releaseDate,
      symbol: asset(set.symbol || details.symbol, 'png'),
      logo: asset(set.logo || details.logo, 'png'),
    },
    // TCGdex gives a base image URL; we add the quality and file type
    imageSmall: apiCard.image ? `${apiCard.image}/low.webp` : undefined,
    imageLarge: apiCard.image ? `${apiCard.image}/high.webp` : undefined,
    prices,
    variants: variants.length ? variants : prices.map((p) => p.variant),
    tcgplayerUrl: undefined,
    pricesUpdatedAt: tcgplayer.updated ? String(tcgplayer.updated).slice(0, 10) : undefined,
  };
}

module.exports = { searchCards, getCardById, toCardDoc };
