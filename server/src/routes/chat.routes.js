import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import {
  createSession,
  getSessions,
  getSession,
  sendMessage,
  deleteSession,
  summarizeDocumentHandler,
  getKeyInsights,
} from "../controllers/chat.controller.js";

const router = Router();

router.use(authenticate);

router.post("/sessions", createSession);
router.get("/sessions", getSessions);
router.get("/sessions/:id", getSession);
router.delete("/sessions/:id", deleteSession);
router.post("/message", sendMessage);
router.get("/summarize/:documentId", summarizeDocumentHandler);
router.get("/insights/:documentId", getKeyInsights);

export default router;
