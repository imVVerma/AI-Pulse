import feedparser
from sqlalchemy.orm import Session
from datetime import datetime
from email.utils import parsedate_to_datetime
from bs4 import BeautifulSoup
from ..models import CrawlerSource, Article
import asyncio
import httpx
import re

NITTER_MIRRORS = [
    "https://nitter.net",
    "https://nitter.privacydev.net",
    "https://nitter.poast.org",
]

def get_nitter_url(base_url: str) -> str:
    match = re.search(r'nitter\.[^/]+(/.*)', base_url)
    path = match.group(1) if match else ""
    if not path:
        return base_url

    for mirror in NITTER_MIRRORS:
        test_url = f"{mirror}{path}"
        try:
            r = httpx.head(test_url, timeout=5.0, follow_redirects=True)
            if r.status_code == 200:
                return test_url
        except Exception:
            continue
    return base_url

async def fetch_rss_source(source: CrawlerSource, db: Session) -> int:
    feed_url = source.url
    if source.source_type == "twitter":
        feed_url = await asyncio.to_thread(get_nitter_url, feed_url)
        
    feed = await asyncio.to_thread(feedparser.parse, feed_url)
    
    new_articles = 0
    for entry in feed.entries:
        url = entry.link
        
        existing = db.query(Article).filter(Article.url == url).first()
        if existing:
            continue
            
        title = entry.title
        summary = ""
        if hasattr(entry, "summary"):
            summary = BeautifulSoup(entry.summary, 'html.parser').get_text(separator=" ", strip=True)
            if source.source_type == "twitter":
                if summary.startswith("RT by"):
                    summary = re.sub(r'^RT by[^:]+: ', '', summary)
                summary = summary[:280]
            else:
                summary = summary[:500] if len(summary) > 500 else summary
            
        published_at = None
        if hasattr(entry, "published"):
            try:
                published_at = parsedate_to_datetime(entry.published)
                if published_at.tzinfo is not None:
                    published_at = published_at.replace(tzinfo=None)
            except Exception:
                pass
                
        tags = ""
        if hasattr(entry, "tags"):
            tags = ",".join([t.term for t in entry.tags])
            
        is_tweet = source.source_type == "twitter"
        tweet_author = None
        
        if is_tweet:
            if hasattr(entry, 'author'):
                tweet_author = entry.author
            else:
                tweet_author = f"@{source.name.split()[-1].lower()}"

        article = Article(
            source_name=source.name,
            source_type=source.source_type,
            title=title,
            url=url,
            summary=summary,
            published_at=published_at,
            fetched_at=datetime.utcnow(),
            tags=tags,
            is_tweet=is_tweet,
            tweet_author=tweet_author
        )
        db.add(article)
        new_articles += 1
        
    db.commit()
    return new_articles
