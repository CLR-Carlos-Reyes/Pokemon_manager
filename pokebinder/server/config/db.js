const mongoose = require('mongoose');

// Connects to MongoDB using the connection string in MONGODB_URI.
// Called once when the server starts (see index.js).
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and add your Atlas connection string.');
  }

  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host} / database "${mongoose.connection.name}"`);
}

module.exports = connectDB;
