from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List
import json
from ..database import get_db
from ..models import AlertRule, Alert, Article
from ..schemas import AlertRuleCreate, AlertRuleUpdate, AlertRuleOut, AlertOut
from ..embeddings import get_collection, compute_centroid
from ..auth import get_current_user

router = APIRouter(prefix="/api/alerts")

@router.post("/rules", response_model=AlertRuleOut)
def create_alert_rule(rule_in: AlertRuleCreate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    collection = get_collection()
    
    embeddings_list = []
    for article_id in rule_in.article_ids:
        res = collection.get(ids=[str(article_id)], include=["embeddings"])
        if res and res["embeddings"] and len(res["embeddings"]) > 0:
            embeddings_list.append(res["embeddings"][0])
            
    if not embeddings_list:
        raise HTTPException(status_code=400, detail="No embeddings found for the provided article IDs")
        
    centroid = compute_centroid(embeddings_list)
    
    rule = AlertRule(
        user_id=user_id,
        label=rule_in.label,
        source_article_ids=",".join(map(str, rule_in.article_ids)),
        embedding_centroid=json.dumps(centroid),
        threshold=rule_in.threshold
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule

@router.get("/rules", response_model=List[AlertRuleOut])
def get_alert_rules(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    return db.query(AlertRule).filter(AlertRule.is_active == True, AlertRule.user_id == user_id).all()

@router.patch("/rules/{id}", response_model=AlertRuleOut)
def update_alert_rule(id: int, update_data: AlertRuleUpdate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    rule = db.query(AlertRule).filter(AlertRule.id == id, AlertRule.user_id == user_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
        
    if update_data.threshold is not None:
        rule.threshold = update_data.threshold
    if update_data.is_active is not None:
        rule.is_active = update_data.is_active
    if update_data.muted_until is not None:
        rule.muted_until = update_data.muted_until
        
    db.commit()
    db.refresh(rule)
    return rule

@router.delete("/rules/{id}")
def delete_alert_rule(id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    rule = db.query(AlertRule).filter(AlertRule.id == id, AlertRule.user_id == user_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
        
    rule.is_active = False
    db.commit()
    return {"message": "Rule soft deleted"}

@router.get("")
def get_alerts(unread_only: bool = True, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    query = db.query(Alert, Article, AlertRule).join(Article, Alert.article_id == Article.id).join(AlertRule, Alert.alert_rule_id == AlertRule.id)
    query = query.filter(Alert.user_id == user_id)
    if unread_only:
        query = query.filter(Alert.is_read == False)
        
    query = query.order_by(Alert.triggered_at.desc())
    results = query.all()
    
    out = []
    for alert, article, rule in results:
        out.append({
            "id": alert.id,
            "article_id": alert.article_id,
            "alert_rule_id": alert.alert_rule_id,
            "similarity_score": alert.similarity_score,
            "is_read": alert.is_read,
            "triggered_at": alert.triggered_at,
            "article_title": article.title,
            "article_url": article.url,
            "source_name": article.source_name,
            "rule_label": rule.label
        })
    return out

@router.patch("/{id}/read")
def mark_alert_read(id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    user_id = user["sub"]
    alert = db.query(Alert).filter(Alert.id == id, Alert.user_id == user_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
        
    alert.is_read = True
    db.commit()
    db.refresh(alert)
    return alert
