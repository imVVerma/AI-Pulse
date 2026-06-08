from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Article, UserArticleState
from ..auth import get_current_user

router = APIRouter(prefix="/api")

@router.get("/bookmarks")
def get_bookmarks(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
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

@router.post("/bookmarks/{article_id}")
def add_bookmark(article_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    article = db.query(Article).filter(Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
        
    state = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id,
        UserArticleState.article_id == article_id
    ).first()
    
    if not state:
        from datetime import datetime
        state = UserArticleState(user_id=user_id, article_id=article_id, bookmarked_at=datetime.utcnow())
        db.add(state)
        
    state.is_bookmarked = True
    db.commit()
    return article

@router.delete("/bookmarks/{article_id}")
def remove_bookmark(article_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    state = db.query(UserArticleState).filter(
        UserArticleState.user_id == user_id,
        UserArticleState.article_id == article_id
    ).first()
    
    if state:
        state.is_bookmarked = False
        db.commit()
        
    return {"status": "removed"}
