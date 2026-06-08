from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from ..database import get_db
from ..tasks.digest import send_weekly_digest

router = APIRouter(prefix="/api/digest")

@router.post("/send")
def trigger_digest(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    background_tasks.add_task(send_weekly_digest, db)
    return {"message": "Digest sent to your email"}
