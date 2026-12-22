const express = require("express");
const multer = require("multer");
const router = express.Router();
const {
  ingestText,
  uploadFile,
  getDocuments,
  deleteDocument,
} = require("../controllers/documentController");
const { handleMulterError } = require("../middleware/uploadMiddleware");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["text/plain", "application/pdf"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only .txt and .pdf files are supported"));
    }
  },
});

router.post("/ingest", ingestText);
router.post("/upload", handleMulterError(upload.single("file")), uploadFile);
router.get("/", getDocuments);
router.delete("/:id", deleteDocument);

module.exports = router;
