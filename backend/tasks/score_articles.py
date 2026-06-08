"""
After every crawl + embed cycle, score new articles against alert rules.
"""
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import json
from ..models import AlertRule, Article, Alert
from ..embeddings import get_collection, cosine_similarity

async def score_and_alert(db: Session):
    rules = db.query(AlertRule).filter(AlertRule.is_active == True).all()
    if not rules:
        return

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
        if rule.muted_until and rule.muted_until > datetime.utcnow():
            continue

        centroid = json.loads(rule.embedding_centroid)

        for article in recent:
            result = collection.get(ids=[str(article.id)], include=["embeddings"])
            if not result or not result.get("embeddings") or len(result["embeddings"]) == 0:
                continue

            embedding = result["embeddings"][0]
            score = cosine_similarity(centroid, embedding)

            if score >= rule.threshold:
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
