import ChatSession from "../models/ChatSession.model.js";
import Document from "../models/Document.model.js";
import { queryRAGStream, queryRAG, summarizeDocument, extractInsights } from "../services/aiBridge.service.js";

// ─── Create Chat Session ──────────────────────────────────────────────────────
export const createSession = async (req, res, next) => {
  try {
    const { documentIds, title } = req.body;
    const documents = await Document.find({
      _id: { $in: documentIds },
      userId: req.user.id,
      status: "ready",
    });

    if (!documents.length) {
      return res.status(400).json({ message: "No valid ready documents provided" });
    }

    const session = await ChatSession.create({
      userId: req.user.id,
      documentIds: documents.map((d) => d._id),
      title: title || `Chat about ${documents[0].name}`,
    });

    res.status(201).json({ session });
  } catch (error) {
    next(error);
  }
};

// ─── Get All Sessions ─────────────────────────────────────────────────────────
export const getSessions = async (req, res, next) => {
  try {
    const sessions = await ChatSession.find({ userId: req.user.id, isActive: true })
      .populate("documentIds", "name fileType status")
      .sort({ updatedAt: -1 })
      .select("-messages")
      .limit(50);
    res.json({ sessions });
  } catch (error) { next(error); }
};

// ─── Get Single Session ───────────────────────────────────────────────────────
export const getSession = async (req, res, next) => {
  try {
    const session = await ChatSession.findOne({ _id: req.params.id, userId: req.user.id })
      .populate("documentIds", "name fileType status");
    if (!session) return res.status(404).json({ message: "Session not found" });
    res.json({ session });
  } catch (error) { next(error); }
};

// ─── Send Message ─────────────────────────────────────────────────────────────
export const sendMessage = async (req, res, next) => {
  try {
    const { sessionId, question, stream = true } = req.body;
    if (!question?.trim()) return res.status(400).json({ message: "Question is required" });

    const session = await ChatSession.findOne({ _id: sessionId, userId: req.user.id });
    if (!session) return res.status(404).json({ message: "Session not found" });

    const documents = await Document.find({
      _id: { $in: session.documentIds },
      status: "ready",
    });
    if (!documents.length) return res.status(400).json({ message: "No ready documents in session" });

    const namespaces = documents.map((d) => d.vectorNamespace);
    const docMap = Object.fromEntries(
      documents.map((d) => [d.vectorNamespace, { id: d._id.toString(), name: d.name }])
    );

    session.messages.push({ role: "user", content: question });

    if (stream) {
      // ── SSE Streaming ─────────────────────────────────────────────────────
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", process.env.CLIENT_URL || "*");

      let fullAnswer = "";
      let citations = [];

      await queryRAGStream({
        question,
        namespaces,
        docMap,
        onChunk: (chunk) => {
          fullAnswer += chunk;
          res.write(`data: ${JSON.stringify({ type: "chunk", content: chunk })}\n\n`);
        },
        onCitations: (c) => {
          citations = c;
          res.write(`data: ${JSON.stringify({ type: "citations", citations: c })}\n\n`);
        },
      });

      session.messages.push({ role: "assistant", content: fullAnswer, citations });
      if (session.messages.length === 2) {
        session.title = question.slice(0, 60) + (question.length > 60 ? "..." : "");
      }
      await session.save();

      res.write(`data: ${JSON.stringify({ type: "done", sessionId: session._id })}\n\n`);
      res.end();
    } else {
      // ── Non-streaming ─────────────────────────────────────────────────────
      const { answer, citations, tokens_used } = await queryRAG({ question, namespaces, docMap });
      session.messages.push({ role: "assistant", content: answer, citations, tokensUsed: tokens_used });
      session.totalTokens += tokens_used || 0;
      if (session.messages.length === 2) {
        session.title = question.slice(0, 60) + (question.length > 60 ? "..." : "");
      }
      await session.save();
      res.json({ answer, citations, session });
    }
  } catch (error) {
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: "error", message: error.message })}\n\n`);
      res.end();
    } else { next(error); }
  }
};

// ─── Delete Session ───────────────────────────────────────────────────────────
export const deleteSession = async (req, res, next) => {
  try {
    await ChatSession.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { isActive: false }
    );
    res.json({ message: "Session deleted" });
  } catch (error) { next(error); }
};

// ─── Summarize Document ───────────────────────────────────────────────────────
export const summarizeDocumentHandler = async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.documentId,
      userId: req.user.id,
      status: "ready",
    });
    if (!document) return res.status(404).json({ message: "Document not found or not ready" });
    if (document.summary) return res.json({ summary: document.summary, cached: true });

    const summary = await summarizeDocument(document.vectorNamespace, document.name);
    await Document.findByIdAndUpdate(req.params.documentId, { summary });
    res.json({ summary, cached: false });
  } catch (error) { next(error); }
};

// ─── Key Insights ─────────────────────────────────────────────────────────────
export const getKeyInsights = async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.documentId,
      userId: req.user.id,
      status: "ready",
    });
    if (!document) return res.status(404).json({ message: "Document not found or not ready" });
    if (document.keyInsights?.length) return res.json({ keyInsights: document.keyInsights, cached: true });

    const keyInsights = await extractInsights(document.vectorNamespace);
    await Document.findByIdAndUpdate(req.params.documentId, { keyInsights });
    res.json({ keyInsights, cached: false });
  } catch (error) { next(error); }
};
