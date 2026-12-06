// Express 4 doesn't catch errors thrown inside async route handlers.
// Wrapping a handler with this sends any error to the error middleware in index.js.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
