import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText, MessageSquare, Upload, TrendingUp,
  Clock, ChevronRight, Sparkles, Database,
} from "lucide-react";
import { useAuthStore } from "../store/authStore.js";
import { useDocumentStore } from "../store/documentStore.js";
import { useChatStore } from "../store/chatStore.js";
import { formatDistanceToNow } from "date-fns";

const StatCard = ({ icon: Icon, label, value, sub, color }) => (
  <div className="glass-card p-5 flex items-start gap-4 hover:border-surface-tertiary transition-colors">
    <div className={`p-2.5 rounded-lg ${color}`}>
      <Icon size={18} className="text-white" />
    </div>
    <div>
      <p className="text-text-muted text-sm">{label}</p>
      <p className="text-2xl font-display font-bold text-text-primary mt-0.5">{value}</p>
      {sub && <p className="text-xs text-text-muted mt-1">{sub}</p>}
    </div>
  </div>
);

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const statusColors = {
  ready: "bg-accent-teal/10 text-accent-teal border-accent-teal/20",
  processing: "bg-accent-amber/10 text-accent-amber border-accent-amber/20",
  error: "bg-accent-rose/10 text-accent-rose border-accent-rose/20",
  uploading: "bg-brand/10 text-brand border-brand/20",
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { documents, fetchDocuments } = useDocumentStore();
  const { sessions, fetchSessions } = useChatStore();

  useEffect(() => {
    fetchDocuments();
    fetchSessions();
  }, []);

  const readyDocs = documents.filter((d) => d.status === "ready");
  const recentDocs = documents.slice(0, 4);
  const recentSessions = sessions.slice(0, 3);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8 animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Good {getGreeting()},{" "}
            <span className="text-brand">{user?.name?.split(" ")[0]}</span>
          </h1>
          <p className="text-text-muted mt-1">
            {readyDocs.length > 0
              ? `${readyDocs.length} document${readyDocs.length > 1 ? "s" : ""} ready for research`
              : "Upload your first document to get started"}
          </p>
        </div>
        <button onClick={() => navigate("/documents")} className="btn-primary hidden sm:flex items-center gap-2">
          <Upload size={15} /> Upload Document
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={FileText} label="Total Documents" value={documents.length} sub={`${readyDocs.length} ready`} color="bg-brand" />
        <StatCard icon={MessageSquare} label="Chat Sessions" value={sessions.length} sub="conversations" color="bg-accent-teal/80" />
        <StatCard icon={Database} label="Storage Used" value={formatBytes(user?.storageUsed)} sub="of your documents" color="bg-accent-purple/80" />
        <StatCard icon={TrendingUp} label="Chunks Indexed" value={documents.reduce((a, d) => a + (d.chunkCount || 0), 0)} sub="vector embeddings" color="bg-accent-amber/80" />
      </div>

      {readyDocs.length > 0 && sessions.length === 0 && (
        <div className="glass-card p-5 border-brand/30 bg-brand/5 flex items-center gap-4 cursor-pointer hover:border-brand/50 transition-colors" onClick={() => navigate("/chat")}>
          <div className="w-10 h-10 rounded-xl bg-brand/20 flex items-center justify-center shrink-0">
            <Sparkles size={18} className="text-brand" />
          </div>
          <div className="flex-1">
            <p className="text-text-primary font-medium">Start your first AI chat</p>
            <p className="text-text-muted text-sm">Ask questions about your {readyDocs.length} uploaded document{readyDocs.length > 1 ? "s" : ""}</p>
          </div>
          <ChevronRight size={18} className="text-brand shrink-0" />
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border">
            <h2 className="font-display font-semibold text-text-primary flex items-center gap-2">
              <FileText size={16} className="text-brand" /> Recent Documents
            </h2>
            <button onClick={() => navigate("/documents")} className="text-xs text-brand hover:underline flex items-center gap-1">
              View all <ChevronRight size={13} />
            </button>
          </div>
          <div className="divide-y divide-surface-border">
            {recentDocs.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <FileText size={28} className="text-text-muted mx-auto mb-2 opacity-50" />
                <p className="text-text-muted text-sm">No documents yet</p>
                <button onClick={() => navigate("/documents")} className="text-brand text-sm hover:underline mt-2">Upload your first document</button>
              </div>
            ) : (
              recentDocs.map((doc) => (
                <div key={doc._id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-tertiary/50 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-surface-tertiary flex items-center justify-center shrink-0">
                    <span className="text-xs font-mono font-bold text-text-muted uppercase">{doc.fileType}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{doc.name}</p>
                    <p className="text-xs text-text-muted">{formatDistanceToNow(new Date(doc.createdAt), { addSuffix: true })}</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColors[doc.status] || statusColors.processing}`}>{doc.status}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border">
            <h2 className="font-display font-semibold text-text-primary flex items-center gap-2">
              <MessageSquare size={16} className="text-accent-teal" /> Recent Chats
            </h2>
            <button onClick={() => navigate("/chat")} className="text-xs text-brand hover:underline flex items-center gap-1">
              View all <ChevronRight size={13} />
            </button>
          </div>
          <div className="divide-y divide-surface-border">
            {recentSessions.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <MessageSquare size={28} className="text-text-muted mx-auto mb-2 opacity-50" />
                <p className="text-text-muted text-sm">No chat sessions yet</p>
                {readyDocs.length > 0 && (
                  <button onClick={() => navigate("/chat")} className="text-brand text-sm hover:underline mt-2">Start a conversation</button>
                )}
              </div>
            ) : (
              recentSessions.map((session) => (
                <div key={session._id} className="flex items-start gap-3 px-5 py-3.5 hover:bg-surface-tertiary/50 transition-colors cursor-pointer" onClick={() => navigate(`/chat/${session._id}`)}>
                  <div className="w-8 h-8 rounded-full bg-accent-teal/10 flex items-center justify-center shrink-0 mt-0.5">
                    <MessageSquare size={13} className="text-accent-teal" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{session.title}</p>
                    <p className="text-xs text-text-muted flex items-center gap-1 mt-0.5">
                      <Clock size={11} /> {formatDistanceToNow(new Date(session.updatedAt), { addSuffix: true })}
                    </p>
                  </div>
                  <ChevronRight size={14} className="text-text-muted shrink-0 mt-1" />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
