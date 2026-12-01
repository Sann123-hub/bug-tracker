const mongoose = require('mongoose');

// One document per sequence (only 'issue' today). $inc is atomic, so concurrent
// ticket creation cannot hand out the same key twice.
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model('Counter', counterSchema);
