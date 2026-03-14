import { create } from "zustand";
import api from "../services/api.js";
import toast from "react-hot-toast";

export const useDocumentStore = create((set, get) => ({
  documents: [],
  isLoading: false,
  isUploading: false,
  uploadProgress: 0,
  selectedDocumentIds: [],

  fetchDocuments: async () => {
    set({ isLoading: true });
    try {
      const { data } = await api.get("/documents");
      set({ documents: data.documents, isLoading: false });
    } catch (err) {
      set({ isLoading: false });
      toast.error("Failed to load documents");
    }
  },

  uploadDocument: async (file, onProgress) => {
    const formData = new FormData();
    formData.append("file", file);

    set({ isUploading: true, uploadProgress: 0 });
    try {
      const { data } = await api.post("/documents/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          const pct = Math.round((e.loaded * 100) / e.total);
          set({ uploadProgress: pct });
          onProgress?.(pct);
        },
      });

      set((state) => ({
        documents: [data.document, ...state.documents],
        isUploading: false,
        uploadProgress: 0,
      }));

      // Poll for processing status
      get().pollDocumentStatus(data.document._id);
      return { success: true, document: data.document };
    } catch (err) {
      set({ isUploading: false, uploadProgress: 0 });
      return { success: false, message: err.response?.data?.message || "Upload failed" };
    }
  },

  pollDocumentStatus: async (documentId) => {
    const poll = async () => {
      try {
        const { data } = await api.get(`/documents/${documentId}/status`);
        set((state) => ({
          documents: state.documents.map((d) =>
            d._id === documentId
              ? { ...d, status: data.status, chunkCount: data.chunkCount }
              : d
          ),
        }));
        if (data.status === "processing" || data.status === "uploading") {
          setTimeout(poll, 3000);
        } else if (data.status === "ready") {
          toast.success("Document processed successfully!");
          // Refresh to get full data
          const { data: docData } = await api.get(`/documents/${documentId}`);
          set((state) => ({
            documents: state.documents.map((d) =>
              d._id === documentId ? docData.document : d
            ),
          }));
        }
      } catch (err) {
        console.warn("Status poll failed:", err.message);
      }
    };
    setTimeout(poll, 2000);
  },

  deleteDocument: async (documentId) => {
    try {
      await api.delete(`/documents/${documentId}`);
      set((state) => ({
        documents: state.documents.filter((d) => d._id !== documentId),
        selectedDocumentIds: state.selectedDocumentIds.filter((id) => id !== documentId),
      }));
      toast.success("Document deleted");
      return true;
    } catch {
      toast.error("Failed to delete document");
      return false;
    }
  },

  toggleSelectDocument: (documentId) => {
    set((state) => ({
      selectedDocumentIds: state.selectedDocumentIds.includes(documentId)
        ? state.selectedDocumentIds.filter((id) => id !== documentId)
        : [...state.selectedDocumentIds, documentId],
    }));
  },

  clearSelection: () => set({ selectedDocumentIds: [] }),
}));
