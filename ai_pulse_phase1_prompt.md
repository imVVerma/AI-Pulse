# AI Pulse — Phase 1 Master Build Prompt

> Copy this entire prompt into a new Claude conversation (or Claude Code session) to begin building.
> Each step includes what to build, how to verify it's working, and what to report back when done.

---

## Project Overview

You are building **AI Pulse** — a personal AI news tracker. The user wants a full-stack application that:
- Crawls AI news from RSS feeds and web sources on a schedule
- Displays articles in a clean, readable feed UI
- Lets the user bookmark articles and view them later
- Runs locally in Phase 1 (no auth, no deployment yet)

**Stack:**
- Frontend: React + Vite, Tailwind CSS, shadcn/ui, Wouter (routing)
- Backend: FastAPI (Python), SQLite via SQLAlchemy (local DB for Phase 1)
- Crawler: feedparser (RSS), httpx + BeautifulSoup4 (HTML scraping)
- Scheduler: APScheduler (background refresh every 4 hours)

---

## Execution Order

Work through each step in sequence. Do not skip ahead. After completing each step, run the verification checklist before moving on.

---

## Step 1 — Project scaffold

**What to build:**
Set up the monorepo folder structure and install all dependencies.

```
ai-pulse/
├── backend/
│   ├── main.py
│   ├── database.py
│   ├── models.py
│   ├── schemas.py
│   ├── crawler/
│   │   ├── __init__.py
│   │   ├── rss.py
│   │   └── scraper.py
│   ├── routers/
│   │   ├── articles.py
│   │   └── bookmarks.py
│   ├── scheduler.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── lib/
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
└── README.md
```

**requirements.txt must include:**
```
fastapi==0.111.0
uvicorn[standard]==0.29.0
sqlalchemy==2.0.30
feedparser==6.0.11
httpx==0.27.0
beautifulsoup4==4.12.3
apscheduler==3.10.4
pydantic==2.7.1
python-dotenv==1.0.1
aiofiles==23.2.1
```

**Frontend packages to install:**
```
react, react-dom, wouter, @tanstack/react-query, axios,
tailwindcss, @tailwindcss/vite, shadcn/ui (init),
lucide-react, date-fns, clsx, tailwind-merge
```

**✅ Step 1 verification checklist:**
- [ ] `backend/` folder exists with all subfolders
- [ ] `frontend/` folder exists, Vite dev server starts on `npm run dev` without errors
- [ ] `pip install -r requirements.txt` completes with no errors
- [ ] `uvicorn main:app --reload` starts FastAPI on `http://localhost:8000`
- [ ] `http://localhost:8000/docs` loads the Swagger UI

**📋 Report when done:**
> "Step 1 complete. Project scaffold created. FastAPI running on :8000, Vite on :5173. Dependencies installed: FastAPI 0.111, SQLAlchemy 2.0, feedparser 6.0, APScheduler 3.10."

---

## Step 2 — Database models + SQLite setup

**What to build:**
Define the SQLAlchemy models and create the SQLite database.

**`models.py` — two tables:**

```python
# Article
id: int (PK, autoincrement)
source_name: str          # "TechCrunch", "arXiv", "Anthropic Blog"
source_type: str          # "rss" | "scrape" | "arxiv"
title: str
url: str (unique)
summary: str | None
published_at: datetime | None
fetched_at: datetime      # when we crawled it
is_read: bool (default False)
is_bookmarked: bool (default False)
tags: str | None          # comma-separated, e.g. "LLM,agents"

# CrawlerSource
id: int (PK)
name: str                 # "TechCrunch AI"
url: str                  # RSS feed URL or base URL
source_type: str          # "rss" | "scrape" | "arxiv"
is_active: bool (default True)
last_crawled_at: datetime | None
```

**`database.py`:**
- Use SQLite: `sqlite:///./ai_pulse.db`
- Create engine with `check_same_thread=False`
- Expose `get_db` dependency and `create_all_tables()` function

**On startup (`main.py`):**
- Call `create_all_tables()`
- Seed 8 default sources into `CrawlerSource` if the table is empty:

```python
DEFAULT_SOURCES = [
    {"name": "TechCrunch AI",     "url": "https://techcrunch.com/category/artificial-intelligence/feed/", "source_type": "rss"},
    {"name": "VentureBeat AI",    "url": "https://venturebeat.com/category/ai/feed/",                    "source_type": "rss"},
    {"name": "arXiv cs.AI",       "url": "http://export.arxiv.org/rss/cs.AI",                            "source_type": "arxiv"},
    {"name": "arXiv cs.LG",       "url": "http://export.arxiv.org/rss/cs.LG",                            "source_type": "arxiv"},
    {"name": "Anthropic Blog",    "url": "https://www.anthropic.com/rss.xml",                            "source_type": "rss"},
    {"name": "OpenAI Blog",       "url": "https://openai.com/blog/rss.xml",                              "source_type": "rss"},
    {"name": "Google DeepMind",   "url": "https://deepmind.google/blog/rss.xml",                        "source_type": "rss"},
    {"name": "The Gradient",      "url": "https://thegradient.pub/rss/",                                "source_type": "rss"},
]
```

**✅ Step 2 verification checklist:**
- [ ] `ai_pulse.db` file is created on server start
- [ ] Both tables exist (inspect with `sqlite3 ai_pulse.db .tables`)
- [ ] `CrawlerSource` table has 8 rows after first run
- [ ] No SQLAlchemy errors in the uvicorn console

**📋 Report when done:**
> "Step 2 complete. SQLite database created at `ai_pulse.db`. Two tables: `article` and `crawler_source`. 8 default sources seeded. Models: Article (11 fields), CrawlerSource (6 fields)."

---

## Step 3 — Crawler service

**What to build:**
The crawler fetches articles from all active sources and upserts them into the DB.

**`crawler/rss.py`:**
```python
async def fetch_rss_source(source: CrawlerSource, db: Session) -> int:
    """
    Parse RSS feed at source.url using feedparser.
    For each entry:
      - Skip if article with same URL already exists (dedup by URL)
      - Extract: title, url (entry.link), summary (strip HTML tags),
        published_at (parse entry.published), tags from entry.tags if present
      - Insert new Article row
    Return count of new articles inserted.
    """
```

**`crawler/scraper.py`:**
```python
async def fetch_scraped_source(source: CrawlerSource, db: Session) -> int:
    """
    Use httpx (async) to GET source.url.
    Parse HTML with BeautifulSoup4.
    Extract article links + titles from <a> tags in <article> or <h2>/<h3> elements.
    Dedup by URL, insert new Article rows.
    Return count of new articles inserted.
    """
```

**`crawler/__init__.py`:**
```python
async def run_all_crawlers(db: Session):
    """
    Fetch all active CrawlerSources.
    Route to fetch_rss_source or fetch_scraped_source based on source_type.
    Update source.last_crawled_at after each.
    Log: "Crawled [source.name]: +N new articles"
    """
```

**Important crawler rules:**
- Always deduplicate by URL before inserting
- Strip HTML from summaries using `BeautifulSoup(text, 'html.parser').get_text()`
- Truncate summaries to 500 characters
- Wrap each source fetch in try/except — one broken feed must not crash others
- Add a 1-second delay between source fetches (`asyncio.sleep(1)`)

**✅ Step 3 verification checklist:**
- [ ] `POST /api/crawl` endpoint triggers a manual crawl
- [ ] After crawl, `Article` table has rows (check: `sqlite3 ai_pulse.db "SELECT COUNT(*) FROM article"`)
- [ ] No duplicate URLs in the `article` table
- [ ] Each article has: title, url, source_name, fetched_at populated
- [ ] Broken/unreachable feeds are logged but don't crash the crawl
- [ ] Console shows per-source counts: "Crawled TechCrunch AI: +12 new articles"

**📋 Report when done:**
> "Step 3 complete. Crawler fetching from 8 sources. Manual trigger via `POST /api/crawl`. On first run: [N] total articles inserted. Dedup active — zero duplicate URLs. Per-source logging working. Failed sources handled gracefully."

---

## Step 4 — REST API endpoints

**What to build:**
All the API routes the frontend will consume.

**`routers/articles.py`:**
```
GET  /api/articles
     Query params: page (int, default 1), limit (int, default 20),
                   source (str, optional), unread_only (bool, default false)
     Returns: { items: Article[], total: int, page: int, has_more: bool }

GET  /api/articles/{id}
     Returns: single Article or 404

PATCH /api/articles/{id}/read
      Body: { is_read: bool }
      Marks article as read/unread

GET  /api/crawl/status
     Returns: { sources: [{ name, last_crawled_at, is_active }], total_articles: int }

POST /api/crawl
     Triggers a manual crawl of all sources (runs in background task)
     Returns: { message: "Crawl started" }
```

**`routers/bookmarks.py`:**
```
GET  /api/bookmarks
     Returns all bookmarked articles, newest first

POST /api/bookmarks/{article_id}
     Bookmarks an article (sets is_bookmarked=True)
     Returns updated article

DELETE /api/bookmarks/{article_id}
        Removes bookmark (sets is_bookmarked=False)
        Returns updated article
```

**Schemas (`schemas.py`):**
- `ArticleOut`: all fields, `published_at` as ISO string
- `ArticleListOut`: `{ items, total, page, has_more }`
- `CrawlStatusOut`: `{ sources, total_articles }`

**✅ Step 4 verification checklist:**
- [ ] `GET /api/articles` returns paginated JSON with `items` array
- [ ] `GET /api/articles?source=TechCrunch+AI` filters correctly
- [ ] `PATCH /api/articles/1/read` with `{"is_read": true}` updates the DB
- [ ] `POST /api/bookmarks/1` sets `is_bookmarked=true` on article 1
- [ ] `DELETE /api/bookmarks/1` sets it back to false
- [ ] `GET /api/bookmarks` returns only bookmarked articles
- [ ] All routes visible and testable at `http://localhost:8000/docs`

**📋 Report when done:**
> "Step 4 complete. 7 API endpoints live. Pagination working (page/limit/has_more). Bookmark toggle via POST/DELETE. Manual crawl trigger via POST /api/crawl. All routes tested in Swagger UI."

---

## Step 5 — Scheduled background crawler

**What to build:**
Auto-refresh articles every 4 hours without any user action.

**`scheduler.py`:**
```python
from apscheduler.schedulers.asyncio import AsyncIOScheduler

scheduler = AsyncIOScheduler()

def start_scheduler(app):
    scheduler.add_job(
        run_crawl_job,
        trigger='interval',
        hours=4,
        id='crawler',
        replace_existing=True,
        next_run_time=datetime.now()   # run immediately on startup
    )
    scheduler.start()

async def run_crawl_job():
    db = next(get_db())
    try:
        await run_all_crawlers(db)
    finally:
        db.close()
```

Wire into FastAPI lifespan:
```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    create_all_tables()
    seed_default_sources()
    start_scheduler(app)
    yield
    scheduler.shutdown()
```

**✅ Step 5 verification checklist:**
- [ ] Server starts and immediately triggers one crawl (check console logs)
- [ ] `GET /api/crawl/status` shows `last_crawled_at` for each source
- [ ] No scheduler errors in console
- [ ] After 4 hours (or test with `minutes=1` temporarily), second crawl runs and only new articles are added (no duplicates)

**📋 Report when done:**
> "Step 5 complete. APScheduler running — interval set to 4 hours. Initial crawl fires on startup. `last_crawled_at` updating per source. Lifespan wired correctly — scheduler shuts down cleanly on Ctrl+C."

---

## Step 6 — Frontend: feed page

**What to build:**
The main article feed with filtering, infinite scroll, and mark-as-read.

**Route:** `/` (home, default view)

**Components to build:**

`ArticleCard.jsx`
- Title (linked, opens in new tab)
- Source badge (coloured by source type: rss=blue, arxiv=purple, scrape=gray)
- Published date (relative: "2 hours ago" via date-fns)
- Summary (truncated to 2 lines)
- Bookmark toggle button (filled star = bookmarked, outline = not)
- Unread indicator (left blue border if `is_read === false`)
- On card click: mark as read via `PATCH /api/articles/{id}/read`

`FeedFilters.jsx`
- Source dropdown (populated from unique source_names in the feed)
- "Unread only" toggle
- "Refresh" button → calls `POST /api/crawl` then refetches

`FeedPage.jsx`
- Fetch articles from `GET /api/articles` using React Query
- Implement pagination (Load More button or infinite scroll)
- Show empty state if no articles: "No articles yet — click Refresh to crawl"
- Show loading skeletons while fetching

**State management:**
- Use `@tanstack/react-query` for all server state
- Optimistic updates for bookmark toggle (don't wait for server)

**✅ Step 6 verification checklist:**
- [ ] Feed page loads and displays articles
- [ ] Source badge shows correct source name and colour
- [ ] Clicking an article card marks it as read (left border disappears)
- [ ] Bookmark button toggles immediately (optimistic update)
- [ ] "Unread only" filter works — hides read articles
- [ ] Source dropdown filters to one source
- [ ] "Refresh" button triggers crawl and new articles appear
- [ ] Empty state shows when DB has no articles
- [ ] Loading skeletons show on first load

**📋 Report when done:**
> "Step 6 complete. Feed page live at `/`. ArticleCard renders title, source badge, relative date, summary, bookmark toggle. Filters working (source, unread). Optimistic bookmark updates. React Query caching active. Loading skeletons implemented."

---

## Step 7 — Frontend: bookmarks page

**What to build:**
A dedicated page showing all saved articles.

**Route:** `/bookmarks`

**`BookmarksPage.jsx`:**
- Fetch from `GET /api/bookmarks`
- Same `ArticleCard` component as feed (reuse it)
- Header: "Bookmarks" + count badge
- Empty state: "Nothing saved yet — bookmark articles from the feed"
- Remove bookmark button visible on each card (trash icon or filled star)
- Articles sorted by bookmarked time (newest first — use `fetched_at` as proxy)

**`Navbar.jsx`:**
- Logo: "AI Pulse" (left)
- Nav links: Feed | Bookmarks (with active state)
- Article count badge on Feed link
- Built with Wouter `<Link>` components

**✅ Step 7 verification checklist:**
- [ ] `/bookmarks` route loads correctly
- [ ] Bookmarked articles appear on this page
- [ ] Removing a bookmark on this page removes it from the list immediately
- [ ] Empty state renders when no bookmarks exist
- [ ] Navbar shows correct active link on both routes
- [ ] Navigating Feed → Bookmarks → Feed works without full reload

**📋 Report when done:**
> "Step 7 complete. Bookmarks page live at `/bookmarks`. ArticleCard reused. Remove-bookmark updates list immediately. Navbar with Feed and Bookmarks links. Active link styling working. Wouter routing — no full reloads."

---

## Step 8 — CORS, proxy, and final wiring

**What to build:**
Connect frontend to backend cleanly with no CORS errors.

**Backend — add CORS middleware to `main.py`:**
```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

**Frontend — Vite proxy (`vite.config.js`):**
```js
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:8000',
      changeOrigin: true,
    }
  }
}
```

This means all `fetch('/api/articles')` calls in React go to FastAPI — no hardcoded ports in the frontend code.

**`.env` file in `backend/`:**
```
DATABASE_URL=sqlite:///./ai_pulse.db
ENVIRONMENT=development
```

**✅ Step 8 verification checklist:**
- [ ] No CORS errors in browser console
- [ ] Frontend fetches `/api/articles` and gets data (check Network tab)
- [ ] No hardcoded `localhost:8000` in any frontend file
- [ ] `.env` is in `.gitignore`
- [ ] `README.md` updated with: how to start backend, how to start frontend, what the app does

**📋 Report when done:**
> "Step 8 complete. CORS configured — origins: localhost:5173. Vite proxy active — all `/api/*` calls route to :8000. `.env` in `.gitignore`. README updated with setup instructions."

---

## Final system check — Phase 1 done ✅

Run through this checklist before calling Phase 1 complete:

### Backend
- [ ] FastAPI starts with `uvicorn main:app --reload`
- [ ] SQLite DB auto-creates on first run
- [ ] 8 sources seeded
- [ ] Crawler runs on startup and every 4 hours
- [ ] Manual crawl via `POST /api/crawl`
- [ ] All 7 endpoints return correct data
- [ ] No unhandled exceptions in any crawl run

### Frontend
- [ ] Vite starts with `npm run dev`
- [ ] Feed page shows articles with source badges, dates, summaries
- [ ] Bookmark toggle works — persists across page reload
- [ ] Mark-as-read works — visual state updates immediately
- [ ] Bookmarks page shows saved articles
- [ ] Navbar routes work without full reload
- [ ] No console errors in browser

### Integration
- [ ] No CORS errors
- [ ] Vite proxy routes all `/api` calls correctly
- [ ] Optimistic UI updates feel instant

---

## Final report format

When Phase 1 is complete, report back using this format:

```
Phase 1 complete ✅

Backend:
- FastAPI on :8000
- SQLite: [N] articles, 8 sources
- Scheduler: 4-hour crawl active
- Endpoints: 7 routes live

Frontend:
- React + Vite on :5173
- Pages: Feed, Bookmarks
- Components: ArticleCard, FeedFilters, Navbar

Crawler results (first run):
- TechCrunch AI: +[N] articles
- VentureBeat AI: +[N] articles
- arXiv cs.AI: +[N] articles
- arXiv cs.LG: +[N] articles
- Anthropic Blog: +[N] articles
- OpenAI Blog: +[N] articles
- Google DeepMind: +[N] articles
- The Gradient: +[N] articles
- Total: [N] articles in DB

Ready for Phase 2: smart alerts + personalization.
```
