# Secure Legal RAG

A security-first, multi-tenant Retrieval-Augmented Generation (RAG) system for confidential legal documents, built around **matter-level access control enforced by PostgreSQL Row-Level Security (RLS)**, **HMAC-signed transaction identities**, **hybrid vector + full-text retrieval**, and **strict verbatim quote verification**.

The system is designed to ensure that users can retrieve and generate answers only from documents they are authorised to access. Access restrictions are enforced at the database layer, not solely by application logic.

All demonstration data, documents, and users are synthetic.

**Live Demo:** [https://le-rag.vercel.app](https://le-rag.vercel.app)  
**Backend API:** [https://lerag.onrender.com](https://lerag.onrender.com)

---

## Screenshots

| Local Baseline (`local` embedder + `fake` model) | Live Production (`AWS Bedrock`: Titan V2 + Nemotron 3) |
|---|---|
| ![Local hash embedder and extractive baseline](docs/screenshots/01-local-hash-embedder-extractive-baseline.png) | ![AWS Bedrock Titan V2 and Nemotron 3](docs/screenshots/02-aws-bedrock-titan-v2-nemotron-3.png) |

---

## Demo Accounts

Use these seeded synthetic accounts on the [live demo](https://le-rag.vercel.app) to verify matter-level isolation and RBAC enforcement in real time.

| User | Email | Password | Expected Access |
|---|---|---|---|
| **Alice** | `alice@demo-firm.test` | `demo-password-1234` | Partner/associate assigned to *Harlow Holdings v Brightwater Logistics* (standard and privileged) |
| **Ben** | `ben@demo-firm.test` | `demo-password-1234` | Assigned to *Estate of Margaret Whitcombe* |
| **Chloe** | `chloe@demo-firm.test` | `demo-password-1234` | Restricted / refusal checks on unanswerable queries |
| **Eve** | `eve@demo-firm.test` | `demo-password-1234` | No matter access (fails closed — zero retrievable passages) |

---

## Architecture

- **Frontend:** React + TypeScript deployed on **Vercel** (`https://le-rag.vercel.app`)
- **Backend API:** FastAPI deployed on **Render** (`https://lerag.onrender.com`)
- **Database:** PostgreSQL 16 + `pgvector` hosted on **Neon** (`eu-west-2`) with least-privilege roles (`app_user`, `ingest_svc`, `auth_svc`)
- **Embeddings:** **Amazon Titan Text Embeddings V2** (`amazon.titan-embed-text-v2:0`) via AWS Bedrock *(with deterministic local fallback for offline testing)*
- **LLM Reasoning:** **NVIDIA Nemotron 3** via the **AWS Bedrock Converse API** (`BedrockConverseModel`), skipping reasoning blocks (`reasoningContent`) prior to verification *(with deterministic `FakeModel` fallback for offline testing)*

```text
                  ┌──────────────────────────────┐
                  │   Client (React / TS)        │
                  │   Vercel                     │
                  └──────────────┬───────────────┘
                                 │
                   Bearer token (CORS-restricted)
                                 │
                  ┌──────────────▼───────────────┐
                  │      FastAPI (Render)        │
                  │  Authentication              │
                  │  Rate limiting               │
                  │  HMAC-signed identity        │
                  │  (app.identity)              │
                  └──────────────┬───────────────┘
                                 │
                      Transaction-scoped
                        signed identity
                                 │
                  ┌──────────────▼───────────────┐
                  │  PostgreSQL + pgvector       │
                  │  Neon (eu-west-2)            │
                  │                              │
                  │  FORCE Row-Level Security    │
                  │  Matter isolation            │
                  │  Least-privilege roles       │
                  │  Append-only audit_log       │
                  └──────────────┬───────────────┘
                                 │
                  ┌──────────────▼───────────────┐
                  │   Hybrid Retrieval Layer     │
                  │  Titan V2 vector + FTS (RRF) │
                  │  Verbatim quote verification │
                  └──────────────┬───────────────┘
                                 │
                  ┌──────────────▼───────────────┐
                  │   Answer Generation          │
                  │  NVIDIA Nemotron 3           │
                  │  (AWS Bedrock Converse API)  │
                  └──────────────────────────────┘
```

---

## Security Model

Matter-level isolation is enforced directly inside PostgreSQL using RLS with `FORCE ROW LEVEL SECURITY`.

| User Role | Matter Content Access |
|---|---|
| Partner / associate assigned to a matter | Standard and privileged documents |
| Paralegal assigned to a matter | Standard documents only |
| User behind an ethical wall | No access |
| Administrator | No matter content access |
| Auditor | Audit log access only |
| Missing or malformed identity | No access; fails closed |

### Database Enforcement

- **RLS with `FORCE`:** Applied to matters, documents, chunks, and audit logs.
- **HMAC-Signed Transaction Identity:** The API signs each user identity (`app.identity`) per transaction using `IDENTITY_SECRET` so PostgreSQL enforces identity boundaries independently of application query filtering.
- **Centralised Authorisation:** Policies use `SECURITY DEFINER` helpers (`app.can_read(matter, confidentiality)` and `app.can_write`).
- **Restricted Metadata Access:** Application roles do not receive direct privileges on membership or ethical-wall tables.
- **Least-Privilege Roles:** `app_user` (read-only on content), `ingest_svc` (ingestion writes), and `auth_svc` (authentication lookups). None can bypass RLS.
- **Denormalised Chunk Metadata:** `matter_id` and `confidentiality` are stored on chunks. A database trigger ensures they match the parent document, allowing retrieval policies to evaluate local metadata without an additional join.
- **Append-Only Audit Trail:** Database privileges and triggers prevent `UPDATE`, `DELETE`, and `TRUNCATE` operations on `audit_log`.

---

## Authentication and API

The FastAPI application provides:

| Endpoint | Purpose |
|---|---|
| `GET /health` | Health check |
| `POST /auth/login` | User authentication |
| `GET /matters` | List accessible matters |
| `POST /search` | Hybrid search over authorised document content |
| `POST /ask` | Generate a cited, quote-verified answer using retrieved evidence |
| `POST /documents` | Document ingestion (write-permission enforced) |

Authentication uses signed bearer tokens and transaction-scoped HMAC-signed identities. The API validates the token before setting the signed database identity for the transaction.

Additional controls include:

- Password hashing with per-user random salts.
- Per-email and per-IP login throttling.
- Per-user query throttling.
- Strict CORS allowlisting (`https://le-rag.vercel.app`).
- Upload permission checks in the application, backed by database restrictions.
- Parameterised database queries and no LLM-generated SQL.
- Append-only audit logging of relevant operations.

---

## Retrieval and Answer Generation

The retrieval pipeline combines semantic vector similarity (**Amazon Titan Text Embeddings V2**) and keyword full-text search using **Reciprocal Rank Fusion (RRF)** to identify relevant document passages.

The answer pipeline is designed to:

1. Retrieve content strictly within the authenticated user's RLS access boundary.
2. Refuse queries when similarity falls below the confidence threshold (`refused_low_confidence`).
3. Prompt **NVIDIA Nemotron 3** via the **AWS Bedrock Converse API** to return structured JSON (`answer_found`, `claims` with `text`, `source`, and `quote`).
4. Strip any `reasoningContent` blocks emitted by reasoning models (`app/llm.py`).
5. Deterministically verify every cited quote verbatim against the retrieved chunks—refusing unverified output (`refused_unverified`).
6. Record relevant activity in the append-only `audit_log`.

### Model Modes (`EMBEDDER` & `ANSWER_MODEL`)

Both embedding and generation are swappable via environment variables:

| Mode | `EMBEDDER` | `ANSWER_MODEL` | Purpose |
|---|---|---|---|
| **Offline / CI Baseline** | `local` | `fake` | Zero-cost deterministic testing of RLS, RRF, and quote verification |
| **Live Production (AWS Bedrock)** | `bedrock` | `bedrock` | Semantic retrieval (**Titan V2**) + grounded LLM answers (**Nemotron 3**) |

Retrieval and answer quality are evaluated separately from the security guarantees.

---

## Evaluation

The project includes a golden-question evaluation suite covering security, retrieval quality, and answer quality.

The security evaluation independently checks retrieved passages against access rules.

| Evaluation Area | Result |
|---|---|
| Security | PASS — 0 access-control violations across RLS and ethical walls |
| Retrieval | Exact-question and paraphrase retrieval evaluated with confidence threshold sweep |
| Answer Quality | Verbatim quote verification and unsupported-answer refusal evaluated |
| Regression Coverage | Automated `pytest` suite |

Security passing does not imply that answer generation is production-ready. Retrieval quality, citation correctness, and refusal behaviour remain separate evaluation dimensions.

Run the evaluation suite:

```bash
python evaluation/run_eval.py
```

Run the end-to-end answer and refusal smoke test:

```bash
python try_answer.py
```

---

## Run Locally

### Prerequisites

- Python 3.12+
- Node.js & npm (for the React frontend)
- Docker and Docker Compose (for local PostgreSQL)
- PostgreSQL client tools
- AWS credentials with `bedrock:InvokeModel` permission *(only needed when using `EMBEDDER=bedrock` / `ANSWER_MODEL=bedrock`)*

### 1. Start PostgreSQL

```bash
docker compose up -d
```

### 2. Install Dependencies

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Run the Automated Test Suite

The test suite builds and seeds a throwaway database.

```bash
PG_SUPER_USER=postgres python -m pytest tests -v
```

### 4. Configure Environment Variables

Set your local database DSNs and signing secrets (never commit real credentials, signing secrets, or AWS keys):

```bash
export PG_ADMIN_DSN="postgresql://postgres:postgres_dev@localhost:5432/legalrag"
export APP_DSN="postgresql://app_user:app_user_dev@localhost:5432/legalrag"
export INGEST_DSN="postgresql://ingest_svc:ingest_svc_dev@localhost:5432/legalrag"
export AUTH_DSN="postgresql://auth_svc:auth_svc_dev@localhost:5432/legalrag"
export IDENTITY_SECRET="local-dev-identity-secret-0123456789abcdef"
export SESSION_SECRET="local-dev-session-secret-0123456789abcdef"

# Choose offline baseline ("local" / "fake") or live AWS Bedrock ("bedrock" / "bedrock")
export EMBEDDER="bedrock"
export ANSWER_MODEL="bedrock"
export AWS_REGION="eu-west-2"
export BEDROCK_MODEL_ID="<your-nemotron-model-id>"
```

### 5. Load Demo Documents & Set Passwords

```bash
python load_demo_docs.py
DEMO_PASSWORD="demo-password-1234" python scripts/set_demo_passwords.py
```

*(Always run `scripts/set_demo_passwords.py` after `load_demo_docs.py`, as seeding resets demo user records and clears their password hashes.)*

### 6. Start Backend and Frontend

**Terminal 1 (FastAPI):**
```bash
uvicorn app.api:app --reload --port 8000
```

**Terminal 2 (React / Vite):**
```bash
cd frontend
VITE_API_URL=http://localhost:8000 npm run dev
```

---

## Roadmap

| Stage | Scope | Status |
|---|---|---|
| 1 | Database-enforced matter isolation (`FORCE RLS` + HMAC identities) | Implemented |
| 2 | Ingestion, hybrid retrieval (RRF), and citations | Implemented |
| 3 | Answer generation, verbatim quote verification, and append-only audit | Implemented |
| 4 | Evaluation and red-team testing | Implemented; further hardening ongoing |
| 5 | Live cloud deployment (Vercel + Render + Neon in `eu-west-2`) | Implemented |
| 6 | Live AWS Bedrock integration (Titan Text Embeddings V2 + NVIDIA Nemotron 3) | Implemented |
| 7 | React/TypeScript UI and synthetic demonstration users | Implemented |
| 8 | Admin UI / API for self-service case assignment | Planned |

---

## Technology Stack

- **Backend:** Python, FastAPI, `psycopg`, `boto3`
- **Frontend:** React, TypeScript, Vite
- **Database:** PostgreSQL 16, `pgvector` (Neon)
- **AI / Cloud:** AWS Bedrock (Amazon Titan Text Embeddings V2, NVIDIA Nemotron 3 via Converse), least-privilege IAM (`bedrock:InvokeModel`)
- **Security:** PostgreSQL `FORCE RLS`, `SECURITY DEFINER`, HMAC-signed transaction identities, bearer tokens, rate limiting, strict CORS
- **Deployment:** Vercel (frontend), Render (backend), Neon (database), Docker Compose (local)
- **Testing:** `pytest`, custom evaluation harness (`evaluation/run_eval.py`)

---

## Design Principles

1. **Security at the data layer:** Access control must not depend solely on application code.
2. **Fail closed:** Missing, malformed, or unauthorised identities must never receive matter content.
3. **Least privilege:** Application, ingestion, authentication, administration, and audit responsibilities are separated.
4. **Traceability:** Relevant operations are recorded in an append-only audit trail.
5. **Evidence-grounded answers:** Generated answers must be supported by verbatim quotes from retrieved legal document passages or refused.
6. **Measurable quality:** Security, retrieval, and answer quality are evaluated independently.

---

**Project status:** Live, deployed multi-tenant Legal RAG system running React/TypeScript (Vercel), FastAPI (Render), PostgreSQL/`pgvector` (Neon in `eu-west-2`), and AWS Bedrock (**Amazon Titan Text Embeddings V2** + **NVIDIA Nemotron 3** via Converse).

All documents and users used in the demonstration are synthetic.