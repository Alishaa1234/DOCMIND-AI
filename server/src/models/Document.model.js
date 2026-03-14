import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
    },
    fileType: {
      type: String,
      required: true,
      enum: ["pdf", "docx", "txt"],
    },
    fileSize: {
      type: Number,
      required: true,
    },
    filePath: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["uploading", "processing", "ready", "error"],
      default: "uploading",
    },
    processingError: {
      type: String,
      default: null,
    },
    // RAG metadata
    chunkCount: {
      type: Number,
      default: 0,
    },
    vectorNamespace: {
      type: String,
      required: true,
    },
    // Document analysis
    summary: {
      type: String,
      default: null,
    },
    keyInsights: {
      type: [String],
      default: [],
    },
    wordCount: {
      type: Number,
      default: 0,
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    // Preview text
    previewText: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// Index for efficient queries
documentSchema.index({ userId: 1, status: 1 });
documentSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Document", documentSchema);
