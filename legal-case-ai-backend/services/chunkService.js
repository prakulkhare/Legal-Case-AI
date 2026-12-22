function chunkText(text, chunkSize = 800, overlap = 100) {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    const end = Math.min(start + chunkSize, normalized.length);
    chunks.push(normalized.slice(start, end));
    if (end === normalized.length) break;
    start += chunkSize - overlap;
  }

  return chunks;
}

module.exports = { chunkText };
