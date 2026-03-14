import { create } from "zustand";
import api from "../services/api.js";
import toast from "react-hot-toast";

export const useChatStore = create((set, get) => ({
  sessions: [],
  currentSession: null,
  messages: [],
  isLoading: false,
  isSending: false,
  streamingMessage: "",

  fetchSessions: async () => {
    set({ isLoading: true });
    try {
      const { data } = await api.get("/chat/sessions");
      set({ sessions: data.sessions, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  createSession: async (documentIds, title) => {
    try {
      const { data } = await api.post("/chat/sessions", { documentIds, title });
      set((state) => ({ sessions: [data.session, ...state.sessions] }));
      return { success: true, session: data.session };
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create chat session");
      return { success: false };
    }
  },

  loadSession: async (sessionId) => {
    set({ isLoading: true });
    try {
      const { data } = await api.get(`/chat/sessions/${sessionId}`);
      set({
        currentSession: data.session,
        messages: data.session.messages || [],
        isLoading: false,
      });
    } catch {
      set({ isLoading: false });
      toast.error("Failed to load chat session");
    }
  },

  sendMessage: async (sessionId, question) => {
    if (!question.trim()) return;

    // Optimistically add user message
    const userMsg = {
      _id: `temp_${Date.now()}`,
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      messages: [...state.messages, userMsg],
      isSending: true,
      streamingMessage: "",
    }));

    // Add placeholder for assistant
    const placeholderId = `stream_${Date.now()}`;
    set((state) => ({
      messages: [
        ...state.messages,
        { _id: placeholderId, role: "assistant", content: "", citations: [], streaming: true },
      ],
    }));

    try {
      const response = await fetch("/api/chat/message", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("auth-token") || get().getToken()}`,
        },
        body: JSON.stringify({ sessionId, question, stream: true }),
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";
      let citations = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const lines = decoder.decode(value).split("\n");
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.type === "chunk") {
              fullContent += parsed.content;
              set((state) => ({
                messages: state.messages.map((m) =>
                  m._id === placeholderId ? { ...m, content: fullContent } : m
                ),
              }));
            } else if (parsed.type === "citations") {
              citations = parsed.citations;
              set((state) => ({
                messages: state.messages.map((m) =>
                  m._id === placeholderId ? { ...m, citations } : m
                ),
              }));
            } else if (parsed.type === "done") {
              set((state) => ({
                messages: state.messages.map((m) =>
                  m._id === placeholderId ? { ...m, streaming: false } : m
                ),
              }));
            }
          } catch {}
        }
      }

      set({ isSending: false });
    } catch (err) {
      set((state) => ({
        messages: state.messages.filter((m) => m._id !== placeholderId),
        isSending: false,
      }));
      toast.error("Failed to send message");
    }
  },

  getToken: () => {
    const stored = JSON.parse(localStorage.getItem("auth-storage") || "{}");
    return stored?.state?.token || "";
  },

  deleteSession: async (sessionId) => {
    await api.delete(`/chat/sessions/${sessionId}`);
    set((state) => ({
      sessions: state.sessions.filter((s) => s._id !== sessionId),
      currentSession:
        state.currentSession?._id === sessionId ? null : state.currentSession,
    }));
  },

  clearCurrentSession: () =>
    set({ currentSession: null, messages: [], streamingMessage: "" }),
}));
