# PokéBinder – Pokémon Card Collection Tracker

Track the Pokémon cards you own in real life. Search any card, add it to your binder with quantity, printing and condition, and see what your collection is worth.

- **Frontend:** Vue 3 + Vite (`client/`)
- **Backend:** Express + Mongoose (`server/`)
- **Database:** MongoDB Atlas
- **External API:** [TCGdex](https://tcgdex.dev): card data, card images and TCGplayer market prices (free, no API key)

```
pokebinder/
├── server/
│   ├── index.js               Express app: middleware, /api routes, error handler, starts server
│   ├── config/db.js           Connects to MongoDB with Mongoose
│   ├── models/Card.js         "cards" collection: card data + image URLs + prices from the API
│   ├── models/CollectionItem.js  "collectionitems" collection: cards you own (quantity, condition...)
│   ├── services/tcgApi.js     Calls the TCGdex API and maps its JSON to our Card shape
│   ├── services/cardStore.js  Saves API cards into MongoDB (upsert)
│   ├── routes/cards.js        /api/cards (search, list, get one)
│   ├── routes/collection.js   /api/collection (CRUD, stats aggregation, refresh prices)
│   └── scripts/seed.js        Optional: import a whole set into MongoDB
└── client/
    └── src/
        ├── api.js             All fetch calls to the backend (uses VITE_API_URL)
        ├── App.vue            Parent: holds the data, passes it to children as props
        └── components/
            ├── NavBar.vue           props: view, totalCards, totalValue
            ├── CardSearch.vue       props: ownedCounts → renders CardTile
            ├── CardTile.vue         props: card, owned, price, subtitle (reused everywhere)
            ├── BinderView.vue       props: items, filterOptions, query, loading
            ├── CardDetailModal.vue  props: card, item, ownedCount (add / edit / remove form)
            └── StatsDashboard.vue   props: stats (value dashboard)
```

---

## 1. Set up MongoDB Atlas (free)

1. Create a free account at <https://www.mongodb.com/cloud/atlas> and create a free **M0** cluster.
2. **Database Access** → add a database user with a username and password.
3. **Network Access** → add IP address `0.0.0.0/0` (allow from anywhere). Render needs this.
4. **Connect** → **Drivers** → copy the connection string. Put the database name `pokebinder` before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/pokebinder?retryWrites=true&w=majority`

## 2. External API

The app uses TCGdex, which is free and needs no API key. (It originally used pokemontcg.io, which has been deprecated and no longer gives out new keys.)

## 3. Run the backend locally

```bash
cd server
npm install
cp .env.example .env      # then fill in MONGODB_URI
npm run dev               # http://localhost:5000
```

Check it works: open <http://localhost:5000/api/health>. You should see `"database": "connected"`.

Optional: `npm run seed` imports all of Base Set into the `cards` collection.

## 4. Run the frontend locally

```bash
cd client
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:5000 for now
npm run dev               # http://localhost:5173
```

## 5. Deploy the backend to Render (required for the demo)

1. Push the project to GitHub (the `.gitignore` files keep `.env` and `node_modules` out).
2. On <https://render.com> → **New** → **Web Service** → connect your repo.
3. Settings:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance type:** Free
4. **Environment** → add `MONGODB_URI` and
   `CLIENT_ORIGIN` = `http://localhost:5173` (add your deployed frontend URL too if you deploy it, comma-separated).
5. Deploy, then open `https://YOUR-APP.onrender.com/api/health`.

> Render's free tier goes to sleep after about 15 minutes without traffic, and the first request can take 30–60 seconds. **Open `/api/health` a minute before your demo** to wake it up.

## 6. Point the frontend at the deployed backend

In `client/.env`:

```
VITE_API_URL=https://YOUR-APP.onrender.com
```

Restart `npm run dev`. Now every request from Vue goes to the deployed API.
(Optional: deploy the frontend to Netlify or Vercel with root `client`, build `npm run build`, output `dist`, and the same `VITE_API_URL` variable. Then add that URL to `CLIENT_ORIGIN` on Render.)

---

## API endpoints

| Method | Endpoint | What it does |
|---|---|---|
| GET | `/api` | Lists all endpoints |
| GET | `/api/health` | Server + database status |
| GET | `/api/cards/search?q=charizard` | Searches the TCGdex API, upserts results into `cards`, returns them **from MongoDB**. Falls back to cached cards if the API is down. |
| GET | `/api/cards` | Cards stored in MongoDB |
| GET | `/api/cards/:cardId` | One stored card, e.g. `/api/cards/base1-4` |
| GET | `/api/collection?sort=value&set=&rarity=&type=` | Your binder, joined with card data, with prices computed |
| GET | `/api/collection/stats` | Value dashboard (aggregation with `$lookup` + `$facet`) |
| POST | `/api/collection` | Add a card `{ cardId, quantity, condition, variant, notes }`. Same card + printing + condition increases the quantity. |
| PUT | `/api/collection/:id` | Update quantity, condition, variant or notes |
| DELETE | `/api/collection/:id` | Remove from binder |
| POST | `/api/collection/refresh-prices` | Re-downloads latest prices for every owned card |

## Database

**`cards`**: one document per card pulled from the API

```json
{
  "cardId": "base1-4",
  "name": "Charizard",
  "types": ["Fire"],
  "rarity": "Rare Holo",
  "number": "4",
  "set": { "id": "base1", "name": "Base", "printedTotal": 102, "logo": "https://assets.tcgdex.net/en/base/base1/logo.png" },
  "imageSmall": "https://assets.tcgdex.net/en/base/base1/4/low.webp",
  "imageLarge": "https://assets.tcgdex.net/en/base/base1/4/high.webp",
  "prices": [{ "variant": "holofoil", "low": 250, "market": 410.5, "high": 1200 }]
}
```

**`collectionitems`**: one document per card you own

```json
{
  "card": "ObjectId(...)  → references cards._id",
  "cardId": "base1-4",
  "quantity": 1,
  "condition": "Near Mint",
  "variant": "holofoil",
  "notes": "From my childhood binder"
}
```

Card images are **not** stored in MongoDB. Only their URLs are, and the browser loads the images straight from the API's image server.

---

## How a request flows (for the "explain the flow" part of the demo)

**Searching:**
`CardSearch.vue` → `api.searchCards()` → **GET** `/api/cards/search` → Express calls the TCGdex API (`services/tcgApi.js`): one request for the list of matching cards, then one per card for full details → maps each card and **upserts** it into `cards` (`services/cardStore.js`) → reads the cards back with `Card.find()` → JSON response → `CardSearch` stores it and passes each card to `CardTile` as a **prop**.

**Adding a card:**
`CardDetailModal` emits `save` → `App.vue` calls `api.addToCollection()` → **POST** `/api/collection` → `CollectionItem.findOneAndUpdate(..., { upsert: true, $inc: { quantity } })` creates the document in `collectionitems` → App reloads the collection + stats → new props flow down to `BinderView`, `NavBar` and `StatsDashboard`.

**Value dashboard:**
**GET** `/api/collection/stats` runs one aggregation pipeline: `$lookup` joins each item with its card, `$addFields` picks the market price of the owned printing and multiplies by quantity, and `$facet` builds totals, value by set (with completion %), by rarity, by type, and the top 5 cards.

---

## Demo script (about 5–7 minutes)

1. **Wake the server:** open `https://YOUR-APP.onrender.com/api/health` → `database: connected`.
2. **Show the deployed API:** open `/api` (list of endpoints) and `/api/collection` in the browser.
3. **Code walkthrough:**
   - `server/config/db.js` → how Mongoose connects with `MONGODB_URI`
   - `server/models/Card.js` and `CollectionItem.js` → the fields in each collection
   - `server/routes/cards.js` → the `/search` route: API → MongoDB → response
   - `client/src/api.js` → `VITE_API_URL` points at the deployed Render URL
   - `client/src/App.vue` → the data lives here and goes down as props (`:items`, `:card`, `:stats`)
   - `client/src/components/CardTile.vue` → `defineProps` and `defineEmits`
4. **Show MongoDB Atlas:** Browse Collections → `cards` and `collectionitems`, open a document, point out the fields. Compare a document with the JSON from `/api/collection`.
5. **Use the app:** search "Charizard" → click a card → choose printing, condition, quantity → **Add to binder**.
6. **Prove it hit the database:** refresh `collectionitems` in Atlas → the new document is there.
7. **Edit:** open the card in My Binder → change quantity to 3 and condition to Lightly Played → save → refresh Atlas and show the changed fields. The value in the nav bar changes too.
8. **Advanced feature:** open **Collection Value**. Explain the aggregation pipeline in `routes/collection.js` (`$lookup`, `$addFields`, `$facet`). Show set completion and the most valuable cards. Use the binder filters/sorting (server-side `$match`/`$sort`). Click **Refresh prices**.
9. **Delete:** remove a card → refresh Atlas → the document is gone.

### Likely questions and short answers

- **Why save API data in MongoDB instead of returning it directly?** So the `/api` endpoints serve our own data, the app still works when the external API is slow or down (cache fallback), and we can join and aggregate it with the collection.
- **What does upsert mean?** Update the document if it exists, insert it if it doesn't. Searching the same card twice doesn't create duplicates.
- **How do you prevent duplicate binder entries?** A unique compound index on `cardId + variant + condition`. Adding the same combination increases `quantity` with `$inc` instead.
- **Where do the images come from?** The API returns image URLs. We store the URLs and the `<img>` tag loads them from the API's image server.
- **How does data get from App.vue to CardTile?** App passes `ownedCounts` to `CardSearch` as a prop. `CardSearch` passes each `card` to `CardTile` as a prop. `CardTile` emits `select` back up, and App opens the modal.
