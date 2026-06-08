from apscheduler.schedulers.asyncio import AsyncIOScheduler
from datetime import datetime
from .database import get_db
from .crawler import run_all_crawlers
from .tasks.embed_articles import embed_unprocessed_articles
from .tasks.score_articles import score_and_alert
from .tasks.digest import send_weekly_digest

scheduler = AsyncIOScheduler()

async def run_crawl_job():
    db = next(get_db())
    try:
        await run_all_crawlers(db)
        await embed_unprocessed_articles(db)
        await score_and_alert(db)
    finally:
        db.close()

async def run_digest_job():
    db = next(get_db())
    try:
        await send_weekly_digest(db)
    finally:
        db.close()

def start_scheduler(app):
    scheduler.add_job(
        run_crawl_job,
        trigger='interval',
        hours=4,
        id='crawler',
        replace_existing=True,
        next_run_time=datetime.now()
    )
    scheduler.add_job(
        run_digest_job,
        trigger='cron',
        day_of_week='sun',
        hour=9,
        minute=0,
        id='weekly_digest',
        replace_existing=True
    )
    scheduler.start()
