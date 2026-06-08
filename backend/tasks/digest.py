"""
Weekly digest email.
"""
import resend
import os
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from ..models import Article, Alert

async def send_weekly_digest(db: Session):
    week_ago = datetime.utcnow() - timedelta(days=7)
    
    top_alerted = (
        db.query(Alert, Article)
        .join(Article, Alert.article_id == Article.id)
        .filter(Alert.triggered_at >= week_ago)
        .order_by(Alert.similarity_score.desc())
        .limit(5)
        .all()
    )

    alerted_ids = [a.Alert.article_id for a in top_alerted] if top_alerted else []
    
    query = db.query(Article).filter(
        Article.is_read == False,
        Article.fetched_at >= week_ago
    )
    if alerted_ids:
        query = query.filter(~Article.id.in_(alerted_ids))
        
    recent_unread = query.order_by(Article.fetched_at.desc()).limit(5).all()

    html = build_digest_html(top_alerted, recent_unread)

    resend.api_key = os.getenv("RESEND_API_KEY")
    to_email = os.getenv("DIGEST_EMAIL_TO")
    
    if not resend.api_key or not to_email:
        print("[Digest] Skipping, missing RESEND_API_KEY or DIGEST_EMAIL_TO")
        return

    try:
        resend.Emails.send({
            "from": "AI Pulse <onboarding@resend.dev>",
            "to": to_email,
            "subject": f"Your AI Pulse Weekly — {datetime.now().strftime('%b %d')}",
            "html": html,
        })
        print(f"[Digest] Weekly email sent to {to_email}")
    except Exception as e:
        print(f"[Digest] Failed to send email: {e}")

def build_digest_html(alerted: list, recent: list) -> str:
    html = "<h1>Your AI Pulse Weekly</h1>"
    
    if alerted:
        html += "<h2>Picked for you</h2><ul>"
        for alert, article in alerted:
            html += f"<li><a href='{article.url}'>{article.title}</a> ({article.source_name}) - {int(alert.similarity_score*100)}% match<br/><small>{article.summary}</small></li>"
        html += "</ul>"
        
    if recent:
        html += "<h2>This week in AI</h2><ul>"
        for article in recent:
            html += f"<li><a href='{article.url}'>{article.title}</a> ({article.source_name})<br/><small>{article.summary}</small></li>"
        html += "</ul>"
        
    if not alerted and not recent:
        html += "<p>It's been a quiet week! Check your feed for more.</p>"
        
    return html
