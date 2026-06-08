from fastapi import APIRouter, Depends, Query, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from datetime import date
from ..database import get_db
from ..models import Article, CrawlerSource, UserArticleState
from ..schemas import ArticleOut, ArticleListOut, CrawlStatusOut, ReadUpdate
from ..crawler import run_all_crawlers
from ..auth import get_current_user

router = APIRouter(prefix="/api")

@router.get("/articles", response_model=ArticleListOut)
def get_articles(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    source_type: str = None,
    unread_only: bool = False,
    db: Session = Depends(get_db)
    # feed is public, no user auth required
):
    query = db.query(Article)
    
    if source_type:
        types = source_type.split(',')
        query = query.filter(Article.source_type.in_(types))
        
    if unread_only:
        # For public feed without auth, unread_only doesn't make sense per-user. 
        # But if we were to support it, it requires a user.
        # We will ignore unread_only for public feed, or filter by the global is_read column which we should stop using.
        pass
        
    total = query.count()
    
    query = query.order_by(Article.published_at.desc().nulls_last(), Article.fetched_at.desc())
    items = query.offset((page - 1) * limit).limit(limit).all()
    
    return {
        "items": items,
        "total": total,
        "page": page,
        "has_more": total > page * limit
    }

@router.get("/articles/{id}", response_model=ArticleOut)
def get_article(id: int, db: Session = Depends(get_db)):
    article = db.query(Article).filter(Article.id == id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return article

@router.patch("/articles/{id}/read", response_model=ArticleOut)
def mark_article_read(
    id: int, 
    update_data: ReadUpdate, 
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user)
):
    article = db.query(Article).filter(Article.id == id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
        
    user_id = user["sub"]
    state = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id, 
        UserArticleState.article_id == id
    ).first()
    
    if not state:
        state = UserArticleState(user_id=user_id, article_id=id)
        db.add(state)
        
    state.is_read = update_data.is_read
    db.commit()
    return article

from fastapi_limiter.depends import RateLimiter

@router.get("/search", dependencies=[Depends(RateLimiter(times=10, seconds=60))])
def search_articles(
    q: str = Query(..., min_length=2),
    source_type: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    bookmarked_only: bool = False,
    limit: int = 20,
    db: Session = Depends(get_db)
):
    sql = """
        SELECT a.*, ts_headline('english', coalesce(summary, ''), plainto_tsquery('english', :q), 'StartSel = <mark>, StopSel = </mark>') as matched_summary
        FROM article a
    """
    
    if bookmarked_only:
        # Requires join if we implement user token extraction optionally. 
        # But this endpoint is public. For now, since user is not passed, bookmarked_only might not work globally.
        pass
        
    sql += " WHERE search_vector @@ plainto_tsquery('english', :q)"
    
    params = {"q": q, "limit": limit}
    
    if source_type:
        sql += " AND source_type = :source_type"
        params["source_type"] = source_type
        
    if date_from:
        sql += " AND date(published_at) >= :date_from"
        params["date_from"] = str(date_from)
        
    if date_to:
        sql += " AND date(published_at) <= :date_to"
        params["date_to"] = str(date_to)
        
    sql += " ORDER BY ts_rank(search_vector, plainto_tsquery('english', :q)) DESC LIMIT :limit"
    
    results = db.execute(text(sql), params).fetchall()
    
    items = []
    for row in results:
        row_dict = dict(row._mapping)
        if row_dict.get('matched_summary'):
            row_dict['summary'] = row_dict['matched_summary']
        items.append(row_dict)
        
    return {
        "items": items,
        "total": len(items),
        "query": q
    }

@router.get("/read-later")
def get_read_later(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    return (
        db.query(Article)
        .join(UserArticleState, UserArticleState.article_id == Article.id)
        .filter(
            UserArticleState.user_id == user_id,
            UserArticleState.is_read_later == True
        )
        .order_by(Article.fetched_at.desc())
        .all()
    )

@router.post("/read-later/clear")
def clear_read_later(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    count = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id,
        UserArticleState.is_read_later == True
    ).update({"is_read_later": False})
    db.commit()
    return {"cleared": count}

@router.post("/read-later/{article_id}")
def add_read_later(article_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    article = db.query(Article).filter(Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
        
    state = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id, 
        UserArticleState.article_id == article_id
    ).first()
    
    if not state:
        state = UserArticleState(user_id=user_id, article_id=article_id)
        db.add(state)
        
    state.is_read_later = True
    db.commit()
    return article

@router.delete("/read-later/{article_id}")
def remove_read_later(article_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    state = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id, 
        UserArticleState.article_id == article_id
    ).first()
    if state:
        state.is_read_later = False
        db.commit()
    return {"status": "removed"}

@router.get("/crawl/status", response_model=CrawlStatusOut)
def get_crawl_status(db: Session = Depends(get_db)):
    sources = db.query(CrawlerSource).all()
    total_articles = db.query(Article).count()
    
    return {
        "sources": sources,
        "total_articles": total_articles
    }

@router.post("/crawl", dependencies=[Depends(RateLimiter(times=1, seconds=60))])
def trigger_crawl(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    background_tasks.add_task(run_all_crawlers, db)
    return {"message": "Crawl started"}
