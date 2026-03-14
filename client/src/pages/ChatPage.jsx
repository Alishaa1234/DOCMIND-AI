import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Send, Plus, Trash2, MessageSquare, FileText,
  Sparkles, ChevronDown, Loader, BookOpen,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useChatStore } from "../store/chatStore.js";
import { useDocumentStore } from "../store/documentStore.js";
import { formatDistanceToNow } from "date-fns";
import toast from "react-hot-toast";

function CitationBadge({ citations }) {
  const [open, setOpen] = useState(false);
  if (!citations?.length) return null;
  return (
    <div className="mt-3">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 text-xs text-text-muted hover:text-brand transition-colors">
        <BookOpen size={11} />
        {citations.length} source{citations.length > 1 ? "s" : ""} cited
        <ChevronDown size={11} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2 animate-fade-in">
          {citations.map((c, i) => (
            <div key={i} className="bg-surface-tertiary border border-surface-border rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <FileText size={11} className="text-brand" />
                <span className="text-xs font-medium text-text-secondary">{c.documentName}</span>
                <span className="ml-auto text-xs text-text-muted font-mono">{Math.round(c.score * 100)}% match</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed line-clamp-3 italic">{c.chunkText}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Message({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"} animate-slide-up`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5
        ${isUser ? "bg-brand" : "bg-surface-tertiary border border-surface-border"}`}>
        {isUser ? <span className="text-white text-xs font-bold">U</span> : <Sparkles size={13} className="text-brand" />}
      </div>
      <div className={`max-w-[80%] flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}>
        <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed
          ${isUser ? "bg-brand text-white rounded-tr-sm" : "bg-surface-secondary border border-surface-border rounded-tl-sm"}`}>
          {isUser ? (
            <p>{msg.content}</p>
          ) : (
            <div className="prose-dark">
              {msg.content
                ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                : <span className="text-text-muted italic">Thinking...</span>}
            </div>
          )}
        </div>
        {!isUser && <CitationBadge citations={msg.citations} />}
      </div>
    </div>
  );
}

function NewChatModal({ documents, onConfirm, onClose }) {
  const [selected, setSelected] = useState([]);
  const ready = documents.filter(d => d.status === "ready");
  const toggle = (id) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="glass-card w-full max-w-md animate-slide-up shadow-2xl">
        <div className="px-6 py-5 border-b border-surface-border">
          <h2 className="font-display font-bold text-text-primary">New Chat Session</h2>
          <p className="text-text-muted text-sm mt-1">Select documents to chat about</p>
        </div>
        <div className="px-6 py-4 max-h-72 overflow-y-auto space-y-2">
          {ready.length === 0 ? (
            <p className="text-text-muted text-sm text-center py-8">No ready documents. Upload and process documents first.</p>
          ) : ready.map(doc => (
            <label key={doc._id} className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border transition-colors
              ${selected.includes(doc._id) ? "border-brand bg-brand/5" : "border-surface-border hover:bg-surface-tertiary"}`}>
              <input type="checkbox" className="hidden" checked={selected.includes(doc._id)} onChange={() => toggle(doc._id)} />
              <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors
                ${selected.includes(doc._id) ? "bg-brand border-brand" : "border-surface-border"}`}>
                {selected.includes(doc._id) && <div className="w-2 h-2 rounded-sm bg-white" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-text-primary truncate">{doc.name}</p>
                <p className="text-xs text-text-muted">{doc.fileType?.toUpperCase()} · {doc.chunkCount} chunks</p>
              </div>
            </label>
          ))}
        </div>
        <div className="px-6 py-4 border-t border-surface-border flex gap-3 justify-end">
          <button onClick={onClose} className="btn-ghost text-sm py-2 px-4">Cancel</button>
          <button onClick={() => selected.length && onConfirm(selected)} disabled={!selected.length} className="btn-primary text-sm py-2 px-4">
            Start Chat ({selected.length})
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const {
    sessions, currentSession, messages, isSending,
    fetchSessions, loadSession, sendMessage, createSession, deleteSession, clearCurrentSession,
  } = useChatStore();
  const { documents, fetchDocuments } = useDocumentStore();
  const [input, setInput] = useState("");
  const [showNewModal, setShowNewModal] = useState(false);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => { fetchSessions(); fetchDocuments(); }, []);
  useEffect(() => {
    if (sessionId) loadSession(sessionId);
    else clearCurrentSession();
  }, [sessionId]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isSending || !currentSession) return;
    const q = input.trim();
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    await sendMessage(currentSession._id, q);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleNewChat = async (docIds) => {
    setShowNewModal(false);
    const result = await createSession(docIds);
    if (result.success) navigate(`/chat/${result.session._id}`);
  };

  const handleDeleteSession = async (id) => {
    await deleteSession(id);
    if (id === sessionId) navigate("/chat");
    toast.success("Chat deleted");
  };

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-surface-border flex-col bg-surface-secondary">
        <div className="p-3 border-b border-surface-border">
          <button onClick={() => setShowNewModal(true)} className="btn-primary w-full text-sm py-2 flex items-center justify-center gap-2">
            <Plus size={14} /> New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
          {sessions.length === 0
            ? <p className="text-text-muted text-xs text-center py-8">No chats yet</p>
            : sessions.map(s => (
              <div key={s._id} onClick={() => navigate(`/chat/${s._id}`)}
                className={`group flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors
                  ${s._id === sessionId ? "bg-brand/10 border border-brand/20" : "hover:bg-surface-tertiary"}`}>
                <MessageSquare size={13} className={s._id === sessionId ? "text-brand" : "text-text-muted"} />
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium truncate ${s._id === sessionId ? "text-brand" : "text-text-secondary"}`}>{s.title}</p>
                  <p className="text-[10px] text-text-muted">{s.documentIds?.length} doc{s.documentIds?.length !== 1 ? "s" : ""}</p>
                </div>
                <button onClick={(e) => { e.stopPropagation(); handleDeleteSession(s._id); }}
                  className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-accent-rose transition-all">
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          }
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {currentSession ? (
          <>
            <div className="flex items-center gap-3 px-5 py-3.5 border-b border-surface-border bg-surface-secondary/50">
              <div className="w-8 h-8 rounded-lg bg-brand/10 flex items-center justify-center">
                <Sparkles size={14} className="text-brand" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-text-primary text-sm truncate">{currentSession.title}</h2>
                <p className="text-xs text-text-muted">{currentSession.documentIds?.length} document(s)</p>
              </div>
              <button onClick={() => setShowNewModal(true)} className="lg:hidden btn-ghost text-xs py-1.5 px-3 flex items-center gap-1.5 border border-surface-border">
                <Plus size={12} /> New
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
              {messages.length === 0 && (
                <div className="text-center py-16 animate-fade-in">
                  <div className="w-14 h-14 rounded-2xl bg-brand/10 flex items-center justify-center mx-auto mb-4">
                    <Sparkles size={22} className="text-brand" />
                  </div>
                  <h3 className="font-display font-semibold text-text-primary mb-2">Ask anything about your documents</h3>
                  <p className="text-text-muted text-sm max-w-sm mx-auto mb-6">
                    Powered by RAG — answers come directly from your uploaded files with source citations.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg mx-auto">
                    {["Summarize the main points", "What are the key conclusions?", "List important dates mentioned", "What methodology was used?"].map(q => (
                      <button key={q} onClick={() => setInput(q)}
                        className="text-left text-sm text-text-muted hover:text-text-primary bg-surface-secondary border border-surface-border hover:border-brand/40 rounded-xl px-4 py-3 transition-all">
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map(msg => <Message key={msg._id} msg={msg} />)}
              <div ref={bottomRef} />
            </div>

            <div className="px-5 py-4 border-t border-surface-border bg-surface-secondary/30">
              <div className="flex gap-3 items-end max-w-4xl mx-auto">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  className="input-field resize-none min-h-[46px] max-h-[160px] py-3 leading-relaxed flex-1"
                  placeholder="Ask a question about your documents..."
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
                  }}
                  onKeyDown={handleKeyDown}
                  disabled={isSending}
                />
                <button onClick={handleSend} disabled={!input.trim() || isSending}
                  className="btn-primary p-3 rounded-xl shrink-0 h-[46px] w-[46px] flex items-center justify-center">
                  {isSending ? <Loader size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>
              <p className="text-center text-xs text-text-muted mt-2">Answers based only on your uploaded documents</p>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 animate-fade-in">
            <div className="text-center max-w-sm">
              <div className="w-16 h-16 rounded-2xl bg-brand/10 flex items-center justify-center mx-auto mb-5">
                <MessageSquare size={26} className="text-brand" />
              </div>
              <h2 className="font-display text-xl font-bold text-text-primary mb-2">Start a conversation</h2>
              <p className="text-text-muted text-sm mb-6">Select a chat or create a new session to ask questions about your documents.</p>
              <button onClick={() => setShowNewModal(true)} className="btn-primary flex items-center gap-2 mx-auto">
                <Plus size={16} /> New Chat Session
              </button>
            </div>
          </div>
        )}
      </div>

      {showNewModal && <NewChatModal documents={documents} onConfirm={handleNewChat} onClose={() => setShowNewModal(false)} />}
    </div>
  );
}
