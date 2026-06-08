from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import CrawlerSource
from ..schemas import CrawlerSourceOut
from ..auth import get_current_user
from pydantic import BaseModel

router = APIRouter(prefix="/api/sources")

class SourceCreate(BaseModel):
    name: str
    url: str
    source_type: str

class SourceUpdate(BaseModel):
    is_active: bool

@router.get("", response_model=list[CrawlerSourceOut])
def get_sources(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return db.query(CrawlerSource).order_by(CrawlerSource.name).all()

@router.post("", response_model=CrawlerSourceOut)
def create_source(source: SourceCreate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    db_source = CrawlerSource(
        name=source.name,
        url=source.url,
        source_type=source.source_type
    )
    db.add(db_source)
    db.commit()
    db.refresh(db_source)
    return db_source

@router.patch("/{source_id}", response_model=CrawlerSourceOut)
def update_source(source_id: int, source_update: SourceUpdate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    db_source = db.query(CrawlerSource).filter(CrawlerSource.id == source_id).first()
    if not db_source:
        raise HTTPException(status_code=404, detail="Source not found")
    db_source.is_active = source_update.is_active
    db.commit()
    db.refresh(db_source)
    return db_source

@router.delete("/{source_id}")
def delete_source(source_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    db_source = db.query(CrawlerSource).filter(CrawlerSource.id == source_id).first()
    if not db_source:
        raise HTTPException(status_code=404, detail="Source not found")
    db.delete(db_source)
    db.commit()
    return {"ok": True}

from fastapi_limiter.depends import RateLimiter

@router.post("/{source_id}/crawl", dependencies=[Depends(RateLimiter(times=1, seconds=60))])
async def crawl_single_source(source_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    from ..crawler.arxiv import fetch_arxiv_source
    from ..crawler.rss import fetch_rss_source
    from ..crawler.scraper import fetch_scrape_source
    
    db_source = db.query(CrawlerSource).filter(CrawlerSource.id == source_id).first()
    if not db_source:
        raise HTTPException(status_code=404, detail="Source not found")
    
    if db_source.source_type == "arxiv":
        new_count = await fetch_arxiv_source(db_source, db)
    elif db_source.source_type == "scrape":
        new_count = await fetch_scrape_source(db_source, db)
    else:
        new_count = await fetch_rss_source(db_source, db)
        
    return {"message": f"Crawled {new_count} new articles"}
