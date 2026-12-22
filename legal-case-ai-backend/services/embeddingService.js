const { GoogleGenerativeAI, TaskType } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const embeddingModel = genAI.getGenerativeModel({ model: "gemini-embedding-001" });

const BATCH_SIZE = 5;
const MAX_RETRIES = 5;
const INITIAL_DELAY_MS = 1500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(error) {
  const status = error?.status || error?.statusCode;
  const message = String(error?.message || "");

  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    message.includes("503") ||
    message.includes("429") ||
    message.includes("500") ||
    message.includes("502") ||
    message.includes("Service Unavailable") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("UNAVAILABLE")
  );
}

async function withRetry(fn, label = "embedding") {
  let lastError;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (!isRetryableError(error) || attempt === MAX_RETRIES - 1) {
        throw error;
      }

      const delay = INITIAL_DELAY_MS * Math.pow(2, attempt);
      console.warn(
        `${label} failed (attempt ${attempt + 1}/${MAX_RETRIES}), retrying in ${delay}ms...`
      );
      await sleep(delay);
    }
  }

  throw lastError;
}

async function embedText(text, taskType = TaskType.RETRIEVAL_DOCUMENT) {
  return withRetry(async () => {
    const result = await embeddingModel.embedContent({
      content: { role: "user", parts: [{ text }] },
      taskType,
    });
    return result.embedding.values;
  }, "Single embed");
}

async function embedDocument(text) {
  return embedText(text, TaskType.RETRIEVAL_DOCUMENT);
}

async function embedQuery(text) {
  return embedText(text, TaskType.RETRIEVAL_QUERY);
}

async function embedTexts(texts) {
  const embeddings = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);

    const batchEmbeddings = await withRetry(async () => {
      const result = await embeddingModel.batchEmbedContents({
        requests: batch.map((text) => ({
          content: { role: "user", parts: [{ text }] },
          taskType: TaskType.RETRIEVAL_DOCUMENT,
        })),
      });
      return result.embeddings.map((embedding) => embedding.values);
    }, `Batch embed ${i / BATCH_SIZE + 1}`);

    embeddings.push(...batchEmbeddings);

    if (i + BATCH_SIZE < texts.length) {
      await sleep(400);
    }
  }

  return embeddings;
}

module.exports = { embedText, embedDocument, embedQuery, embedTexts };
