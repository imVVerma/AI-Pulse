# AI Pulse — Phase 3 Master Build Prompt
## Twitter/X Integration + Full-Text Search

> Paste this into a new Claude Code session. Phases 1 and 2 must be complete and running.
> Work one step at a time. Do not proceed until the verification checklist for each step passes.

---

## What Phase 3 Adds

Phase 2 made the app intelligent. Phase 3 makes it complete:

1. **Twitter/X source integration** — curated AI researcher accounts via Nitter RSS
2. **Tweet feed UI** — tweets render differently from articles (compact, thread-aware)
3. **Full-text search** — SQLite FTS5 across all articles and tweets
4. **Search UI** — instant results with highlighted matches and filters
5. **Source management UI** — add/remove/toggle sources without touching the DB
6. **Read-later queue** — separate from bookmarks; a lightweight "inbox" of things to process

**New stack additions:**
- SQLite FTS5 — built into SQLite, zero new dependencies
- `httpx` — already installed, used for Nitter RSS fetching
- No new Python packages required for core features

---

## Step 1 — Twitter/X via Nitter RSS

**What to build:**
Add tweet ingestion from curated AI accounts using public Nitter RSS endpoints.

**Background — why Nitter:**
X's official API costs $100/month minimum. Nitter is an open-source X front-end that exposes RSS feeds for any public account. It's free, requires no API key, and is reliable for personal use. The RSS format is identical to standard RSS — `feedparser` handles it already.

**Nitter RSS URL format:**
```
https://nitter.net/{username}/rss
```

**Seed 20 curated AI accounts into `CrawlerSource`.**
Add a new `source_type = "twitter"` variant. Add to the existing `DEFAULT_SOURCES` seed list in `main.py`:

```python
TWITTER_SOURCES = [
    # Researchers
    {"name": "Andrej Karpathy",     "url": "https://nitter.net/karpathy/rss",       "source_type": "twitter"},
    {"name": "Yann LeCun",          "url": "https://nitter.net/ylecun/rss",          "source_type": "twitter"},
    {"name": "Andrew Ng",           "url": "https://nitter.net/AndrewYNg/rss",       "source_type": "twitter"},
    {"name": "François Chollet",    "url": "https://nitter.net/fchollet/rss",        "source_type": "twitter"},
    {"name": "Ilya Sutskever",      "url": "https://nitter.net/ilyasut/rss",         "source_type": "twitter"},
    {"name": "Demis Hassabis",      "url": "https://nitter.net/demishassabis/rss",   "source_type": "twitter"},
    # Practitioners / builders
    {"name": "Simon Willison",      "url": "https://nitter.net/simonw/rss",          "source_type": "twitter"},
    {"name": "Swyx",                "url": "https://nitter.net/swyx/rss",            "source_type": "twitter"},
    {"name": "Shreya Shankar",      "url": "https://nitter.net/sh_reya/rss",         "source_type": "twitter"},
    {"name": "Jeremy Howard",       "url": "https://nitter.net/jeremyphoward/rss",   "source_type": "twitter"},
    # Commentators / journalists
    {"name": "Gary Marcus",         "url": "https://nitter.net/GaryMarcus/rss",      "source_type": "twitter"},
    {"name": "Ethan Mollick",       "url": "https://nitter.net/emollick/rss",        "source_type": "twitter"},
    {"name": "Lenny Rachitsky",     "url": "https://nitter.net/lennysan/rss",        "source_type": "twitter"},
    # Labs / orgs
    {"name": "Hugging Face",        "url": "https://nitter.net/huggingface/rss",     "source_type": "twitter"},
    {"name": "Mistral AI",          "url": "https://nitter.net/MistralAI/rss",       "source_type": "twitter"},
    {"name": "LangChain AI",        "url": "https://nitter.net/LangChainAI/rss",     "source_type": "twitter"},
    {"name": "Perplexity AI",       "url": "https://nitter.net/perplexity_ai/rss",   "source_type": "twitter"},
    {"name": "Together AI",         "url": "https://nitter.net/togethercompute/rss", "source_type": "twitter"},
    {"name": "Scale AI",            "url": "https://nitter.net/scale_AI/rss",        "source_type": "twitter"},
    {"name": "AI Snake Oil",        "url": "https://nitter.net/AISnakeOil/rss",      "source_type": "twitter"},
]
```

**Add tweet-specific fields to the `Article` model:**
```python
tweet_author: str | None       # e.g. "@karpathy"
tweet_retweet_count: int | None
tweet_like_count: int | None   # Nitter RSS doesn't expose this — set None for now
is_tweet: bool (default False) # quick filter flag
```

**Update `crawler/rss.py` to handle `source_type == "twitter"`:**
- Same `feedparser` parsing — Nitter RSS is standard RSS
- Set `is_tweet = True`
- Extract `tweet_author` from `entry.author` or parse from feed title
- Strip Nitter boilerplate from summaries: remove `"RT @..."` prefix, strip HTML
- Truncate tweets at 280 chars for the summary field (they're short anyway)
- Set `source_name` = the account name (e.g. "Andrej Karpathy")

**Nitter fallback strategy:**
Nitter instances go down occasionally. Add a fallback list of public Nitter mirrors:
```python
NITTER_MIRRORS = [
    "https://nitter.net",
    "https://nitter.privacydev.net",
    "https://nitter.poast.org",
]

def get_nitter_url(base_url: str) -> str:
    """
    Try primary mirror first. If it returns non-200 or times out (5s),
    try next mirror. Return first working URL.
    Replace the domain portion of base_url with the working mirror.
    """
```

**✅ Step 1 verification checklist:**
- [ ] 20 new `CrawlerSource` rows with `source_type="twitter"` in DB after restart
- [ ] `Article` table has new columns: `tweet_author`, `is_tweet`, `tweet_retweet_count`
- [ ] After crawl, `SELECT COUNT(*) FROM article WHERE is_tweet=1` returns > 0
- [ ] Tweet articles have `tweet_author` populated (e.g. "@karpathy")
- [ ] Tweet summaries are clean — no raw HTML, no Nitter boilerplate
- [ ] Nitter fallback triggers if primary mirror is unreachable (test by temporarily using a bad URL)
- [ ] `GET /api/articles?source_type=twitter` returns only tweets
- [ ] Article dedup still works — same tweet URL not inserted twice

**📋 Report when done:**
> "Step 1 complete. 20 Twitter/X sources added (source_type='twitter'). Tweet-specific fields added: tweet_author, is_tweet, tweet_retweet_count. Nitter mirror fallback: 3 mirrors. First crawl: [N] tweets ingested. Dedup active. Tweet summaries cleaned."

---

## Step 2 — Tweet-specific UI components

**What to build:**
Tweets should look like tweets, not articles. Build a separate card component and integrate into the feed.

**`TweetCard.jsx`:**
```
Layout (compact, different from ArticleCard):
┌─────────────────────────────────────────┐
│ @karpathy · Andrej Karpathy    2h ago   │
│                                         │
│  Tweet text here (full summary, no      │
│  truncation — tweets are already short) │
│                                         │
│  [🔖 Bookmark]  [↗ Open]               │
└─────────────────────────────────────────│

Styling rules:
- Narrower left accent bar (grey, not blue)
- Author name bold, handle in muted colour
- No "source badge" — source_name IS the author
- Monospace or slightly condensed font for tweet text
- Smaller card padding than ArticleCard
- If summary starts with "RT @": render a subtle "Retweet" pill
```

**Update `FeedPage.jsx`:**
- Render `TweetCard` when `article.is_tweet === true`, `ArticleCard` otherwise
- Add "Tweets" toggle in `FeedFilters` — show All | Articles | Tweets
- When "Tweets" is active: `GET /api/articles?source_type=twitter`
- When "Articles" is active: `GET /api/articles?source_type=rss,arxiv,scrape`

**Update `ArticleCard.jsx`:**
- Add source type icon to source badge:
  - rss → 📡 or wifi icon
  - arxiv → 📄 or beaker icon
  - twitter → 𝕏 or bird icon
  - scrape → 🌐 or globe icon

**✅ Step 2 verification checklist:**
- [ ] Feed page shows TweetCard for tweet articles, ArticleCard for others
- [ ] TweetCard shows author handle, relative time, tweet text
- [ ] "Retweet" pill renders on RT tweets
- [ ] Feed filter toggle: All / Articles / Tweets works correctly
- [ ] Tweets are bookmarkable — bookmark toggle works on TweetCard
- [ ] Embedding + alert pipeline processes tweets the same as articles
- [ ] No layout breaking when tweet text is very short (1 sentence)

**📋 Report when done:**
> "Step 2 complete. TweetCard component built — compact layout with author handle, relative timestamp, retweet badge. FeedFilters updated: All / Articles / Tweets toggle. Source type icons on ArticleCard badges. Tweet bookmarking works — embeddings and alerts work on tweets."

---

## Step 3 — SQLite FTS5 full-text search index

**What to build:**
Fast full-text search across all articles and tweets using SQLite's built-in FTS5 engine. Zero extra dependencies.

**Why FTS5 over LIKE queries:**
`LIKE '%query%'` is a full table scan — slow at 10,000+ articles. FTS5 is an inverted index — near-instant at any scale SQLite can handle.

**Add FTS5 virtual table via raw SQL (not SQLAlchemy ORM — FTS5 needs raw DDL):**

```python
# In database.py — run once after create_all_tables()
def create_fts_index(engine):
    with engine.connect() as conn:
        conn.execute(text("""
            CREATE VIRTUAL TABLE IF NOT EXISTS article_fts
            USING fts5(
                title,
                summary,
                source_name,
                tweet_author,
                content='article',
                content_rowid='id'
            )
        """))

        # Trigger: keep FTS index in sync with article table
        conn.execute(text("""
            CREATE TRIGGER IF NOT EXISTS article_ai AFTER INSERT ON article BEGIN
                INSERT INTO article_fts(rowid, title, summary, source_name, tweet_author)
                VALUES (new.id, new.title, new.summary, new.source_name, new.tweet_author);
            END
        """))

        conn.execute(text("""
            CREATE TRIGGER IF NOT EXISTS article_ad AFTER DELETE ON article BEGIN
                INSERT INTO article_fts(article_fts, rowid, title, summary, source_name, tweet_author)
                VALUES ('delete', old.id, old.title, old.summary, old.source_name, old.tweet_author);
            END
        """))

        conn.execute(text("""
            CREATE TRIGGER IF NOT EXISTS article_au AFTER UPDATE ON article BEGIN
                INSERT INTO article_fts(article_fts, rowid, title, summary, source_name, tweet_author)
                VALUES ('delete', old.id, old.title, old.summary, old.source_name, old.tweet_author);
                INSERT INTO article_fts(rowid, title, summary, source_name, tweet_author)
                VALUES (new.id, new.title, new.summary, new.source_name, new.tweet_author);
            END
        """))
        conn.commit()
```

**Backfill existing articles into FTS index:**
```python
def backfill_fts(engine):
    """Run once on startup to index existing articles not yet in FTS."""
    with engine.connect() as conn:
        conn.execute(text("""
            INSERT INTO article_fts(rowid, title, summary, source_name, tweet_author)
            SELECT id, title, summary, source_name, tweet_author
            FROM article
            WHERE id NOT IN (SELECT rowid FROM article_fts)
        """))
        conn.commit()
```

**Add search endpoint to `routers/articles.py`:**
```
GET /api/search
    Query params:
      q: str (required, min 2 chars)
      source_type: str | None   ("rss" | "twitter" | "arxiv")
      date_from: date | None
      date_to: date | None
      bookmarked_only: bool (default false)
      limit: int (default 20)

    Implementation:
      1. FTS5 query: SELECT rowid, snippet(...) FROM article_fts WHERE article_fts MATCH :q ORDER BY rank LIMIT :limit
      2. Fetch full Article rows by rowid
      3. Apply additional filters (source_type, date, bookmarked)
      4. Return: { items: Article[], total: int, query: str }

    FTS5 snippet:
      snippet(article_fts, 0, '<mark>', '</mark>', '...', 20)
      — returns title with matched terms wrapped in <mark> tags
      — frontend renders these as highlighted spans
```

**Search query handling:**
```python
def sanitise_fts_query(q: str) -> str:
    """
    FTS5 supports: AND, OR, NOT, "phrase search", prefix*
    But raw user input can contain special chars that break the parser.
    Safe approach: wrap each word in quotes, join with AND.
    "machine" AND "learning" — safe, predictable.
    Unless user explicitly types AND/OR/NOT — pass through as-is.
    """
    if any(op in q.upper() for op in [' AND ', ' OR ', ' NOT ', '"']):
        return q  # advanced user — pass through
    words = q.strip().split()
    return ' AND '.join(f'"{w}"' for w in words if len(w) >= 2)
```

**✅ Step 3 verification checklist:**
- [ ] `article_fts` virtual table exists: `sqlite3 ai_pulse.db ".tables"` shows it
- [ ] 3 triggers exist: `article_ai`, `article_ad`, `article_au`
- [ ] `GET /api/search?q=transformer` returns results
- [ ] Results include `snippet` field with `<mark>` tags around matched terms
- [ ] `GET /api/search?q=karpathy&source_type=twitter` filters to tweets only
- [ ] `GET /api/search?q=openai&date_from=2024-01-01` filters by date
- [ ] Empty query (`q=""` or `q="a"`) returns 400 with clear error message
- [ ] Special chars in query (e.g. `q=C++`) don't crash the endpoint
- [ ] New articles inserted after FTS setup appear in search (trigger working)

**📋 Report when done:**
> "Step 3 complete. SQLite FTS5 index created on `article_fts` (title, summary, source_name, tweet_author). 3 sync triggers active. Backfill: [N] existing articles indexed. Search endpoint: `GET /api/search` with filters: source_type, date_from, date_to, bookmarked_only. Snippet highlighting with `<mark>` tags."

---

## Step 4 — Search UI

**What to build:**
A fast, keyboard-friendly search experience accessible from anywhere in the app.

**Global search trigger:**
- `Cmd/Ctrl + K` opens search modal from any page
- Search icon in Navbar also opens it
- `Escape` closes it

**`SearchModal.jsx` (command-palette style):**
```
┌────────────────────────────────────────────┐
│ 🔍  Search articles and tweets...          │
├────────────────────────────────────────────│
│ Filters: [All ▾] [Any date ▾] [□ Saved]   │
├────────────────────────────────────────────│
│  Results for "agents"                      │
│                                            │
│  📡 TechCrunch AI · 3h ago                │
│  The rise of <mark>agentic</mark> AI       │
│  systems in enterprise workflows           │
│                                            │
│  𝕏 @simonw · 1d ago                       │
│  Just shipped an <mark>agent</mark> that   │
│  can browse the web autonomously...        │
│                                            │
│  [Load more results]                       │
└────────────────────────────────────────────┘
```

**Implementation details:**
- Debounce input: 300ms before firing API call (avoid spamming on every keystroke)
- Use React Query with `enabled: query.length >= 2`
- Render `<mark>` tags in snippets safely: use `dangerouslySetInnerHTML` ONLY on the snippet field (it's server-generated, not user-generated)
- Show source type icon + name + relative date above each result
- Clicking a result: opens article URL in new tab + marks as read + closes modal
- "Bookmark" icon on each result row — bookmark without leaving search

**`/search` route (optional full page):**
- For users who want to share or bookmark a search URL
- `?q=transformers&source=twitter` in URL params
- Same results as modal but full-page layout
- Useful for going back to a specific search

**✅ Step 4 verification checklist:**
- [ ] `Cmd+K` / `Ctrl+K` opens search modal from Feed, Bookmarks, and Alerts pages
- [ ] `Escape` closes the modal
- [ ] Typing "LLM" shows results after 300ms debounce
- [ ] `<mark>` highlighted terms render in yellow/orange without breaking layout
- [ ] Source type icon and author/source name show on each result
- [ ] Filter: "Tweets only" narrows to `source_type=twitter`
- [ ] Filter: "Saved only" narrows to `bookmarked_only=true`
- [ ] Clicking a result opens URL in new tab and marks article as read
- [ ] Bookmark icon on result row works without closing modal
- [ ] Empty state: "No results for 'xyz'" renders cleanly
- [ ] Search with 1 character: no API call fired (debounce + min-length guard)

**📋 Report when done:**
> "Step 4 complete. Search modal live — trigger: Cmd/Ctrl+K. Debounce: 300ms. Min query: 2 chars. Highlight rendering: dangerouslySetInnerHTML on server-generated snippet only. Filters: source type, bookmarked only. Bookmark from search results working. `/search?q=` route added."

---

## Step 5 — Source management UI

**What to build:**
Let the user add, remove, and toggle sources without editing the DB manually.

**New backend endpoints in a new `routers/sources.py`:**
```
GET    /api/sources
       Returns all CrawlerSource rows
       Fields: id, name, url, source_type, is_active, last_crawled_at, article_count

POST   /api/sources
       Body: { name: str, url: str, source_type: "rss"|"twitter"|"scrape" }
       Validates URL is reachable (httpx HEAD request, timeout 5s)
       Inserts new CrawlerSource
       Returns created source

PATCH  /api/sources/{id}
       Body: { is_active?: bool, name?: str }
       Toggle active/inactive or rename

DELETE /api/sources/{id}
       Hard delete — also removes associated articles? No.
       Just removes the source. Existing articles stay.
       Returns { deleted: true }

POST   /api/sources/{id}/crawl
       Trigger a one-off crawl for a single source
       Returns { new_articles: int }
```

**`article_count` on `GET /api/sources`:**
```python
# Add as a computed field via subquery
article_count = db.query(func.count(Article.id))\
    .filter(Article.source_name == source.name)\
    .scalar()
```

**`SourcesPage.jsx` at route `/sources`:**
```
Header: "Sources" + total count + "Add source" button

Source list (grouped by type):
  📡 RSS & Blogs (N)
    [TechCrunch AI] [active ●] last crawled 2h ago · 312 articles  [···]
    [VentureBeat]  [active ●] last crawled 2h ago · 289 articles   [···]

  𝕏 Twitter / X (N)
    [Andrej Karpathy] [active ●] last crawled 2h ago · 47 tweets   [···]

  📄 arXiv (N)
    [cs.AI]  [active ●] last crawled 2h ago · 502 papers           [···]

"Add source" modal:
  - Name field
  - URL field (with live validation — checks reachability)
  - Type dropdown: RSS | Twitter (Nitter) | Scrape
  - If type = Twitter: auto-format URL from handle input
    (user types "karpathy" → URL becomes "https://nitter.net/karpathy/rss")
  - Submit → POST /api/sources
```

**✅ Step 5 verification checklist:**
- [ ] `GET /api/sources` returns all 28 sources (8 original + 20 Twitter) with article counts
- [ ] `POST /api/sources` with a valid RSS URL adds it and returns the new source
- [ ] `POST /api/sources` with an unreachable URL returns 400 with "URL not reachable" message
- [ ] `PATCH /api/sources/1` with `{"is_active": false}` stops that source being crawled
- [ ] `DELETE /api/sources/1` removes the source but articles remain in DB
- [ ] `POST /api/sources/1/crawl` triggers a single-source crawl and returns new article count
- [ ] `/sources` page loads all sources grouped by type
- [ ] Toggle switch on a source row calls PATCH and updates UI immediately
- [ ] "Add source" modal: Twitter handle input auto-formats to Nitter URL
- [ ] URL validation in modal shows green/red indicator before submit

**📋 Report when done:**
> "Step 5 complete. Source management live at `/sources`. 5 new endpoints. 28 sources displayed, grouped by type (RSS, Twitter, arXiv). Add-source modal with URL validation and Twitter handle auto-format. Toggle active/inactive working. Single-source crawl trigger working."

---

## Step 6 — Read-later queue

**What to build:**
A lightweight "inbox" — separate from bookmarks. Bookmarks = things you want to keep. Read-later = things you want to process soon and then clear.

**Why separate from bookmarks:**
Bookmarks are permanent saves that also train your preference profile. Read-later is a transient queue — it empties as you work through it. The distinction is common in RSS reader UX (cf. Reeder, NetNewsWire).

**DB changes — add one field to `Article`:**
```python
is_read_later: bool (default False)
```

**New endpoints (add to `routers/articles.py`):**
```
GET    /api/read-later
       Returns all articles where is_read_later=True, ordered by fetched_at DESC

POST   /api/read-later/{article_id}
       Sets is_read_later=True
       Returns updated article

DELETE /api/read-later/{article_id}
       Sets is_read_later=False (removes from queue)
       Returns updated article

POST   /api/read-later/clear
       Sets is_read_later=False for ALL articles
       Returns { cleared: int }
```

**Update `ArticleCard.jsx` and `TweetCard.jsx`:**
Add a "Read later" button alongside the bookmark button:
- Icon: clock or inbox icon (lucide-react: `Clock` or `Inbox`)
- When active: filled icon, muted orange colour
- Optimistic update — same pattern as bookmark toggle

**`ReadLaterPage.jsx` at route `/read-later`:**
```
Header: "Read Later" + count badge + "Clear all" button

Article list (same ArticleCard/TweetCard components)

Empty state:
  "Your queue is clear. Add articles from the feed
   using the clock icon."
```

**Navbar update:**
- Add Read Later link with count badge
- Final nav: Feed | Bookmarks | Read Later | Alerts | Insights | Sources

**✅ Step 6 verification checklist:**
- [ ] `article` table has `is_read_later` column
- [ ] `POST /api/read-later/1` sets flag and returns updated article
- [ ] `GET /api/read-later` returns only queued articles
- [ ] `POST /api/read-later/clear` clears all and returns count
- [ ] Clock icon on ArticleCard and TweetCard toggles correctly
- [ ] `/read-later` page shows queued articles
- [ ] "Clear all" button empties the queue and shows empty state
- [ ] Navbar "Read Later" badge shows correct count
- [ ] Adding same article to read-later twice is idempotent (no error, no duplicate)

**📋 Report when done:**
> "Step 6 complete. Read-later queue live at `/read-later`. New field: article.is_read_later. 4 new endpoints. Clock icon on ArticleCard and TweetCard. Clear-all working. Navbar badge showing queue count. Idempotent toggle — no duplicates."

---

## Final system check — Phase 3 done ✅

### Backend
- [ ] 20 Twitter/X sources crawling via Nitter RSS
- [ ] FTS5 index on `article_fts` with 3 sync triggers
- [ ] `GET /api/search` returning ranked results with snippets
- [ ] 5 source management endpoints live
- [ ] 4 read-later endpoints live
- [ ] No unhandled exceptions across all crawl types (rss, arxiv, twitter, scrape)

### Frontend
- [ ] TweetCard rendering separately from ArticleCard in feed
- [ ] Feed filter: All / Articles / Tweets
- [ ] `Cmd+K` search modal with debounce and highlight
- [ ] `/sources` page with grouped source list and add modal
- [ ] `/read-later` page with clear-all
- [ ] Navbar: Feed | Bookmarks | Read Later | Alerts | Insights | Sources

### Data
- [ ] FTS index backfilled for all existing articles
- [ ] New articles auto-indexed via triggers
- [ ] Tweets embedded and scored by alert engine (same pipeline)
- [ ] Nitter mirror fallback working

---

## Final report format

```
Phase 3 complete ✅

Twitter/X:
- Sources: 20 Nitter RSS accounts
- Tweets ingested (first run): [N]
- Nitter mirrors: 3 fallbacks configured
- Tweet dedup: active

Full-text search:
- Engine: SQLite FTS5 (built-in, zero deps)
- Index: article_fts (title, summary, source_name, tweet_author)
- Articles indexed: [N]
- Sync triggers: 3 (insert, update, delete)
- Endpoint: GET /api/search with 4 filters

New endpoints (10 total this phase):
- GET/POST/PATCH/DELETE /api/sources
- POST /api/sources/{id}/crawl
- GET /api/search
- GET/POST/DELETE /api/read-later/{id}
- POST /api/read-later/clear

Frontend additions:
- TweetCard component
- Feed filter: All / Articles / Tweets
- Cmd+K search modal with highlighting
- /sources — source management
- /read-later — queue with clear-all
- Navbar: 6 links with live badges

Total articles in DB: [N] ([N] articles, [N] tweets, [N] papers)

Ready for Phase 4: deployment, auth, and multi-user support.
```
