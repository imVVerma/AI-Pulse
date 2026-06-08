from fastapi import FastAPI
from sqlalchemy.orm import Session
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware
from .database import get_db
from .models import CrawlerSource
from .routers import articles, bookmarks, alerts, stats, digest, sources
from .scheduler import start_scheduler, scheduler
import sentry_sdk
import os
from dotenv import load_dotenv

load_dotenv()

if os.getenv("SENTRY_DSN"):
    sentry_sdk.init(
        dsn=os.getenv("SENTRY_DSN"),
        traces_sample_rate=1.0,
        profiles_sample_rate=1.0,
    )

DEFAULT_SOURCES = [
    {"name": "TechCrunch AI",     "url": "https://techcrunch.com/category/artificial-intelligence/feed/", "source_type": "rss"},
    {"name": "VentureBeat AI",    "url": "https://venturebeat.com/category/ai/feed/",                    "source_type": "rss"},
    {"name": "arXiv cs.AI",       "url": "http://export.arxiv.org/rss/cs.AI",                            "source_type": "arxiv"},
    {"name": "arXiv cs.LG",       "url": "http://export.arxiv.org/rss/cs.LG",                            "source_type": "arxiv"},
    {"name": "Anthropic Blog",    "url": "https://www.anthropic.com/rss.xml",                            "source_type": "rss"},
    {"name": "OpenAI Blog",       "url": "https://openai.com/blog/rss.xml",                              "source_type": "rss"},
    {"name": "Google DeepMind",   "url": "https://deepmind.google/blog/rss.xml",                        "source_type": "rss"},
    {"name": "The Gradient",      "url": "https://thegradient.pub/rss/",                                "source_type": "rss"},
    {"name": "Andrej Karpathy",     "url": "https://nitter.net/karpathy/rss",       "source_type": "twitter"},
    {"name": "Yann LeCun",          "url": "https://nitter.net/ylecun/rss",          "source_type": "twitter"},
    {"name": "Andrew Ng",           "url": "https://nitter.net/AndrewYNg/rss",       "source_type": "twitter"},
    {"name": "François Chollet",    "url": "https://nitter.net/fchollet/rss",        "source_type": "twitter"},
    {"name": "Ilya Sutskever",      "url": "https://nitter.net/ilyasut/rss",         "source_type": "twitter"},
    {"name": "Demis Hassabis",      "url": "https://nitter.net/demishassabis/rss",   "source_type": "twitter"},
    {"name": "Simon Willison",      "url": "https://nitter.net/simonw/rss",          "source_type": "twitter"},
    {"name": "Swyx",                "url": "https://nitter.net/swyx/rss",            "source_type": "twitter"},
    {"name": "Shreya Shankar",      "url": "https://nitter.net/sh_reya/rss",         "source_type": "twitter"},
    {"name": "Jeremy Howard",       "url": "https://nitter.net/jeremyphoward/rss",   "source_type": "twitter"},
    {"name": "Gary Marcus",         "url": "https://nitter.net/GaryMarcus/rss",      "source_type": "twitter"},
    {"name": "Ethan Mollick",       "url": "https://nitter.net/emollick/rss",        "source_type": "twitter"},
    {"name": "Lenny Rachitsky",     "url": "https://nitter.net/lennysan/rss",        "source_type": "twitter"},
    {"name": "Hugging Face",        "url": "https://nitter.net/huggingface/rss",     "source_type": "twitter"},
    {"name": "Mistral AI",          "url": "https://nitter.net/MistralAI/rss",       "source_type": "twitter"},
    {"name": "LangChain AI",        "url": "https://nitter.net/LangChainAI/rss",     "source_type": "twitter"},
    {"name": "Perplexity AI",       "url": "https://nitter.net/perplexity_ai/rss",   "source_type": "twitter"},
    {"name": "Together AI",         "url": "https://nitter.net/togethercompute/rss", "source_type": "twitter"},
    {"name": "Scale AI",            "url": "https://nitter.net/scale_AI/rss",        "source_type": "twitter"},
    {"name": "AI Snake Oil",        "url": "https://nitter.net/AISnakeOil/rss",      "source_type": "twitter"},
]

def seed_default_sources(db: Session):
    count = db.query(CrawlerSource).count()
    if count == 0:
        for source in DEFAULT_SOURCES:
            new_source = CrawlerSource(**source)
            db.add(new_source)
        db.commit()

from fastapi_limiter import FastAPILimiter
from upstash_redis.asyncio import Redis

redis = Redis.from_env()

@asynccontextmanager
async def lifespan(app: FastAPI):
    await FastAPILimiter.init(redis)
    db = next(get_db())
    try:
        seed_default_sources(db)
    finally:
        db.close()
    start_scheduler(app)
    yield
    scheduler.shutdown()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://ai-pulse-frontend.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi import Request

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

app.include_router(articles.router)
app.include_router(bookmarks.router)
app.include_router(alerts.router)
app.include_router(stats.router)
app.include_router(digest.router)
app.include_router(sources.router)
