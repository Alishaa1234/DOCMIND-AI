import path from "path";
import Document from "../models/Document.model.js";
import { ingestDocument } from "./aiBridge.service.js";

export const processDocument = async (documentId, filePath, fileType, vectorNamespace, userId) => {
  try {
    await Document.findByIdAndUpdate(documentId, { status: "processing" });
    console.log(`🐍 Sending document ${documentId} to Python AI service...`);

    // Convert to absolute path so Python can find the file
    const absoluteFilePath = path.resolve(filePath);
    console.log(`📁 File path: ${absoluteFilePath}`);

    const result = await ingestDocument({
      documentId: documentId.toString(),
      namespace: vectorNamespace,
      filePath: absoluteFilePath,
      fileType,
      userId: userId.toString(),
    });

    await Document.findByIdAndUpdate(documentId, {
      status: "ready",
      chunkCount: result.chunk_count,
      wordCount:  result.word_count,
      pageCount:  result.page_count,
    });

    console.log(`✅ Document ${documentId} ready: ${result.chunk_count} chunks`);
  } catch (error) {
    console.error(`❌ Document processing failed for ${documentId}:`, error.message);
    await Document.findByIdAndUpdate(documentId, {
      status: "error",
      processingError: error.message,
    });
    throw error;
  }
};
