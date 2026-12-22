const express = require("express");
const multer = require("multer");
const router = express.Router();
const { trainPdf } = require("../controllers/trainController");
const { handleMulterError } = require("../middleware/uploadMiddleware");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are supported"));
    }
  },
});

router.post("/pdf", handleMulterError(upload.single("file")), trainPdf);

module.exports = router;
