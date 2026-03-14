# 🧠 DocMind — Multi-Document AI Research Assistant

A production-ready GenAI app: upload PDFs, DOCX, TXT and ask questions using **RAG**.

---

## ✨ Features

- 🔐 JWT Authentication (signup/login)
- 📄 Document Upload — PDF, DOCX, TXT with drag-and-drop
- 🧩 LangChain RecursiveCharacterTextSplitter chunking
- 🧠 OpenAI embeddings (`text-embedding-3-small`)
- 📦 Pinecone **or** ChromaDB (switchable via env)
- 💬 SSE streaming answers with source citations
- 📝 AI document summarization
- 💡 Key insights extraction
- 🔍 Multi-document context search

---

## 🏗️ Architecture

```
Client (React/Vite)
  └── Zustand stores: auth · documents · chat
      └── Axios + SSE to Express API

Server (Node.js/Express)
  ├── /api/auth      → JWT register/login
  ├── /api/documents → upload, list, delete, status polling
  └── /api/chat      → sessions, streaming messages, summarize

RAG Pipeline (per document upload):
  1. Extract text  (pdf-parse / mammoth / fs.readFileSync)
  2. Chunk text    (LangChain RecursiveCharacterTextSplitter)
  3. Embed chunks  (OpenAI text-embedding-3-small, batched)
  4. Store vectors (Pinecone namespace per document)

RAG Pipeline (per question):
  1. Embed query
  2. Retrieve top-K chunks from all selected namespaces
  3. Build prompt with context + source labels
  4. Stream GPT-4o response via SSE
  5. Return citations with relevance scores
```

---

## 📁 Project Structure

```
project/
├── server/src/
│   ├── index.js                      Express entry point
│   ├── config/database.js            MongoDB connection
│   ├── models/                       User, Document, ChatSession
│   ├── controllers/                  auth, document, chat
│   ├── routes/                       auth, document, chat
│   ├── services/
│   │   ├── documentProcessor.service.js   Extract → chunk → embed → store
│   │   └── ai.service.js                  LLM calls, embeddings, summarize
│   ├── rag/
│   │   ├── textSplitter.js           LangChain chunking + token utils
│   │   ├── vectorStore.js            Pinecone + ChromaDB adapters
│   │   └── ragPipeline.js            Full RAG orchestration
│   └── middleware/                   auth, upload, errorHandler, rateLimiter
│
├── client/src/
│   ├── pages/                        Login, Register, Dashboard, Documents, Chat
│   ├── components/layout/            Sidebar + responsive shell
│   ├── store/                        authStore, documentStore, chatStore (Zustand)
│   └── services/api.js               Axios instance with interceptors
│
├── docker-compose.yml
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+  |  MongoDB  |  OpenAI API key  |  Pinecone account

### 1. Install

```bash
npm run install:all
```

### 2. Configure `server/.env`

```bash
cp server/.env.example server/.env
```

**Minimum required:**
```env
MONGODB_URI=mongodb://localhost:27017/research_assistant
JWT_SECRET=at_least_32_random_chars_here
OPENAI_API_KEY=sk-...
PINECONE_API_KEY=pcsk-...
PINECONE_INDEX=research-assistant    # create this index in Pinecone
```

### 3. Create Pinecone Index

In [app.pinecone.io](https://app.pinecone.io):
- **Name:** `research-assistant`
- **Dimensions:** `1536`
- **Metric:** `cosine`

### 4. Run

```bash
npm run dev
# Server → http://localhost:5000
# Client → http://localhost:5173
```

---

## 🐳 Docker

```bash
cp server/.env.example server/.env   # fill in your keys
docker-compose up -d
# App → http://localhost
```

---

## 🌐 Production Deployment

### Backend → Railway / Render
1. Set root directory: `server/`
2. Add all env vars from `.env.example`
3. Deploy (auto-detects Node.js)

### Frontend → Vercel
1. Set root: `client/`, build: `npm run build`, output: `dist/`
2. Env: `VITE_API_BASE_URL=https://your-backend.railway.app/api`

---

## 🔌 API Reference

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login → JWT |
| GET  | `/api/auth/me` | Current user |
| POST | `/api/documents/upload` | Upload file (multipart/form-data) |
| GET  | `/api/documents` | List documents |
| GET  | `/api/documents/:id/status` | Poll processing status |
| DELETE | `/api/documents/:id` | Delete + remove vectors |
| POST | `/api/chat/sessions` | Create chat session |
| POST | `/api/chat/message` | Send message (SSE streaming) |
| GET  | `/api/chat/summarize/:id` | Document summary |
| GET  | `/api/chat/insights/:id` | Key insights |

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `AI_PROVIDER` | `openai` | `openai` or `openrouter` |
| `LLM_MODEL` | `gpt-4o` | LLM model name |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model |
| `VECTOR_DB_PROVIDER` | `pinecone` | `pinecone` or `chroma` |
| `CHUNK_SIZE` | `1000` | Characters per chunk |
| `CHUNK_OVERLAP` | `200` | Chunk overlap |
| `TOP_K_RESULTS` | `5` | Chunks retrieved per query |
| `MAX_FILE_SIZE` | `10485760` | 10 MB |

---

## 🛡️ Security

- bcrypt (12 rounds) password hashing
- JWT with configurable expiry
- Per-user Pinecone namespaces (data isolation)
- Helmet.js HTTP security headers
- CORS restricted to configured client URL
- File type + size validation

---

## 📦 Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React 18, Vite, TailwindCSS, Zustand |
| Backend | Node.js, Express.js, Mongoose |
| AI/LLM | OpenAI GPT-4o (or OpenRouter) |
| Embeddings | OpenAI text-embedding-3-small |
| Chunking | LangChain RecursiveCharacterTextSplitter |
| Vector DB | Pinecone or ChromaDB |
| Database | MongoDB |
| File Parse | pdf-parse, mammoth |
| Streaming | Server-Sent Events (SSE) |
