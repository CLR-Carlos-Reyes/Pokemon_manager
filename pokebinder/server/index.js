require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const cardRoutes = require('./routes/cards');
const collectionRoutes = require('./routes/collection');

const app = express();

// --- Middleware -------------------------------------------------------------
// CORS lets the Vue app (on a different URL) call this API.
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // allow tools with no origin (curl, Postman, browser address bar) and listed origins
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
  })
);
app.use(express.json()); // parse JSON request bodies into req.body

// --- Routes -----------------------------------------------------------------
app.get('/', (req, res) => {
  res.json({ name: 'PokéBinder API', docs: 'See /api for the list of endpoints.' });
});

app.get('/api', (req, res) => {
  res.json({
    name: 'PokéBinder API',
    endpoints: {
      'GET /api/health': 'Server and database status',
      'GET /api/cards/search?q=charizard': 'Search the TCGdex API, save results to MongoDB, return them',
      'GET /api/cards': 'Cards stored in MongoDB',
      'GET /api/cards/:cardId': 'One stored card, e.g. /api/cards/base1-4',
      'GET /api/collection?sort=value&set=&rarity=&type=': 'Cards in the binder with prices',
      'GET /api/collection/stats': 'Collection value dashboard (aggregation)',
      'POST /api/collection': 'Add a card { cardId, quantity, condition, variant, notes }',
      'PUT /api/collection/:id': 'Update quantity / condition / variant / notes',
      'DELETE /api/collection/:id': 'Remove a card from the binder',
      'POST /api/collection/refresh-prices': 'Re-download prices for owned cards',
    },
  });
});

app.get('/api/health', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.json({ status: 'ok', database: states[mongoose.connection.readyState] || 'unknown' });
});

app.use('/api/cards', cardRoutes);
app.use('/api/collection', collectionRoutes);

// 404 for unknown API routes
app.use('/api', (req, res) => res.status(404).json({ message: `No route for ${req.method} ${req.originalUrl}` }));

// --- Error handler ----------------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.code === 11000) {
    return res.status(409).json({ message: 'You already have this card with that printing and condition. Edit that entry instead.' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ message: err.message });
  }
  console.error(err);
  res.status(500).json({ message: err.message || 'Server error' });
});

// --- Start ------------------------------------------------------------------
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`PokéBinder API listening on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
