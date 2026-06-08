from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
from ..database import get_db
from ..models import Article, Alert, UserArticleState
from ..auth import get_current_user

router = APIRouter(prefix="/api/stats")

@router.get("")
def get_stats(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    
    total_articles = db.query(Article).count()
    
    total_read = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id, 
        UserArticleState.is_read == True
    ).count()
    
    total_bookmarked = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id,
        UserArticleState.is_bookmarked == True
    ).count()
    
    week_ago = datetime.utcnow() - timedelta(days=7)
    alerts_this_week = db.query(Alert).filter(
        Alert.user_id == user_id,
        Alert.triggered_at >= week_ago
    ).count()
    
    top_sources_query = (
        db.query(Article.source_name, func.count(Article.id).label('count'))
        .join(UserArticleState, UserArticleState.article_id == Article.id)
        .filter(UserArticleState.user_id == user_id, UserArticleState.is_bookmarked == True)
        .group_by(Article.source_name)
        .order_by(func.count(Article.id).desc())
        .limit(5)
        .all()
    )
    
    top_sources = [{"source_name": name, "count": count} for name, count in top_sources_query]
    
    return {
        "total_articles": total_articles,
        "total_read": total_read,
        "total_bookmarked": total_bookmarked,
        "alerts_this_week": alerts_this_week,
        "top_sources": top_sources
    }
