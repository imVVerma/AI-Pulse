from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class ArticleBase(BaseModel):
    title: str
    url: str
    summary: Optional[str] = None
    published_at: Optional[datetime] = None
    source_name: str
    source_type: str
    tags: Optional[str] = None
    tweet_author: Optional[str] = None
    tweet_retweet_count: Optional[int] = None
    tweet_like_count: Optional[int] = None
    is_tweet: Optional[bool] = False

class ArticleCreate(ArticleBase):
    pass

class ArticleOut(ArticleBase):
    id: int
    fetched_at: datetime
    is_read: bool
    is_bookmarked: bool
    is_read_later: bool
    embedding_computed: bool

    class Config:
        from_attributes = True

class ArticleListOut(BaseModel):
    items: List[ArticleOut]
    total: int
    page: int
    has_more: bool

class CrawlerSourceOut(BaseModel):
    name: str
    last_crawled_at: Optional[datetime] = None
    is_active: bool
    class Config:
        from_attributes = True

class CrawlStatusOut(BaseModel):
    sources: List[CrawlerSourceOut]
    total_articles: int

class ReadUpdate(BaseModel):
    is_read: bool

class AlertRuleCreate(BaseModel):
    label: str
    article_ids: List[int]
    threshold: Optional[float] = 0.75

class AlertRuleUpdate(BaseModel):
    threshold: Optional[float] = None
    is_active: Optional[bool] = None
    muted_until: Optional[datetime] = None

class AlertRuleOut(BaseModel):
    id: int
    label: str
    threshold: float
    is_active: bool
    muted_until: Optional[datetime] = None
    created_at: datetime
    class Config:
        from_attributes = True

class AlertOut(BaseModel):
    id: int
    article_id: int
    alert_rule_id: int
    similarity_score: float
    is_read: bool
    triggered_at: datetime
    # We can include joined fields in the response by extending this later
    class Config:
        from_attributes = True
