# AI Pulse — Phase 2 Master Build Prompt
## Smart Alerts + Personalization

> Paste this into a new Claude Code session. Phase 1 must be complete and running before starting here.
> Work one step at a time. Do not proceed until the verification checklist for each step passes.

---

## What Phase 2 Adds

Phase 1 gave you a working feed and bookmarks. Phase 2 makes the app intelligent:

1. **Embedding engine** — every article gets a vector embedding on ingest
2. **Preference profile** — your bookmarks are analysed to understand your interests
3. **Similarity scoring** — new articles are scored against your preference profile
4. **In-app alerts** — high-score articles surface as "You'll want to read this"
5. **Email digest** — weekly summary of top articles, sent via Resend
6. **Alert controls** — threshold slider, mute topics, alert history

**New stack additions:**
- `sentence-transformers` — local embeddings (no API cost, runs on CPU fine)
- `numpy` — cosine similarity scoring
- `chromadb` — vector store for article embeddings (matches your Story Brain stack)
- `resend` — email digest delivery
- `apscheduler` — already installed, add weekly digest job

---

## Step 1 — Install new dependencies + extend DB schema

**What to build:**
Add new packages and extend the database with two new tables.

**Add to `requirements.txt` and install:**
```
sentence-transformers==3.0.1
chromadb==0.5.3
numpy==1.26.4
resend==2.3.0
```

**New SQLAlchemy models to add to `models.py`:**

```python
# AlertRule — what the user wants to be alerted about
class AlertRule(Base):
    __tablename__ = "alert_rule"
    id: int (PK, autoincrement)
    label: str                    # user-facing name e.g. "LLM research"
    source_article_ids: str       # comma-separated article IDs that define this interest
    embedding_centroid: str       # JSON-serialised numpy array (the averaged embedding)
    threshold: float              # similarity score to trigger alert (default 0.75)
    is_active: bool (default True)
    created_at: datetime
    muted_until: datetime | None  # user can snooze alerts

# Alert — a triggered alert for a specific article
class Alert(Base):
    __tablename__ = "alert"
    id: int (PK, autoincrement)
    article_id: int (FK → article.id)
    alert_rule_id: int (FK → alert_rule.id)
    similarity_score: float
    is_read: bool (default False)
    triggered_at: datetime
```

**Extend `Article` model — add one field:**
```python
embedding_computed: bool (default False)   # flag: has this article been embedded yet
```

Run `alembic` migration OR drop and recreate the DB (Phase 1 data is throwaway — just recreate):
```bash
# Option A — simplest for dev: delete and recreate
rm backend/ai_pulse.db
# restart uvicorn — DB recreates with new schema, sources re-seed, crawler re-runs
```

**✅ Step 1 verification checklist:**
- [ ] `pip install sentence-transformers chromadb numpy resend` completes
- [ ] `from sentence_transformers import SentenceTransformer` imports without error in Python shell
- [ ] `import chromadb` imports without error
- [ ] FastAPI restarts cleanly — no SQLAlchemy errors
- [ ] `sqlite3 ai_pulse.db .tables` shows: `article`, `crawler_source`, `alert_rule`, `alert`
- [ ] `article` table now has `embedding_computed` column
- [ ] Crawler re-runs on startup and repopulates articles

**📋 Report when done:**
> "Step 1 complete. Dependencies installed: sentence-transformers 3.0.1, chromadb 0.5.3, numpy 1.26.4, resend 2.3.0. DB schema extended: alert_rule table (6 fields), alert table (6 fields), article.embedding_computed added. DB recreated cleanly — [N] articles re-crawled."

---

## Step 2 — Embedding engine

**What to build:**
A service that computes embeddings for articles and stores them in ChromaDB.

**Create `backend/embeddings.py`:**

```python
"""
Embedding service for AI Pulse.
Uses sentence-transformers (local, no API key needed).
Model: all-MiniLM-L6-v2 (fast, good quality, 384 dimensions)
Stores embeddings in ChromaDB collection: "articles"
"""

from sentence_transformers import SentenceTransformer
import chromadb
import numpy as np

# Initialise once at module level (expensive to reload)
_model = None
_chroma_client = None
_collection = None

def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model

def get_collection():
    global _chroma_client, _collection
    if _chroma_client is None:
        _chroma_client = chromadb.PersistentClient(path="./chroma_db")
        _collection = _chroma_client.get_or_create_collection(
            name="articles",
            metadata={"hnsw:space": "cosine"}
        )
    return _collection

def embed_text(text: str) -> list[float]:
    """Embed a single string. Returns a 384-dim vector."""
    model = get_model()
    return model.encode(text, normalize_embeddings=True).tolist()

def embed_article(article) -> list[float]:
    """
    Combine title + summary for richer embedding.
    Format: "[title]. [summary]" — truncated to 512 tokens.
    """
    text = f"{article.title}. {article.summary or ''}"[:2000]
    return embed_text(text)

def upsert_article_embedding(article, embedding: list[float]):
    """Store article embedding in ChromaDB."""
    collection = get_collection()
    collection.upsert(
        ids=[str(article.id)],
        embeddings=[embedding],
        metadatas=[{
            "title": article.title,
            "source_name": article.source_name,
            "url": article.url,
        }]
    )

def compute_centroid(embeddings: list[list[float]]) -> list[float]:
    """
    Average multiple embeddings into one centroid vector.
    Normalise the result so cosine similarity works correctly.
    """
    arr = np.array(embeddings)
    centroid = arr.mean(axis=0)
    centroid = centroid / np.linalg.norm(centroid)
    return centroid.tolist()

def cosine_similarity(a: list[float], b: list[float]) -> float:
    """Compute cosine similarity between two normalised vectors."""
    return float(np.dot(np.array(a), np.array(b)))
```

**Create `backend/tasks/embed_articles.py`:**
```python
"""
Background task: embed all articles that have embedding_computed=False.
Runs after every crawl.
Processes in batches of 32 to avoid memory spikes.
"""

async def embed_unprocessed_articles(db: Session):
    unembedded = db.query(Article).filter(Article.embedding_computed == False).all()
    if not unembedded:
        return

    model = get_model()
    texts = [f"{a.title}. {a.summary or ''}"[:2000] for a in unembedded]

    # Batch encode — much faster than one-by-one
    embeddings = model.encode(texts, normalize_embeddings=True, batch_size=32, show_progress_bar=False)

    collection = get_collection()
    for article, embedding in zip(unembedded, embeddings):
        collection.upsert(
            ids=[str(article.id)],
            embeddings=[embedding.tolist()],
            metadatas=[{"title": article.title, "source_name": article.source_name, "url": article.url}]
        )
        article.embedding_computed = True

    db.commit()
    print(f"[Embeddings] Computed {len(unembedded)} new article embeddings")
```

**Wire into the crawler:** after `run_all_crawlers()` completes, call `embed_unprocessed_articles(db)`.

**✅ Step 2 verification checklist:**
- [ ] `./chroma_db/` directory is created after first embed run
- [ ] Console shows `[Embeddings] Computed N new article embeddings` after crawl
- [ ] `article.embedding_computed` is `True` for processed articles (check DB)
- [ ] `get_collection().count()` in Python shell returns same number as embedded articles
- [ ] No out-of-memory errors (MiniLM is small — should use <500MB RAM)
- [ ] Second crawl run: only newly added articles get embedded (not re-processing old ones)

**📋 Report when done:**
> "Step 2 complete. Embedding engine live. Model: all-MiniLM-L6-v2 (384 dimensions). ChromaDB collection 'articles' created at `./chroma_db`. [N] articles embedded on first pass. Batch size: 32. Incremental — only new articles embedded on subsequent crawls."

---

## Step 3 — Preference profile builder

**What to build:**
When the user bookmarks articles, we build an `AlertRule` that captures their interest as an embedding centroid.

**Create `backend/routers/alerts.py`:**

```
POST /api/alerts/rules
     Body: { label: str, article_ids: list[int], threshold: float = 0.75 }
     - Fetch embeddings for given article_ids from ChromaDB
     - Compute centroid of those embeddings
     - Create AlertRule row with serialised centroid (json.dumps)
     - Return created AlertRule

GET  /api/alerts/rules
     Returns all active AlertRules

PATCH /api/alerts/rules/{id}
      Body: { threshold?: float, is_active?: bool, muted_until?: datetime }
      Update rule settings

DELETE /api/alerts/rules/{id}
        Soft delete (set is_active=False)

GET  /api/alerts
     Returns all Alert rows, joined with Article and AlertRule
     Query params: unread_only (bool, default true)
     Ordered by triggered_at DESC

PATCH /api/alerts/{id}/read
      Mark a single alert as read
```

**Auto-rule creation on bookmark:**
Extend `POST /api/bookmarks/{article_id}` to also:
1. Check if there's an existing AlertRule called `"Auto: [source_name]"` for this article's source
2. If yes: add the article's embedding to it and recompute centroid
3. If no: create one with just this article's embedding and threshold=0.75
4. This means bookmarking automatically builds your preference profile — zero manual setup

**✅ Step 3 verification checklist:**
- [ ] `POST /api/alerts/rules` with 2–3 article IDs returns an AlertRule with a non-null `embedding_centroid`
- [ ] Bookmarking an article in the frontend auto-creates or updates an AlertRule (check DB)
- [ ] `GET /api/alerts/rules` lists all rules
- [ ] `PATCH /api/alerts/rules/1` with `{"threshold": 0.8}` updates the DB
- [ ] `DELETE /api/alerts/rules/1` sets `is_active=False` (not hard delete)
- [ ] No crash when bookmarking an article whose embedding hasn't been computed yet (handle gracefully — skip rule update, log warning)

**📋 Report when done:**
> "Step 3 complete. Preference profile builder live. AlertRule auto-created/updated on bookmark. 6 alert endpoints added. Centroid computation: numpy mean + L2 normalisation. Graceful skip if article not yet embedded."

---

## Step 4 — Similarity scoring + alert triggering

**What to build:**
After each crawl, score all new articles against all active AlertRules and create Alert rows for matches.

**Create `backend/tasks/score_articles.py`:**

```python
"""
After every crawl + embed cycle, score new articles against alert rules.
"""

async def score_and_alert(db: Session):
    # 1. Get all active alert rules
    rules = db.query(AlertRule).filter(AlertRule.is_active == True).all()
    if not rules:
        return

    # 2. Get articles embedded in the last crawl window (last 5 hours)
    cutoff = datetime.utcnow() - timedelta(hours=5)
    recent = db.query(Article).filter(
        Article.embedding_computed == True,
        Article.fetched_at >= cutoff
    ).all()
    if not recent:
        return

    collection = get_collection()
    alerts_created = 0

    for rule in rules:
        # Skip if muted
        if rule.muted_until and rule.muted_until > datetime.utcnow():
            continue

        centroid = json.loads(rule.embedding_centroid)

        for article in recent:
            # Get article embedding from ChromaDB
            result = collection.get(ids=[str(article.id)], include=["embeddings"])
            if not result["embeddings"]:
                continue

            embedding = result["embeddings"][0]
            score = cosine_similarity(centroid, embedding)

            if score >= rule.threshold:
                # Check: has this article already triggered this rule?
                existing = db.query(Alert).filter(
                    Alert.article_id == article.id,
                    Alert.alert_rule_id == rule.id
                ).first()
                if existing:
                    continue

                alert = Alert(
                    article_id=article.id,
                    alert_rule_id=rule.id,
                    similarity_score=round(score, 4),
                    triggered_at=datetime.utcnow()
                )
                db.add(alert)
                alerts_created += 1

    db.commit()
    print(f"[Alerts] Created {alerts_created} new alerts from {len(recent)} recent articles")
```

**Wire into the post-crawl pipeline:**
```python
# In scheduler.py run_crawl_job():
await run_all_crawlers(db)
await embed_unprocessed_articles(db)
await score_and_alert(db)          # ← add this
```

**✅ Step 4 verification checklist:**
- [ ] After a crawl, `Alert` table has rows (if you have bookmarks + alert rules)
- [ ] Each Alert has a `similarity_score` between 0 and 1
- [ ] No duplicate alerts for the same article + rule combination
- [ ] Muted rules are skipped (test: set `muted_until` to future datetime, confirm no alerts)
- [ ] Console shows `[Alerts] Created N new alerts` after each crawl
- [ ] `GET /api/alerts` returns alerts with article title and rule label joined

**📋 Report when done:**
> "Step 4 complete. Scoring pipeline wired into crawl cycle: crawl → embed → score. Cosine similarity vs. rule centroids. Dedup: no repeated alerts per article+rule pair. Mute support working. [N] alerts created on first scoring run."

---

## Step 5 — Frontend: alerts UI

**What to build:**
Surface alerts in the app so the user can see and act on them.

**Add route `/alerts` to Wouter router.**

**`AlertBadge` in Navbar:**
- Show unread alert count as a red badge on a bell icon
- Fetch from `GET /api/alerts?unread_only=true`
- Poll every 60 seconds (React Query `refetchInterval: 60000`)
- Clicking the bell navigates to `/alerts`

**`AlertsPage.jsx`:**
- Header: "Alerts" + unread count badge
- Each alert renders as a card:
  - Article title (linked)
  - Source badge
  - Rule that triggered it (e.g. "Auto: TechCrunch AI")
  - Similarity score as a visual bar (e.g. 87% match)
  - "Mark read" button
  - "Open article" button → opens URL in new tab AND marks article as read
- "Mark all read" button at top
- Empty state: "No alerts yet — bookmark some articles to build your preference profile"

**`AlertRulesPanel.jsx` (accessible via Settings icon or `/settings` route):**
- List all AlertRules
- Show label, threshold slider (0.5–0.95, step 0.05), active toggle, mute button
- "Delete rule" button (soft delete)
- This lets the user tune sensitivity without touching code

**Navbar update:**
- Add "Alerts" link with unread badge
- Links: Feed | Bookmarks | Alerts

**✅ Step 5 verification checklist:**
- [ ] Bell icon in Navbar shows unread count (updates every 60s)
- [ ] `/alerts` page loads and shows alert cards
- [ ] Similarity score bar renders correctly (e.g. 0.82 → "82% match")
- [ ] "Mark read" marks the alert and removes the unread badge count
- [ ] "Open article" opens the article URL and marks it as read simultaneously
- [ ] "Mark all read" clears all unread alerts
- [ ] Empty state renders when no alerts exist
- [ ] `/settings` (or panel) shows AlertRules with threshold slider
- [ ] Changing threshold slider calls `PATCH /api/alerts/rules/{id}`
- [ ] Toggling a rule off (is_active=false) means it stops appearing in scoring

**📋 Report when done:**
> "Step 5 complete. Alerts UI live at `/alerts`. Bell badge in Navbar polling every 60s. Alert cards with similarity score bars. Mark read / mark all read working. AlertRulesPanel at `/settings` — threshold slider and active toggle wired to API."

---

## Step 6 — Weekly email digest

**What to build:**
A weekly email summarising top articles, sent via Resend.

**Setup:**
1. Create a free account at [resend.com](https://resend.com) — free tier: 3,000 emails/month
2. Get an API key → add to `.env`:
   ```
   RESEND_API_KEY=re_xxxxxxxxxxxx
   DIGEST_EMAIL_TO=your@email.com
   ```

**Create `backend/tasks/digest.py`:**

```python
"""
Weekly digest email.
Sends top 10 articles from the past 7 days, ranked by:
  1. Triggered alerts (personalised picks) first
  2. Then most recent unread articles
"""
import resend
from datetime import datetime, timedelta

async def send_weekly_digest(db: Session):
    # 1. Top alerted articles (last 7 days, highest similarity score)
    week_ago = datetime.utcnow() - timedelta(days=7)
    top_alerted = (
        db.query(Alert)
        .filter(Alert.triggered_at >= week_ago)
        .order_by(Alert.similarity_score.desc())
        .limit(5)
        .all()
    )

    # 2. Fill remaining slots with recent unread articles
    alerted_ids = [a.article_id for a in top_alerted]
    recent_unread = (
        db.query(Article)
        .filter(
            Article.is_read == False,
            Article.fetched_at >= week_ago,
            ~Article.id.in_(alerted_ids)
        )
        .order_by(Article.fetched_at.desc())
        .limit(5)
        .all()
    )

    # 3. Build HTML email
    html = build_digest_html(top_alerted, recent_unread)

    # 4. Send via Resend
    resend.api_key = os.getenv("RESEND_API_KEY")
    resend.Emails.send({
        "from": "AI Pulse <digest@yourdomain.com>",
        "to": os.getenv("DIGEST_EMAIL_TO"),
        "subject": f"Your AI Pulse Weekly — {datetime.now().strftime('%b %d')}",
        "html": html,
    })
    print(f"[Digest] Weekly email sent to {os.getenv('DIGEST_EMAIL_TO')}")

def build_digest_html(alerted: list, recent: list) -> str:
    """
    Clean, readable HTML email.
    Section 1: "Picked for you" — alerted articles with match %
    Section 2: "This week in AI" — recent unread articles
    Each item: title (linked), source, one-line summary.
    """
    # Build HTML string — keep it simple, inline styles for email client compat
    ...
```

**Wire digest into APScheduler:**
```python
scheduler.add_job(
    run_digest_job,
    trigger='cron',
    day_of_week='sun',
    hour=9,
    minute=0,
    id='weekly_digest',
    replace_existing=True
)
```

**Add manual trigger endpoint:**
```
POST /api/digest/send
     Triggers digest immediately (for testing)
     Returns: { message: "Digest sent to your@email.com" }
```

**✅ Step 6 verification checklist:**
- [ ] `RESEND_API_KEY` and `DIGEST_EMAIL_TO` are in `.env` and loading via `python-dotenv`
- [ ] `POST /api/digest/send` sends the email (check inbox)
- [ ] Email has two sections: "Picked for you" and "This week in AI"
- [ ] Article titles are linked to their original URLs
- [ ] Email renders correctly in Gmail (test with Gmail)
- [ ] Scheduler shows `weekly_digest` job in APScheduler job list
- [ ] No crash if there are 0 alerted articles (graceful empty section)

**📋 Report when done:**
> "Step 6 complete. Weekly digest wired. Delivery: Resend (free tier). Schedule: Sundays 9am. Manual trigger: `POST /api/digest/send`. Email sections: 'Picked for you' (top alerted) + 'This week in AI' (recent unread). Tested — email received in inbox."

---

## Step 7 — Preference insights page (bonus UX)

**What to build:**
A simple visual showing the user what the app has learned about them.

**Route:** `/insights` (or add as a section in `/settings`)

**`InsightsPage.jsx` — three panels:**

**Panel 1: Your interests**
- List all AlertRules as interest tags
- Each tag shows: label, article count that shaped it, current threshold
- Example: `LLM research · 12 articles · 75% threshold`

**Panel 2: Top sources**
- Bar chart (use `recharts` BarChart) showing bookmarks per source
- Fetch from `GET /api/bookmarks` and count by `source_name` client-side

**Panel 3: Reading activity**
- Simple stat cards:
  - Total articles seen
  - Articles read
  - Articles bookmarked
  - Alerts triggered this week
- Fetch from new endpoint: `GET /api/stats`

**New backend endpoint:**
```
GET /api/stats
    Returns:
    {
      total_articles: int,
      total_read: int,
      total_bookmarked: int,
      alerts_this_week: int,
      top_sources: [{ source_name, count }]   # top 5 by article count
    }
```

**✅ Step 7 verification checklist:**
- [ ] `/insights` page loads without errors
- [ ] Interest tags list all AlertRules with correct article counts
- [ ] Bar chart renders with correct source names and bookmark counts
- [ ] Stat cards show real numbers from the DB
- [ ] `GET /api/stats` returns correct counts (verify against DB directly)
- [ ] Page handles the zero-data state gracefully (no bookmarks yet)

**📋 Report when done:**
> "Step 7 complete. Insights page live at `/insights`. Three panels: interests (alert rules), top sources (recharts bar), reading stats. New endpoint: `GET /api/stats` returning 5 fields. Navbar updated with Insights link."

---

## Final system check — Phase 2 done ✅

### Backend
- [ ] 4 new tables/columns: `alert_rule`, `alert`, `article.embedding_computed`
- [ ] ChromaDB collection `articles` populated with embeddings
- [ ] Post-crawl pipeline: crawl → embed → score → (weekly digest on schedule)
- [ ] 8 new endpoints: alert rules (5) + alerts (2) + stats (1)
- [ ] `.env` has `RESEND_API_KEY` and `DIGEST_EMAIL_TO`
- [ ] No unhandled exceptions in any pipeline stage

### Frontend
- [ ] `/alerts` page with similarity score bars
- [ ] Bell badge in Navbar with live unread count
- [ ] `/settings` with AlertRules threshold sliders
- [ ] `/insights` with recharts bar chart and stat cards
- [ ] Navbar: Feed | Bookmarks | Alerts | Insights

### Intelligence
- [ ] Bookmarking an article auto-creates/updates an AlertRule
- [ ] New articles get scored after every crawl
- [ ] Similarity threshold is tunable per rule from the UI
- [ ] Muting a rule stops alerts without deleting it

---

## Final report format

```
Phase 2 complete ✅

Embedding engine:
- Model: all-MiniLM-L6-v2 (384 dims, local, no API key)
- ChromaDB: [N] articles embedded
- Batch size: 32

Personalization:
- Alert rules: [N] auto-created from bookmarks
- Alerts triggered: [N] on first scoring run
- Threshold default: 0.75

Email digest:
- Provider: Resend (free tier)
- Schedule: Sundays 9am
- Manual trigger: POST /api/digest/send ✅

New endpoints (8):
- GET/POST/PATCH/DELETE /api/alerts/rules
- GET/PATCH /api/alerts, /api/alerts/{id}/read
- GET /api/stats
- POST /api/digest/send

Frontend pages (4 total now):
- / Feed
- /bookmarks Bookmarks
- /alerts Alerts (with bell badge)
- /insights Insights
- /settings Alert rule controls

Ready for Phase 3: Twitter/X integration + full-text search.
```
