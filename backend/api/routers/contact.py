from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.orm import Session

from core.rate_limit import RateLimit, client_ip
from db.database import get_db
from db.models import ContactMessage

router = APIRouter(prefix="/api/contact", tags=["Contact"])
_messages_per_visitor = RateLimit(limit=5, seconds=3600, name="contact")


class ContactRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=5000)


@router.post("", status_code=status.HTTP_201_CREATED)
def send_message(req: ContactRequest, request: Request, db: Session = Depends(get_db)):
    _messages_per_visitor.use(client_ip(request))
    db.add(ContactMessage(**req.model_dump()))
    db.commit()
    return {"status": "ok"}
