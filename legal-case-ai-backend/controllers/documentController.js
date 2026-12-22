const Document = require("../models/Document");
const DocumentChunk = require("../models/DocumentChunk");
const { chunkText } = require("../services/chunkService");
const { embedTexts } = require("../services/embeddingService");
const { assertCanUse } = require("../services/billingService");
const { extractTextFromPdf } = require("../services/pdfService");

async function ingestDocument(userId, title, text, filename = "") {
  await assertCanUse(userId, "documents");

  const chunks = chunkText(text);
  if (!chunks.length) {
    throw new Error("Document has no readable text content");
  }

  const embeddings = await embedTexts(chunks);

  const document = await Document.create({
    userId,
    title,
    filename,
    chunkCount: chunks.length,
  });

  const chunkDocs = chunks.map((chunk, index) => ({
    documentId: document._id,
    userId,
    text: chunk,
    embedding: embeddings[index],
    chunkIndex: index,
    source: title,
  }));

  await DocumentChunk.insertMany(chunkDocs);

  return { document, chunkCount: chunks.length };
}

const ingestText = async (req, res) => {
  try {
    const { userId, title, text } = req.body;

    if (!userId || !title || !text) {
      return res.status(400).json({ error: "userId, title, and text are required" });
    }

    const { document } = await ingestDocument(userId, title, text);
    res.status(201).json(document);
  } catch (error) {
    console.error("Error ingesting document:", error);
    res.status(error.statusCode || 500).json({ error: error.message || "Failed to ingest document" });
  }
};

const uploadFile = async (req, res) => {
  try {
    const { userId, title } = req.body;
    const file = req.file;

    if (!userId || !file) {
      return res.status(400).json({ error: "userId and file are required" });
    }

    let text = "";

    if (file.mimetype === "application/pdf") {
      const { extractTextFromPdf } = require("../services/pdfService");
      const parsed = await extractTextFromPdf(file.buffer);
      text = parsed.text;
    } else {
      text = file.buffer.toString("utf-8");
    }

    const docTitle = title || file.originalname;
    const { document } = await ingestDocument(userId, docTitle, text, file.originalname);
    res.status(201).json(document);
  } catch (error) {
    console.error("Error uploading document:", error);
    res.status(error.statusCode || 500).json({ error: error.message || "Failed to upload document" });
  }
};

const getDocuments = async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    const documents = await Document.find({ userId }).sort({ createdAt: -1 });
    res.json(documents);
  } catch (error) {
    console.error("Error fetching documents:", error);
    res.status(500).json({ error: "Failed to fetch documents" });
  }
};

const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.query;

    const document = await Document.findById(id);
    if (!document) {
      return res.status(404).json({ error: "Document not found" });
    }

    if (userId && document.userId !== userId) {
      return res.status(403).json({ error: "Not authorized to delete this document" });
    }

    await DocumentChunk.deleteMany({ documentId: id });
    await Document.findByIdAndDelete(id);

    res.json({ message: "Document deleted successfully" });
  } catch (error) {
    console.error("Error deleting document:", error);
    res.status(500).json({ error: "Failed to delete document" });
  }
};

module.exports = {
  ingestDocument,
  ingestText,
  uploadFile,
  getDocuments,
  deleteDocument,
};
