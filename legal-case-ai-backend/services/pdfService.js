const pdfParse = require("pdf-parse");

async function extractTextFromPdf(buffer) {
  const parsed = await pdfParse(buffer);

  if (!parsed.text?.trim()) {
    throw new Error("PDF contains no extractable text");
  }

  return {
    text: parsed.text,
    pages: parsed.numpages,
    characters: parsed.text.length,
  };
}

module.exports = { extractTextFromPdf };
