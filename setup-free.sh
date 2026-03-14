#!/bin/bash
set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   DocMind — Free Setup Script            ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── Check prerequisites ───────────────────────────────────────────────────────
echo -e "${YELLOW}[1/6] Checking prerequisites...${NC}"

command -v node >/dev/null 2>&1 || { echo -e "${RED}✗ Node.js not found. Install from nodejs.org${NC}"; exit 1; }
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
[ "$NODE_VERSION" -lt 18 ] && { echo -e "${RED}✗ Node.js 18+ required (found v$NODE_VERSION)${NC}"; exit 1; }
echo -e "${GREEN}✓ Node.js $(node -v)${NC}"

command -v docker >/dev/null 2>&1 || { echo -e "${RED}✗ Docker not found. Install from docker.com${NC}"; exit 1; }
echo -e "${GREEN}✓ Docker found${NC}"

# ── Start Docker services ─────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[2/6] Starting MongoDB and ChromaDB via Docker...${NC}"

docker run -d --name docmind-mongo \
  -p 27017:27017 \
  --restart unless-stopped \
  mongo:7 >/dev/null 2>&1 && echo -e "${GREEN}✓ MongoDB started on port 27017${NC}" \
  || echo -e "${YELLOW}⚠ MongoDB container already running or port in use${NC}"

docker run -d --name docmind-chroma \
  -p 8000:8000 \
  --restart unless-stopped \
  chromadb/chroma >/dev/null 2>&1 && echo -e "${GREEN}✓ ChromaDB started on port 8000${NC}" \
  || echo -e "${YELLOW}⚠ ChromaDB container already running or port in use${NC}"

# ── Get API keys from user ────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[3/6] API Keys Setup${NC}"
echo ""
echo -e "  You need ONE free API key: ${GREEN}Groq${NC} (for the AI)"
echo -e "  Get it free at: ${BLUE}https://console.groq.com${NC}"
echo -e "  Sign up → API Keys → Create API Key"
echo ""
read -p "  Paste your Groq API key: " GROQ_KEY

if [ -z "$GROQ_KEY" ]; then
  echo -e "${RED}✗ Groq API key is required${NC}"
  exit 1
fi

echo ""
echo -e "  You also need ONE free key: ${GREEN}HuggingFace${NC} (for embeddings)"
echo -e "  Get it free at: ${BLUE}https://huggingface.co/settings/tokens${NC}"
echo -e "  Sign up → Settings → Access Tokens → New Token (read)"
echo ""
read -p "  Paste your HuggingFace token (or press Enter to use Ollama): " HF_KEY

# ── Create .env file ──────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[4/6] Creating .env file...${NC}"

JWT_SECRET=$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 40 | head -n 1 2>/dev/null || echo "docmind-secret-$(date +%s)")

if [ -n "$HF_KEY" ]; then
  EMBED_CONFIG="EMBEDDING_PROVIDER=huggingface
HUGGINGFACE_API_KEY=$HF_KEY
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2"
else
  EMBED_CONFIG="EMBEDDING_PROVIDER=ollama
OLLAMA_URL=http://localhost:11434
EMBEDDING_MODEL=nomic-embed-text"
  echo -e "${YELLOW}  → Using Ollama for embeddings. Make sure to run: ollama pull nomic-embed-text${NC}"
fi

cat > server/.env << ENVEOF
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/research_assistant
JWT_SECRET=$JWT_SECRET
AI_PROVIDER=groq
GROQ_API_KEY=$GROQ_KEY
LLM_MODEL=llama-3.1-70b-versatile
$EMBED_CONFIG
VECTOR_DB_PROVIDER=chroma
CHROMA_URL=http://localhost:8000
CHUNK_SIZE=800
CHUNK_OVERLAP=150
TOP_K_RESULTS=5
MAX_FILE_SIZE=10485760
UPLOAD_DIR=./uploads
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=200
CLIENT_URL=http://localhost:5173
ENVEOF

echo -e "${GREEN}✓ .env file created${NC}"

# ── Install dependencies ──────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[5/6] Installing dependencies...${NC}"
npm install --silent
cd server && npm install --silent && cd ..
cd client && npm install --silent && cd ..
echo -e "${GREEN}✓ All dependencies installed${NC}"

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[6/6] Verifying services...${NC}"
sleep 2

MONGO_OK=$(docker exec docmind-mongo mongosh --eval "db.adminCommand('ping')" --quiet 2>/dev/null | grep -c "ok" || echo 0)
CHROMA_OK=$(curl -s http://localhost:8000/api/v1/heartbeat 2>/dev/null | grep -c "nanosecond" || echo 0)

[ "$MONGO_OK" -gt 0 ] && echo -e "${GREEN}✓ MongoDB is healthy${NC}" || echo -e "${YELLOW}⚠ MongoDB may still be starting${NC}"
[ "$CHROMA_OK" -gt 0 ] && echo -e "${GREEN}✓ ChromaDB is healthy${NC}" || echo -e "${YELLOW}⚠ ChromaDB may still be starting${NC}"

echo ""
echo -e "${GREEN}╔══════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   Setup complete! Start with:            ║${NC}"
echo -e "${GREEN}║                                          ║${NC}"
echo -e "${GREEN}║   npm run dev                            ║${NC}"
echo -e "${GREEN}║                                          ║${NC}"
echo -e "${GREEN}║   Then open: http://localhost:5173       ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════╝${NC}"
echo ""
