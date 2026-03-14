import path from "path";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import Document from "../models/Document.model.js";
import User from "../models/User.model.js";
import { processDocument } from "../services/documentProcessor.service.js";

import { deleteDocumentVectors } from "../services/aiBridge.service.js";
// ─── Upload Document ──────────────────────────────────────────────────────────
export const uploadDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const { originalname, mimetype, size, path: filePath } = req.file;
    const ext = path.extname(originalname).toLowerCase().slice(1);

    if (!["pdf", "docx", "txt"].includes(ext)) {
      fs.unlinkSync(filePath);
      return res
        .status(400)
        .json({ message: "Only PDF, DOCX, and TXT files are supported" });
    }

    const vectorNamespace = `doc${uuidv4().replace(/-/g, "").slice(0, 40)}`;

    // Create document record
    const document = await Document.create({
      userId: req.user.id,
      name: path.basename(originalname, path.extname(originalname)),
      originalName: originalname,
      fileType: ext,
      fileSize: size,
      filePath,
      vectorNamespace,
      status: "processing",
    });

    // Update user stats
    await User.findByIdAndUpdate(req.user.id, {
      $inc: { storageUsed: size, documentCount: 1 },
    });

    // Process document asynchronously (don't await - return immediately)
    processDocument(document._id, filePath, ext, vectorNamespace, req.user.id)
      .then(() => console.log(`✅ Document ${document._id} processed`))
      .catch((err) =>
        console.error(`❌ Document ${document._id} processing failed:`, err)
      );

    res.status(202).json({
      message: "Document uploaded. Processing started.",
      document,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get All Documents ────────────────────────────────────────────────────────
export const getDocuments = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const filter = { userId: req.user.id };
    if (status) filter.status = status;

    const documents = await Document.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .select("-filePath");

    const total = await Document.countDocuments(filter);

    res.json({
      documents,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Single Document ──────────────────────────────────────────────────────
export const getDocument = async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.user.id,
    }).select("-filePath");

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    res.json({ document });
  } catch (error) {
    next(error);
  }
};

export const deleteDocument = async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    // Try to delete vectors - non critical if it fails
    try {
      await deleteDocumentVectors(document.vectorNamespace);
    } catch (err) {
      console.warn("Vector deletion failed:", err.message);
    }

    // Delete file from disk
    if (fs.existsSync(document.filePath)) {
      fs.unlinkSync(document.filePath);
    }

    // Update user stats
    await User.findByIdAndUpdate(req.user.id, {
      $inc: {
        storageUsed: -document.fileSize,
        documentCount: -1,
      },
    });

    await document.deleteOne();
    res.json({ message: "Document deleted successfully" });
  } catch (error) {
    next(error);
  }
};

// ─── Get Document Status ──────────────────────────────────────────────────────
export const getDocumentStatus = async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.user.id,
    }).select("status processingError chunkCount");

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    res.json({ status: document.status, error: document.processingError, chunkCount: document.chunkCount });
  } catch (error) {
    next(error);
  }
};
