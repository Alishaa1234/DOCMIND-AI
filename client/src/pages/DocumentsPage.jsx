import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import {
  Upload, FileText, Trash2, MessageSquare, Loader2,
  CheckCircle2, AlertCircle, Clock, Lightbulb, BookOpen,
  ChevronDown, ChevronUp,
} from "lucide-react";
import { useDocumentStore } from "../store/documentStore.js";
import { useChatStore } from "../store/chatStore.js";
import { formatDistanceToNow } from "date-fns";
import toast from "react-hot-toast";
import api from "../services/api.js";

const statusConfig = {
  ready:      { icon: CheckCircle2, color: "text-accent-teal",  bg: "bg-accent-teal/10 border-accent-teal/20",   label: "Ready" },
  processing: { icon: Loader2,      color: "text-accent-amber", bg: "bg-accent-amber/10 border-accent-amber/20", label: "Processing" },
  uploading:  { icon: Clock,        color: "text-brand",        bg: "bg-brand/10 border-brand/20",               label: "Uploading" },
  error:      { icon: AlertCircle,  color: "text-accent-rose",  bg: "bg-accent-rose/10 border-accent-rose/20",   label: "Error" },
};

const formatBytes = (b) => {
  if (!b) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b/1024).toFixed(1)} KB`;
  return `${(b/1048576).toFixed(1)} MB`;
};

function DocumentCard({ doc, onDelete, onChat }) {
  const cfg = statusConfig[doc.status] || statusConfig.processing;
  const StatusIcon = cfg.icon;
  const [expanded, setExpanded] = useState(false);
  const [summary, setSummary] = useState(null);
  const [insights, setInsights] = useState([]);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  const loadAnalysis = async () => {
    if (expanded) { setExpanded(false); return; }
    setExpanded(true);
    if (summary) return;
    setLoadingAnalysis(true);
    try {
      const [s, ins] = await Promise.all([
        api.get(`/chat/summarize/${doc._id}`),
        api.get(`/chat/insights/${doc._id}`),
      ]);
      setSummary(s.data.summary);
      setInsights(ins.data.keyInsights || []);
    } catch { toast.error("Failed to load analysis"); }
    finally { setLoadingAnalysis(false); }
  };

  return (
    <div className="glass-card overflow-hidden hover:border-surface-tertiary transition-colors animate-fade-in">
      <div className="p-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-surface-tertiary border border-surface-border flex items-center justify-center shrink-0">
          <span className="text-xs font-mono font-bold text-text-secondary uppercase">{doc.fileType}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-text-primary truncate">{doc.name}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
            <span className="text-xs text-text-muted">{formatBytes(doc.fileSize)}</span>
            {doc.wordCount > 0 && <span className="text-xs text-text-muted">{doc.wordCount.toLocaleString()} words</span>}
            {doc.chunkCount > 0 && <span className="text-xs text-text-muted">{doc.chunkCount} chunks</span>}
            <span className="text-xs text-text-muted">{formatDistanceToNow(new Date(doc.createdAt), { addSuffix: true })}</span>
          </div>
          {doc.previewText && <p className="text-xs text-text-muted mt-2 line-clamp-2">{doc.previewText}</p>}
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full border flex items-center gap-1 shrink-0 ${cfg.bg} ${cfg.color}`}>
          <StatusIcon size={11} className={doc.status === "processing" ? "animate-spin" : ""} />
          {cfg.label}
        </span>
      </div>

      <div className="flex items-center gap-1 px-4 py-2.5 border-t border-surface-border bg-surface/40">
        {doc.status === "ready" && (
          <>
            <button onClick={() => onChat(doc)} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-brand/10 text-brand hover:bg-brand/20 transition-colors">
              <MessageSquare size={12} /> Chat
            </button>
            <button onClick={loadAnalysis} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-surface-tertiary text-text-secondary hover:text-text-primary transition-colors">
              {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              {expanded ? "Hide" : "Analysis"}
            </button>
          </>
        )}
        <div className="flex-1" />
        <button onClick={() => onDelete(doc._id)} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg text-text-muted hover:text-accent-rose hover:bg-accent-rose/10 transition-colors">
          <Trash2 size={12} /> Delete
        </button>
      </div>

      {expanded && doc.status === "ready" && (
        <div className="px-4 pb-4 border-t border-surface-border pt-4 space-y-4 animate-fade-in">
          {loadingAnalysis ? (
            <div className="flex items-center gap-2 text-text-muted text-sm"><Loader2 size={14} className="animate-spin" /> Generating analysis...</div>
          ) : (
            <>
              {summary && (
                <div>
                  <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 flex items-center gap-1.5"><BookOpen size={11} /> Summary</h4>
                  <p className="text-sm text-text-secondary leading-relaxed">{summary}</p>
                </div>
              )}
              {insights.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 flex items-center gap-1.5"><Lightbulb size={11} /> Key Insights</h4>
                  <ul className="space-y-1.5">
                    {insights.map((ins, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                        <span className="text-brand shrink-0 mt-0.5">•</span>{ins}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function DocumentsPage() {
  const navigate = useNavigate();
  const { documents, fetchDocuments, uploadDocument, deleteDocument } = useDocumentStore();
  const { createSession } = useChatStore();
  const [uploading, setUploading] = useState([]);

  useEffect(() => { fetchDocuments(); }, []);

  const onDrop = async (acceptedFiles) => {
    for (const file of acceptedFiles) {
      const tempId = `${Date.now()}_${Math.random()}`;
      setUploading((u) => [...u, { id: tempId, name: file.name, progress: 0 }]);
      const result = await uploadDocument(file, (pct) =>
        setUploading((u) => u.map((f) => f.id === tempId ? { ...f, progress: pct } : f))
      );
      setUploading((u) => u.filter((f) => f.id !== tempId));
      if (!result.success) toast.error(result.message || `Failed to upload ${file.name}`);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "text/plain": [".txt"],
    },
    maxSize: 10 * 1024 * 1024,
    onDropRejected: (files) => files.forEach((f) => toast.error(`${f.file.name}: ${f.errors[0]?.message}`)),
  });

  const handleChatWithDoc = async (doc) => {
    const result = await createSession([doc._id], `Chat: ${doc.name}`);
    if (result.success) navigate(`/chat/${result.session._id}`);
  };

  const handleDelete = async (id) => {
    if (window.confirm("Delete this document and all its vector data?")) deleteDocument(id);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-text-primary">Documents</h1>
        <p className="text-text-muted mt-1">Upload and manage your research documents</p>
      </div>

      <div {...getRootProps()} className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-200 ${isDragActive ? "border-brand bg-brand/5" : "border-surface-border hover:border-brand/50 hover:bg-surface-secondary"}`}>
        <input {...getInputProps()} />
        <Upload size={32} className={`mx-auto mb-3 ${isDragActive ? "text-brand" : "text-text-muted"}`} />
        <p className="font-medium text-text-primary">{isDragActive ? "Drop files here" : "Drag & drop files, or click to browse"}</p>
        <p className="text-sm text-text-muted mt-1">PDF, DOCX, TXT — up to 10MB each</p>
      </div>

      {uploading.map((f) => (
        <div key={f.id} className="glass-card p-4 flex items-center gap-3">
          <Loader2 size={16} className="text-brand animate-spin shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-primary truncate">{f.name}</p>
            <div className="w-full bg-surface-tertiary rounded-full h-1 mt-2">
              <div className="bg-brand h-1 rounded-full transition-all duration-300" style={{ width: `${f.progress}%` }} />
            </div>
          </div>
          <span className="text-xs text-text-muted shrink-0">{f.progress}%</span>
        </div>
      ))}

      <div className="space-y-3">
        {documents.length === 0 && uploading.length === 0 ? (
          <div className="glass-card p-16 text-center">
            <FileText size={40} className="text-text-muted mx-auto mb-3 opacity-40" />
            <p className="text-text-muted">No documents uploaded yet</p>
            <p className="text-text-muted text-sm mt-1">Upload PDF, DOCX, or TXT files to get started</p>
          </div>
        ) : (
          documents.map((doc) => (
            <DocumentCard key={doc._id} doc={doc} onDelete={handleDelete} onChat={handleChatWithDoc} />
          ))
        )}
      </div>
    </div>
  );
}
