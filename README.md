# ResearchGap-AI

An evidence-first research intelligence workspace that ingests academic PDFs, indexes semantic embeddings with `pgvector`, and synthesizes traceable candidate research gaps—complete with exact page citations, suggested methodologies, and exportable reports.

> **Live Demo:** `[Add your deployed Vercel/Render URL here]`  
> **Note on Research Integrity:** Candidate gaps are inferred strictly from the literature uploaded to your private corpus. They serve as structured starting points for human verification rather than proof of global novelty.

---

## Key Features

- **Private Multi-User Workspaces:** Account-scoped PDF libraries and analysis history secured via JWT authentication and `scrypt` password hashing.
- **Semantic Evidence Retrieval:** Extracts text from uploaded PDFs, chunks passages, and performs vector similarity search using FastEmbed (`all-MiniLM-L6-v2`) and PostgreSQL `pgvector`.
- **Dual Synthesis Modes (Local & Gemini):** Choose between zero-egress local template synthesis or AI-powered reasoning with **Google Gemini** (`gemini-3.5-flash-lite`), featuring automatic fallback to local mode if external API limits are reached.
- **Traceable Citations & Export:** Every candidate gap links directly to the source paper, page number, and retrieved passage, with one-click export to **Markdown**, **CSV**, and **Print/PDF**.
- **Built-in Safeguards:** Per-route rate limiting, strict secret validation, disabled public API docs by default in production, and transparent data-privacy controls.

---

## Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16, React, TypeScript, Custom Cyberpunk UI |
| **Backend** | FastAPI (Python 3.12), Uvicorn |
| **Database & Vector Store** | PostgreSQL with `pgvector` |
| **Embeddings** | `sentence-transformers/all-MiniLM-L6-v2` via FastEmbed |
| **LLM Synthesis** | Google Gemini API (with deterministic local fallback) |

---

## Project Structure

```text
ResearchGap-AI/
├── backend/                # FastAPI application, auth, rate limiter, and RAG pipeline
│   ├── app/
│   │   ├── services/       # PDF ingestion, FastEmbed embeddings, retrieval, and agents
│   │   ├── main.py         # API routes and security middleware
│   │   ├── auth.py         # JWT & scrypt authentication
│   │   └── db.py           # PostgreSQL + pgvector session management
│   ├── check_gemini.py     # Diagnostic script for Gemini API connectivity
│   └── requirements.txt
├── frontend/               # Next.js 16 client application
│   └── app/                # Workspace views, evidence inspector, and export tools
├── docker-compose.yml      # Local PostgreSQL + pgvector container
├── render.yaml             # Infrastructure-as-code config for Render
└── .env.example            # Environment variable template
```

---

## Running Locally

### Prerequisites
- **Python 3.11+** (3.12 recommended)
- **Node.js 20.9+**
- **Docker Desktop** (or a local PostgreSQL instance with the `pgvector` extension enabled)

### 1. Configure Environment & Vector Database
```powershell
Copy-Item .env.example .env
docker compose up -d db
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
Paste the generated secret into `.env` as `JWT_SECRET_KEY` (must be at least 32 characters). To enable Gemini mode, add your `GEMINI_API_KEY` and set `LLM_PROVIDER=gemini`.

### 2. Start the Backend Server
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
The API will be available at `http://localhost:8000` (health check: `/health`). Embedding model weights download automatically on first run.

### 3. Start the Frontend Client
In a separate terminal:
```powershell
cd frontend
Copy-Item .env.local.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000`, register an account, upload PDFs, and run your first gap analysis.

---

## Environment Configuration

| Variable | Description | Default |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string (`pgvector` enabled) | Local Docker DB |
| `JWT_SECRET_KEY` | Signing key for JWT sessions (32+ chars) | *Required* |
| `LLM_PROVIDER` | Default synthesis engine (`none` or `gemini`) | `none` |
| `GEMINI_API_KEY` | Google Gemini API key | Empty |
| `GEMINI_MODEL` | Gemini model identifier | `gemini-3.5-flash-lite` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:3000` |
| `MAX_UPLOAD_MB` | Maximum PDF upload size in MB | `25` |
| `ENABLE_DOCS` | Expose Swagger/OpenAPI docs at `/docs` | `false` |
| `NEXT_PUBLIC_API_URL` | Backend base URL for the Next.js frontend | `http://localhost:8000` |

---

## Security & Limitations

- **Credential & Data Isolation:** Passwords are hashed using `scrypt`; user papers, vector chunks, and analysis histories are strictly isolated per account.
- **Privacy Transparency:** In **Local** mode, zero document text leaves your server. In **Gemini** mode, only the research query and top retrieved passages are sent to Google for synthesis.
- **Text Extraction Scope:** Requires PDFs with selectable text (scanned image-only PDFs without an OCR layer are not parsed).
