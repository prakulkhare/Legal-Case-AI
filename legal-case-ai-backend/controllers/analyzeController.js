const { GoogleGenerativeAI } = require("@google/generative-ai");
const { embedQuery } = require("../services/embeddingService");
const { searchSimilarChunks } = require("../services/vectorStore");
const { assertCanUse, recordUsage } = require("../services/billingService");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const analyzeCase = async (req, res) => {
  try {
    const { caseText, userId } = req.body;

    if (!caseText) {
      return res.status(400).json({ error: "caseText is required" });
    }

    if (userId) {
      await assertCanUse(userId, "analyses");
    }

    let context = "";
    let sources = [];

    if (userId) {
      const queryEmbedding = await embedQuery(caseText);
      const relevantChunks = await searchSimilarChunks(queryEmbedding, userId, 5);

      if (relevantChunks.length) {
        context = relevantChunks
          .map((chunk, i) => `[Source ${i + 1}: ${chunk.source}]\n${chunk.text}`)
          .join("\n\n");

        sources = relevantChunks.map((chunk) => ({
          source: chunk.source,
          excerpt: chunk.text.slice(0, 200) + (chunk.text.length > 200 ? "..." : ""),
          score: Math.round(chunk.score * 100) / 100,
        }));
      }
    }

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const prompt = `
    Avoid Markdown formatting and asterisks (*).
    Use them only if absolutely necessary for clarity, and keep usage minimal.
    Prefer plain text paragraphs.
    You are a legal AI assistant. Analyze the following case and provide:
    1. Summary of the case
    2. Relevant laws that may apply
    3. Possible outcomes
    ${context ? "Use the REFERENCE DOCUMENTS below when they are relevant. Cite sources when possible." : ""}

    ${context ? `REFERENCE DOCUMENTS:\n${context}\n` : ""}
    Case: ${caseText}
    `;

    const result = await model.generateContent(prompt);

    if (userId) await recordUsage(userId, "analyses");

    res.json({ analysis: result.response.text(), sources });
  } catch (error) {
    console.error("Error analyzing case:", error);

    const message =
      error?.statusText ||
      error?.message ||
      "Internal Server Error while calling Gemini API";

    res.status(error.statusCode || 500).json({ error: message });
  }
};

module.exports = { analyzeCase };
