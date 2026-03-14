import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { uploadMiddleware } from "../middleware/upload.middleware.js";
import {
  uploadDocument,
  getDocuments,
  getDocument,
  deleteDocument,
  getDocumentStatus,
} from "../controllers/document.controller.js";

const router = Router();

router.use(authenticate);

router.post("/upload", uploadMiddleware.single("file"), uploadDocument);
router.get("/", getDocuments);
router.get("/:id", getDocument);
router.get("/:id/status", getDocumentStatus);
router.delete("/:id", deleteDocument);

export default router;
