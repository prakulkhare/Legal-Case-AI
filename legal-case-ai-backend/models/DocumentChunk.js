const mongoose = require("mongoose");

const documentChunkSchema = new mongoose.Schema({
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Document",
    required: true,
    index: true,
  },
  userId: {
    type: String,
    required: true,
    index: true,
  },
  text: {
    type: String,
    required: true,
  },
  embedding: {
    type: [Number],
    required: true,
  },
  chunkIndex: {
    type: Number,
    required: true,
  },
  source: {
    type: String,
    default: "",
  },
});

module.exports = mongoose.model("DocumentChunk", documentChunkSchema);
