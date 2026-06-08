from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, UniqueConstraint
from sqlalchemy.orm import declarative_base
from datetime import datetime

Base = declarative_base()

class UserArticleState(Base):
    __tablename__ = "user_article_state"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, index=True, nullable=False)
    article_id = Column(Integer, index=True, nullable=False)
    is_read = Column(Boolean, default=False)
    is_bookmarked = Column(Boolean, default=False)
    is_read_later = Column(Boolean, default=False)
    bookmarked_at = Column(DateTime, nullable=True)
    __table_args__ = (UniqueConstraint('user_id', 'article_id'),)

class Article(Base):
    __tablename__ = "article"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    source_name = Column(String, nullable=False)
    source_type = Column(String, nullable=False)
    title = Column(String, nullable=False)
    url = Column(String, unique=True, nullable=False)
    summary = Column(String, nullable=True)
    published_at = Column(DateTime, nullable=True)
    fetched_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    is_bookmarked = Column(Boolean, default=False, nullable=False)
    tags = Column(String, nullable=True)
    embedding_computed = Column(Boolean, default=False, nullable=False)
    tweet_author = Column(String, nullable=True)
    tweet_retweet_count = Column(Integer, nullable=True)
    tweet_like_count = Column(Integer, nullable=True)
    is_tweet = Column(Boolean, default=False, nullable=False)
    is_read_later = Column(Boolean, default=False, nullable=False)

class CrawlerSource(Base):
    __tablename__ = "crawler_source"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    url = Column(String, nullable=False)
    source_type = Column(String, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    last_crawled_at = Column(DateTime, nullable=True)

class AlertRule(Base):
    __tablename__ = "alert_rule"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, index=True, nullable=False)
    label = Column(String, nullable=False)
    source_article_ids = Column(String, nullable=False)
    embedding_centroid = Column(String, nullable=False)
    threshold = Column(Float, default=0.75, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    muted_until = Column(DateTime, nullable=True)

class Alert(Base):
    __tablename__ = "alert"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, index=True, nullable=False)
    article_id = Column(Integer, nullable=False)
    alert_rule_id = Column(Integer, nullable=False)
    similarity_score = Column(Float, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    triggered_at = Column(DateTime, default=datetime.utcnow, nullable=False)
