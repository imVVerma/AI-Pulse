# AI Pulse — Phase 4 Master Build Prompt
## Deployment + Auth + Multi-User + Production Hardening

> Paste this into a new Claude Code session. Phases 1–3 must be complete and working locally.
> Work one step at a time. Do not proceed until the verification checklist for each step passes.
> This phase involves real infrastructure — read each step fully before executing.

---

## What Phase 4 Does

Phases 1–3 built a powerful personal tool. Phase 4 makes it production-ready:

1. **Postgres migration** — replace SQLite with Neon (serverless Postgres), keep all data
2. **Auth** — Clerk for Google + email sign-in, per-user data isolation
3. **Multi-user data model** — every bookmark, alert, and read-later is scoped to a user
4. **Rate limiting** — per-user API limits via Upstash Redis
5. **Deployment** — backend on Railway, frontend on Vercel
6. **Security hardening** — secrets, HTTPS, dependency audit, headers
7. **Monitoring** — Sentry error tracking, health check endpoint

**New accounts you need to create (all have generous free tiers):**
| Service | Purpose | Free tier |
|---|---|---|
| [neon.tech](https://neon.tech) | Serverless Postgres | 0.5 GB, always free |
| [clerk.com](https://clerk.com) | Auth (users, sessions, OAuth) | 10,000 MAU free |
| [upstash.com](https://upstash.com) | Redis rate limiting | 10,000 req/day free |
| [railway.app](https://railway.app) | Backend hosting | $5/mo hobby plan |
| [vercel.com](https://vercel.com) | Frontend hosting | Free hobby plan |
| [sentry.io](https://sentry.io) | Error tracking | 5,000 errors/mo free |

Create all accounts before starting Step 1.

---

## Step 1 — Migrate SQLite → PostgreSQL (Neon)

**What to build:**
Replace the local SQLite database with Neon's serverless Postgres. All SQLAlchemy models stay the same — only the connection string changes. Migrate existing data.

**Install new dependencies:**
```
psycopg2-binary==2.9.9
alembic==1.13.1
```

**Update `database.py`:**
```python
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
# Neon connection strings start with "postgresql://"
# SQLAlchemy needs "postgresql+psycopg2://" — fix it:
if DATABASE_URL and DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)

engine = create_engine(
    DATABASE_URL,
    pool_size=5,
    max_overflow=10,
    pool_pre_ping=True,       # detects dropped connections
    pool_recycle=300,         # recycle connections every 5 min
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
```

**Set up Alembic for migrations:**
```bash
cd backend
alembic init alembic
```

Update `alembic/env.py` to point at your models and DATABASE_URL. Then generate and run the initial migration:
```bash
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
```

**FTS5 → Postgres full-text search:**
SQLite FTS5 is SQLite-only. Replace with Postgres `tsvector`:
```sql
-- Add to Article model as a generated column (via Alembic migration):
search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('english',
        coalesce(title, '') || ' ' ||
        coalesce(summary, '') || ' ' ||
        coalesce(source_name, '') || ' ' ||
        coalesce(tweet_author, '')
    )
) STORED;

-- Create GIN index for fast search:
CREATE INDEX idx_article_search ON article USING GIN(search_vector);
```

Update `GET /api/search` to use:
```sql
WHERE search_vector @@ plainto_tsquery('english', :q)
ORDER BY ts_rank(search_vector, plainto_tsquery('english', :q)) DESC
```

**Seed default sources** into Neon after migration (same 28 sources from Phases 1–3).

**`.env` updates:**
```ini
DATABASE_URL=postgresql://user:pass@host/dbname?sslmode=require
```

**✅ Step 1 verification checklist:**
- [ ] `alembic upgrade head` runs without errors
- [ ] All tables exist in Neon (check via Neon console → Tables view)
- [ ] `search_vector` column exists on `article` table
- [ ] GIN index `idx_article_search` exists
- [ ] FastAPI starts with Postgres connection (no SQLAlchemy errors)
- [ ] `GET /api/articles` returns data from Neon (not SQLite)
- [ ] `GET /api/search?q=transformer` returns results
- [ ] `ai_pulse.db` and `chroma_db/` are still present locally but NOT used
- [ ] ChromaDB: still uses local `./chroma_db` — no migration needed (embeddings are recomputed on next crawl)

**📋 Report when done:**
> "Step 1 complete. Database migrated to Neon (serverless Postgres). Alembic initialized — 1 migration applied. Full-text search migrated: SQLite FTS5 → Postgres tsvector + GIN index. 28 sources re-seeded. FastAPI connecting to Neon — pool_size=5, pool_pre_ping=True."

---

## Step 2 — Authentication with Clerk

**What to build:**
Add Clerk for user authentication. Every user gets their own bookmarks, alerts, and read-later queue. Articles and sources are shared (global). Preference profiles are per-user.

**Why Clerk over rolling your own:**
JWT rotation, OAuth providers, session management, email verification, and a pre-built UI are months of work. Clerk handles all of it. The free tier supports 10,000 monthly active users.

**Backend — install:**
```
clerk-backend-api==1.4.0   # or use PyJWT directly with Clerk's JWKS endpoint
python-jose[cryptography]==3.3.0
httpx==0.27.0              # already installed
```

**Clerk JWT verification middleware (`backend/auth.py`):**
```python
"""
Clerk issues JWTs signed with RS256.
We verify them against Clerk's JWKS endpoint (public keys).
No secret sharing needed — pure public key verification.
"""
import os
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
import httpx

CLERK_JWKS_URL = f"https://{os.getenv('CLERK_DOMAIN')}/.well-known/jwks.json"
security = HTTPBearer()

async def get_jwks():
    async with httpx.AsyncClient() as client:
        r = await client.get(CLERK_JWKS_URL)
        return r.json()

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> dict:
    """
    Verify Clerk JWT. Returns decoded payload containing:
      sub: str  — Clerk user ID (e.g. "user_2abc123")
      email: str (if requested in Clerk dashboard)
    Raises 401 if token is invalid or expired.
    """
    token = credentials.credentials
    try:
        jwks = await get_jwks()
        payload = jwt.decode(
            token,
            jwks,
            algorithms=["RS256"],
            options={"verify_aud": False}
        )
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token"
        )
```

**Cache JWKS to avoid fetching on every request:**
```python
from functools import lru_cache
import asyncio

_jwks_cache = None
_jwks_fetched_at = None

async def get_jwks_cached():
    global _jwks_cache, _jwks_fetched_at
    now = datetime.utcnow()
    # Refresh every hour
    if _jwks_cache is None or (now - _jwks_fetched_at).seconds > 3600:
        _jwks_cache = await get_jwks()
        _jwks_fetched_at = now
    return _jwks_cache
```

**Add `user_id` to all user-scoped tables:**
New Alembic migration — add `user_id: str` (Clerk user ID) to:
```
alert_rule   → user_id: str, NOT NULL, indexed
alert        → user_id: str, NOT NULL, indexed
```

Add `user_id` to `Article` for these fields (easier: keep article table global, add junction tables):
```python
# New table: UserArticleState — per-user state for each article
class UserArticleState(Base):
    __tablename__ = "user_article_state"
    id: int (PK)
    user_id: str          # Clerk user ID
    article_id: int       # FK → article.id
    is_read: bool (default False)
    is_bookmarked: bool (default False)
    is_read_later: bool (default False)
    bookmarked_at: datetime | None
    __table_args__ = (UniqueConstraint('user_id', 'article_id'),)
```

This is cleaner than adding `user_id` columns to `article` — articles are global, user interactions are per-user.

**Update all endpoints to use `get_current_user`:**
```python
# Before (Phase 3):
@router.get("/api/bookmarks")
def get_bookmarks(db: Session = Depends(get_db)):
    return db.query(Article).filter(Article.is_bookmarked == True).all()

# After (Phase 4):
@router.get("/api/bookmarks")
def get_bookmarks(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user)
):
    user_id = user["sub"]
    return (
        db.query(Article)
        .join(UserArticleState, UserArticleState.article_id == Article.id)
        .filter(
            UserArticleState.user_id == user_id,
            UserArticleState.is_bookmarked == True
        )
        .all()
    )
```

Apply same pattern to: bookmarks, read-later, alerts, alert-rules, insights/stats.

**Public endpoints (no auth required):**
- `GET /api/articles` — global feed, anyone can read
- `GET /api/search` — global search
- `GET /api/crawl/status` — status info
- `GET /health` — health check

**Frontend — Clerk React SDK:**
```bash
npm install @clerk/clerk-react
```

Wrap `main.jsx` with `<ClerkProvider>`:
```jsx
import { ClerkProvider } from '@clerk/clerk-react'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

<ClerkProvider publishableKey={PUBLISHABLE_KEY}>
  <App />
</ClerkProvider>
```

Add `<SignIn />` / `<SignUp />` routes using Clerk's pre-built components. Add `<UserButton />` to Navbar (shows avatar + sign-out).

Protected route wrapper:
```jsx
import { useAuth } from '@clerk/clerk-react'
import { Redirect } from 'wouter'

export function ProtectedRoute({ children }) {
  const { isSignedIn, isLoaded } = useAuth()
  if (!isLoaded) return <div>Loading...</div>
  if (!isSignedIn) return <Redirect to="/sign-in" />
  return children
}
```

Wrap: `/bookmarks`, `/alerts`, `/read-later`, `/insights`, `/settings`, `/sources` in `<ProtectedRoute>`.

**Attach JWT to all API calls:**
```jsx
// In your axios instance / React Query setup:
import { useAuth } from '@clerk/clerk-react'

const { getToken } = useAuth()
const token = await getToken()

axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
```

**`.env` frontend:**
```ini
VITE_CLERK_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxx
```

**`.env` backend:**
```ini
CLERK_DOMAIN=your-app.clerk.accounts.dev
```

**✅ Step 2 verification checklist:**
- [ ] Clerk app created at clerk.com — Google OAuth enabled
- [ ] Sign-in page at `/sign-in` renders Clerk's UI
- [ ] Signing in with Google redirects back to feed
- [ ] `<UserButton />` in Navbar shows avatar and sign-out option
- [ ] `GET /api/bookmarks` without token returns `401 Unauthorized`
- [ ] `GET /api/bookmarks` with valid Clerk JWT returns user's bookmarks
- [ ] Bookmarking an article creates a `UserArticleState` row with correct `user_id`
- [ ] Two different browser sessions (different users) have completely separate bookmarks
- [ ] `GET /api/articles` works without auth (public feed)
- [ ] `GET /api/search` works without auth
- [ ] Alembic migration for `UserArticleState` runs without errors

**📋 Report when done:**
> "Step 2 complete. Clerk auth integrated. JWT verification via JWKS (RS256, cached 1hr). UserArticleState table added — per-user bookmarks/read/read-later scoped by Clerk user_id. Protected routes: /bookmarks, /alerts, /read-later, /insights, /settings, /sources. Public routes: /feed, /search. Sign-in with Google working."

---

## Step 3 — Rate limiting with Upstash Redis

**What to build:**
Prevent abuse. Per-user and per-IP limits on expensive endpoints.

**Install:**
```
upstash-ratelimit==1.0.0
redis==5.0.4
```

**Create Upstash Redis database** at upstash.com. Get REST URL and token.

**`.env` additions:**
```ini
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxxxxxxxxxxxx
```

**`backend/ratelimit.py`:**
```python
from upstash_ratelimit import Ratelimit, SlidingWindow
from upstash_redis import Redis
import os

redis = Redis(
    url=os.getenv("UPSTASH_REDIS_REST_URL"),
    token=os.getenv("UPSTASH_REDIS_REST_TOKEN")
)

# Different limiters for different endpoint costs
limiters = {
    "api_general":   Ratelimit(redis, SlidingWindow(200, "1h")),   # 200 req/hr per user
    "crawl_manual":  Ratelimit(redis, SlidingWindow(5,   "1h")),   # 5 manual crawls/hr
    "search":        Ratelimit(redis, SlidingWindow(60,  "1m")),   # 60 searches/min
    "digest_send":   Ratelimit(redis, SlidingWindow(3,   "1d")),   # 3 digest sends/day
}

async def check_rate_limit(limiter_name: str, identifier: str):
    """
    identifier: user_id for authed endpoints, IP for public ones.
    Raises HTTP 429 if limit exceeded.
    Returns remaining count in response header.
    """
    limiter = limiters[limiter_name]
    result = limiter.limit(identifier)
    if not result.allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Try again later.",
            headers={"Retry-After": str(result.reset_after_ms // 1000)}
        )
    return result
```

**Apply to endpoints:**
```python
# Manual crawl — per authenticated user
@router.post("/api/crawl")
async def trigger_crawl(
    request: Request,
    user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    await check_rate_limit("crawl_manual", user["sub"])
    # ... rest of handler

# Search — per IP (public endpoint)
@router.get("/api/search")
async def search(request: Request, q: str, ...):
    client_ip = request.client.host
    await check_rate_limit("search", client_ip)
    # ... rest of handler
```

**Add rate limit headers to responses:**
```python
# FastAPI middleware to add headers:
X-RateLimit-Remaining: {result.remaining}
X-RateLimit-Reset: {result.reset_after_ms}
```

**✅ Step 3 verification checklist:**
- [ ] Upstash Redis database created and REST URL/token in `.env`
- [ ] `POST /api/crawl` more than 5 times in an hour returns `429` on the 6th call
- [ ] `429` response includes `Retry-After` header
- [ ] `GET /api/search` rate limit: 60/min per IP
- [ ] Rate limit state persists across server restarts (it's in Redis, not memory)
- [ ] Valid requests still go through normally (not over-blocking)
- [ ] Rate limit headers present on limited endpoints (`X-RateLimit-Remaining`)

**📋 Report when done:**
> "Step 3 complete. Upstash Redis rate limiting active. Limits: general API 200/hr, manual crawl 5/hr, search 60/min, digest 3/day. Per-user for authed endpoints, per-IP for public. 429 responses include Retry-After header. State persists in Upstash Redis."

---

## Step 4 — Security hardening

**What to build:**
Lock down the API before it goes public. This is non-negotiable before deployment.

**4a — Security headers middleware:**
```python
# backend/middleware/security.py
from starlette.middleware.base import BaseHTTPMiddleware

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        # Only add HSTS in production (HTTPS)
        if os.getenv("ENVIRONMENT") == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response
```

**4b — CORS lockdown:**
```python
# Development: allow localhost:5173
# Production: allow only your Vercel domain
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
```

**4c — Input validation (already using Pydantic — audit these):**
- All string inputs: max length constraints
- URL inputs: validate with `pydantic.AnyHttpUrl`
- Numeric inputs: min/max bounds
- Ensure no endpoint accepts arbitrary SQL or shell strings

**4d — Dependency audit:**
```bash
pip install pip-audit
pip-audit                     # scan for known CVEs in installed packages
npm audit                     # scan frontend deps
npm audit fix                 # auto-fix where possible
```
Fix or document any HIGH or CRITICAL findings before deploying.

**4e — Secrets audit:**
```bash
# Ensure nothing sensitive is in git history
git log --all --full-history -- "*.env"   # should return nothing
git grep -r "sk-" .                        # OpenAI keys
git grep -r "re_" .                        # Resend keys
git grep -r "clerk_" .                     # Clerk secrets
```

Verify `.gitignore` contains:
```
.env
.env.*
*.db
chroma_db/
__pycache__/
node_modules/
.venv/
venv/
```

**4f — Health check endpoint:**
```python
@app.get("/health")
async def health_check(db: Session = Depends(get_db)):
    """
    Returns 200 if everything is healthy.
    Used by Railway for health checks and auto-restart.
    """
    try:
        # Verify DB connection
        db.execute(text("SELECT 1"))
        article_count = db.query(func.count(Article.id)).scalar()
        return {
            "status": "healthy",
            "database": "connected",
            "articles": article_count,
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Unhealthy: {str(e)}")
```

**✅ Step 4 verification checklist:**
- [ ] `curl -I http://localhost:8000/api/articles` shows security headers
- [ ] `X-Frame-Options: DENY` present
- [ ] `X-Content-Type-Options: nosniff` present
- [ ] CORS only allows your origin — test by sending request from a different origin
- [ ] `pip-audit` returns no HIGH/CRITICAL vulnerabilities
- [ ] `npm audit` returns no HIGH/CRITICAL vulnerabilities
- [ ] `.env` is confirmed NOT in git history
- [ ] `GET /health` returns `{"status": "healthy", "database": "connected", ...}`
- [ ] `GET /health` returns 503 when DB is unreachable (test by using wrong DB URL temporarily)
- [ ] All Pydantic models have explicit max_length on string fields

**📋 Report when done:**
> "Step 4 complete. Security headers middleware added (6 headers). CORS locked to production origin. pip-audit: [N] vulnerabilities found, [N] fixed. npm audit: [N] fixed. .env confirmed absent from git history. /health endpoint live — returns DB connection status and article count."

---

## Step 5 — Deploy backend to Railway

**What to build:**
Deploy the FastAPI backend as a persistent service on Railway.

**Pre-deployment files to create:**

`backend/Procfile`:
```
web: uvicorn main:app --host 0.0.0.0 --port $PORT
```

`backend/runtime.txt`:
```
python-3.11.9
```

`backend/railway.json`:
```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "healthcheckPath": "/health",
    "healthcheckTimeout": 30,
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 3
  }
}
```

**Railway deployment steps:**
1. Push your code to GitHub (backend folder)
2. Create new Railway project → "Deploy from GitHub repo"
3. Select your repo → set root directory to `backend/`
4. Add all environment variables in Railway dashboard:

```ini
DATABASE_URL=postgresql://...     (from Neon)
CLERK_DOMAIN=your-app.clerk.accounts.dev
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
RESEND_API_KEY=re_...
DIGEST_EMAIL_TO=you@email.com
ALLOWED_ORIGINS=https://your-app.vercel.app
ENVIRONMENT=production
```

5. Railway auto-detects Python and installs from `requirements.txt`
6. First deploy triggers: Alembic migration → seed sources → first crawl

**Update `main.py` for production:**
```python
# Disable Swagger UI in production (security)
if os.getenv("ENVIRONMENT") == "production":
    app = FastAPI(docs_url=None, redoc_url=None)
else:
    app = FastAPI()
```

**ChromaDB in production:**
Railway's filesystem is ephemeral — ChromaDB's local `./chroma_db` folder won't persist across deploys. Solutions:

Option A (recommended for now): **Recompute embeddings on each deploy**
- On startup, check if ChromaDB collection is empty → re-embed all articles
- Slow (minutes) but simple and free
- Add startup log: "ChromaDB empty — recomputing embeddings for [N] articles"

Option B (future): Move to a hosted vector DB (Pinecone free tier or Qdrant Cloud)

For now, implement Option A with a clear comment that Option B is the production upgrade path.

**✅ Step 5 verification checklist:**
- [ ] Railway deployment succeeds (green status in dashboard)
- [ ] `https://your-app.railway.app/health` returns `{"status": "healthy"}`
- [ ] `https://your-app.railway.app/api/articles` returns articles (from Neon)
- [ ] `https://your-app.railway.app/docs` returns 404 (Swagger disabled in prod)
- [ ] Railway logs show: DB connected, sources seeded, crawler started
- [ ] Railway logs show: no errors in first crawl run
- [ ] Alembic migrations ran automatically on deploy
- [ ] Environment variables are set — none are hardcoded in source

**📋 Report when done:**
> "Step 5 complete. FastAPI deployed to Railway. URL: https://[app].railway.app. Health check: passing. Swagger UI: disabled in production. ChromaDB: recomputes on deploy (Option A). First crawl: completed — [N] articles in Neon. Alembic migration: auto-ran on deploy."

---

## Step 6 — Deploy frontend to Vercel

**What to build:**
Deploy the React + Vite frontend to Vercel. Update all API references to point to Railway.

**Update API base URL:**
```js
// frontend/src/lib/api.js
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const api = axios.create({
  baseURL: API_BASE,
})
```

Remove the Vite proxy — it's only for local dev. In production, the frontend calls Railway directly.

**`frontend/.env.production`:**
```ini
VITE_API_URL=https://your-app.railway.app
VITE_CLERK_PUBLISHABLE_KEY=pk_live_xxxxxxxxxxxx
```

**`frontend/vercel.json`:**
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/" }
  ]
}
```
This ensures Wouter client-side routing works on Vercel (all paths serve `index.html`).

**Vercel deployment steps:**
1. Push frontend to GitHub
2. Import project at vercel.com → select repo → set root to `frontend/`
3. Framework preset: Vite
4. Add environment variables:
   ```
   VITE_API_URL=https://your-app.railway.app
   VITE_CLERK_PUBLISHABLE_KEY=pk_live_xxxxxxxxxxxx
   ```
5. Deploy

**Update Clerk dashboard:**
- Add your Vercel URL to Clerk's allowed redirect URLs
- Add your Vercel URL to `ALLOWED_ORIGINS` in Railway env vars

**Update CORS on backend:**
```ini
# In Railway env vars:
ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:5173
```

**✅ Step 6 verification checklist:**
- [ ] Vercel deployment succeeds (green status)
- [ ] `https://your-app.vercel.app` loads the feed page
- [ ] Feed shows articles fetched from Railway backend
- [ ] `Cmd+K` search works in production
- [ ] Sign in with Google works end-to-end (Clerk → redirect back → Navbar shows avatar)
- [ ] Bookmarking an article works and persists (check Neon DB)
- [ ] `/bookmarks` page shows the bookmarked article after page refresh
- [ ] No CORS errors in browser console
- [ ] Vercel URL is in Clerk's allowed redirect URLs
- [ ] Direct navigation to `/bookmarks` works (Wouter + vercel.json rewrite)

**📋 Report when done:**
> "Step 6 complete. Frontend deployed to Vercel. URL: https://[app].vercel.app. CORS: Vercel URL allowed on Railway. Clerk: Vercel URL added to allowed redirects. Wouter routing: working via vercel.json rewrite. End-to-end flow tested: sign in → feed → bookmark → /bookmarks → persists."

---

## Step 7 — Sentry error monitoring

**What to build:**
Catch and track errors in production before users report them.

**Backend:**
```bash
pip install sentry-sdk[fastapi]==2.7.0
```

```python
# In main.py — before app creation:
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

sentry_sdk.init(
    dsn=os.getenv("SENTRY_DSN"),
    integrations=[FastApiIntegration(), SqlalchemyIntegration()],
    traces_sample_rate=0.1,      # 10% of requests traced (performance)
    profiles_sample_rate=0.1,
    environment=os.getenv("ENVIRONMENT", "development"),
    # Don't send events in development
    before_send=lambda event, hint: event if os.getenv("ENVIRONMENT") == "production" else None
)
```

**Frontend:**
```bash
npm install @sentry/react
```

```jsx
// In main.jsx:
import * as Sentry from "@sentry/react"

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,
  enabled: import.meta.env.PROD,   // only in production build
})
```

**Add to `.env` / Railway / Vercel:**
```ini
SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx       # backend
VITE_SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx  # frontend (can be same project)
```

**What Sentry will catch automatically:**
- Unhandled exceptions in FastAPI routes
- SQLAlchemy query errors
- React component crashes (with Error Boundary)
- Failed API calls from the frontend

**✅ Step 7 verification checklist:**
- [ ] Sentry project created at sentry.io
- [ ] Backend: DSN in Railway env vars
- [ ] Frontend: DSN in Vercel env vars
- [ ] Test: add a temporary `raise Exception("test sentry")` to `/health`, call it, see event in Sentry dashboard, then remove
- [ ] Sentry dashboard shows the test error with full stack trace
- [ ] `traces_sample_rate=0.1` — not 1.0 (would be expensive at scale)
- [ ] `enabled: import.meta.env.PROD` — Sentry NOT active in local dev

**📋 Report when done:**
> "Step 7 complete. Sentry integrated. Backend: FastAPI + SQLAlchemy integrations. Frontend: @sentry/react. Traces sample rate: 10%. Test error sent and visible in Sentry dashboard. Disabled in local dev. DSNs in Railway and Vercel env vars."

---

## Final system check — Phase 4 done ✅

### Infrastructure
- [ ] Neon Postgres: all tables present, GIN index on search_vector
- [ ] Railway: backend deployed, health check passing, auto-restart on failure
- [ ] Vercel: frontend deployed, Wouter routing working
- [ ] Upstash Redis: rate limiting active
- [ ] Clerk: Google OAuth working, JWKS verification active
- [ ] Sentry: error tracking active in production

### Security
- [ ] No secrets in git history
- [ ] CORS locked to production domain
- [ ] Security headers on all responses
- [ ] Swagger UI disabled in production
- [ ] pip-audit and npm audit: no HIGH/CRITICAL issues
- [ ] Rate limiting: 429s fire correctly
- [ ] JWT verification: 401 on missing/invalid token

### Multi-user
- [ ] Two separate accounts have isolated bookmarks
- [ ] Article feed is public (no auth required)
- [ ] UserArticleState scoping correct — no cross-user data leakage

### End-to-end smoke test (do this last)
1. Open Vercel URL in incognito
2. Sign up with a new Google account
3. See the feed with articles from all sources
4. Cmd+K → search "GPT" → results appear with highlights
5. Bookmark an article → go to /bookmarks → it's there
6. Add to read-later → go to /read-later → it's there
7. Check /alerts → empty (no bookmarks yet to train profile, that's correct)
8. Go to /insights → stats update
9. Sign out → /bookmarks returns 401 (check network tab)
10. Sign back in → bookmarks still there

---

## Final report format

```
Phase 4 complete ✅

Infrastructure:
- Database: Neon (serverless Postgres) — [N] articles, [N] users
- Backend: Railway — https://[app].railway.app
- Frontend: Vercel — https://[app].vercel.app
- Auth: Clerk — Google OAuth active
- Rate limiting: Upstash Redis — 4 limiters active
- Errors: Sentry — tracking active

Security:
- Secrets: confirmed absent from git
- CORS: locked to Vercel domain
- Headers: 5 security headers on all responses
- Swagger: disabled in production
- Audit: pip-audit ✅, npm audit ✅

Multi-user:
- UserArticleState: per-user bookmarks/read/read-later
- Alert rules: per-user
- Public feed: no auth required
- Protected routes: bookmarks, alerts, read-later, insights, settings, sources

End-to-end smoke test: ✅ all 10 steps passed

Ready for Phase 5: AI summaries, daily briefings, and RAG chat over bookmarks.
```
