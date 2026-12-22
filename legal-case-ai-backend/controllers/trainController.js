const { ingestDocument } = require("./documentController");
const { extractTextFromPdf } = require("../services/pdfService");

const trainPdf = async (req, res) => {
  try {
    const { userId, title } = req.body;
    const file = req.file;

    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    if (!file) {
      return res.status(400).json({ error: "PDF file is required (field name: file)" });
    }

    const { text, pages, characters } = await extractTextFromPdf(file.buffer);
    const docTitle = title || file.originalname.replace(/\.pdf$/i, "");

    const { document, chunkCount } = await ingestDocument(
      userId,
      docTitle,
      text,
      file.originalname
    );

    res.status(201).json({
      message: "PDF trained successfully",
      document,
      stats: {
        pages,
        characters,
        chunks: chunkCount,
      },
    });
  } catch (error) {
    console.error("Error training PDF:", error);

    const message = isRetryableEmbeddingError(error)
      ? "Gemini embedding service is temporarily unavailable. Please wait a moment and try again."
      : error.message || "Failed to train PDF";

    const status = error.statusCode || (isRetryableEmbeddingError(error) ? 503 : 500);
    res.status(status).json({ error: message });
  }
};

function isRetryableEmbeddingError(error) {
  const message = String(error?.message || "");
  return (
    message.includes("503") ||
    message.includes("Service Unavailable") ||
    message.includes("UNAVAILABLE")
  );
}

module.exports = { trainPdf };
