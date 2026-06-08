import asyncio
from sqlalchemy.orm import Session
from datetime import datetime
import logging
from ..models import CrawlerSource
from .rss import fetch_rss_source
from .scraper import fetch_scraped_source

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def run_all_crawlers(db: Session):
    sources = db.query(CrawlerSource).filter(CrawlerSource.is_active == True).all()
    
    for source in sources:
        try:
            if source.source_type in ["rss", "arxiv"]:
                new_count = await fetch_rss_source(source, db)
            elif source.source_type == "scrape":
                new_count = await fetch_scraped_source(source, db)
            else:
                new_count = 0
                
            source.last_crawled_at = datetime.utcnow()
            db.commit()
            
            logger.info(f"Crawled {source.name}: +{new_count} new articles")
        except Exception as e:
            logger.error(f"Failed to crawl {source.name}: {str(e)}")
            
        await asyncio.sleep(1)
