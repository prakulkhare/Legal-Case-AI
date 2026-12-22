const { GoogleGenerativeAI } = require("@google/generative-ai");
const { embedQuery } = require("../services/embeddingService");
const { searchSimilarChunks } = require("../services/vectorStore");
const { assertCanUse, recordUsage } = require("../services/billingService");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const chat = async (req, res) => {
  try {
    const { userId, message, history = [] } = req.body;

    if (!userId || !message) {
      return res.status(400).json({ error: "userId and message are required" });
    }

    await assertCanUse(userId, "chats");

    const queryEmbedding = await embedQuery(message);
    const relevantChunks = await searchSimilarChunks(queryEmbedding, userId, 5);

    const context = relevantChunks.length
      ? relevantChunks
          .map((chunk, i) => `[Source ${i + 1}: ${chunk.source}]\n${chunk.text}`)
          .join("\n\n")
      : "No relevant documents found in your knowledge base.";

    const historyText = history
      .slice(-6)
      .map((msg) => `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}`)
      .join("\n");

    const prompt = `
You are a helpful legal document assistant. Answer questions using the REFERENCE DOCUMENTS below.
If the documents do not contain enough information, say so clearly and answer based on general knowledge only when appropriate.
Cite which source(s) you used when possible. Keep answers clear and concise.
Avoid heavy Markdown formatting.

REFERENCE DOCUMENTS:
${context}

${historyText ? `CONVERSATION HISTORY:\n${historyText}\n` : ""}
User: ${message}
Assistant:`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent(prompt);
    const reply = result.response.text();

    const sources = relevantChunks.map((chunk) => ({
      source: chunk.source,
      excerpt: chunk.text.slice(0, 200) + (chunk.text.length > 200 ? "..." : ""),
      score: Math.round(chunk.score * 100) / 100,
    }));

    await recordUsage(userId, "chats");

    res.json({ reply, sources });
  } catch (error) {
    console.error("Error in chat:", error);
    const message =
      error?.statusText || error?.message || "Failed to generate chat response";
    res.status(error.statusCode || 500).json({ error: message });
  }
};

module.exports = { chat };
