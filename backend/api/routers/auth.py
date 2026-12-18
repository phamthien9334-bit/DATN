from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime, timedelta, timezone
import secrets
import uuid

from core.rate_limit import RateLimit, client_ip
from db.database import get_db
from db.models import User, EmailVerification
from services.demo_account import get_demo_credentials
from core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    ACCESS_TOKEN_EXPIRE_MINUTES,
    generate_otp,
    send_otp_email
)
import jwt
from core.security import SECRET_KEY, ALGORITHM

router = APIRouter(prefix="/api/auth", tags=["Auth"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# Limits against password and code guessing, and against flooding an inbox.
MAX_OTP_ATTEMPTS = 5
OTP_LIFETIME = timedelta(minutes=10)
_failed_logins = RateLimit(limit=8, seconds=15 * 60, name="failed_logins")
_failed_logins_by_ip = RateLimit(limit=40, seconds=15 * 60, name="failed_logins_ip")
_failed_otps = RateLimit(limit=MAX_OTP_ATTEMPTS, seconds=10 * 60, name="failed_otps")
_codes_per_email = RateLimit(limit=4, seconds=15 * 60, name="codes_email")
_codes_per_ip = RateLimit(limit=15, seconds=60 * 60, name="codes_ip")

RESET_SENT_MESSAGE = "Nếu email này có tài khoản, mã đặt lại mật khẩu đã được gửi tới hộp thư."


def normalize_email(email: str) -> str:
    """Emails are stored and compared in lower case."""
    return email.strip().lower()


def find_user(db: Session, email: str) -> User | None:
    # lower() on the column also finds accounts saved before emails were normalized.
    return db.query(User).filter(func.lower(User.email) == normalize_email(email)).first()


def find_code(db: Session, email: str) -> EmailVerification | None:
    return db.query(EmailVerification).filter(
        func.lower(EmailVerification.email) == normalize_email(email)
    ).first()


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)

class VerifyRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(max_length=12)
    # Set again here: only the person who can read the inbox may choose it.
    password: str = Field(min_length=6, max_length=128)

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class UserResponse(BaseModel):
    id: str
    email: str
    role: str
    is_verified: str
    trial_expires_at: datetime | None
    trial_searches_left: str

# Dependency to get current user
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception
    user = find_user(db, email)
    if user is None:
        raise credentials_exception
    return user


def _issue_code(db: Session, email: str) -> str:
    """Store a fresh one-time code for this email, replacing any earlier one."""
    otp = generate_otp()
    expires = datetime.now(timezone.utc) + OTP_LIFETIME
    verif = find_code(db, email)
    if verif:
        verif.otp_code = otp
        verif.expires_at = expires
    else:
        db.add(EmailVerification(email=email, otp_code=otp, expires_at=expires))
    db.commit()
    return otp


def _use_code(db: Session, req: VerifyRequest, too_many_message: str) -> User:
    """Check the emailed code, set the password given with it and return the user."""
    email = normalize_email(req.email)
    verif = find_code(db, email)
    if not verif:
        raise HTTPException(status_code=400, detail="Mã OTP không hợp lệ hoặc không tồn tại.")
    if not secrets.compare_digest(verif.otp_code.encode(), req.otp_code.strip().encode()):
        if _failed_otps.add(email) >= MAX_OTP_ATTEMPTS:
            db.delete(verif)
            db.commit()
            _failed_otps.reset(email)
            raise HTTPException(status_code=400, detail=too_many_message)
        raise HTTPException(status_code=400, detail="Mã OTP không hợp lệ hoặc không tồn tại.")

    if verif.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Mã OTP đã hết hạn.")

    user = find_user(db, email)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    user.hashed_password = get_password_hash(req.password)
    _failed_otps.reset(email)
    db.delete(verif)
    return user


@router.post("/register")
def register(user_req: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(user_req.email)
    _codes_per_ip.use(client_ip(request))
    _codes_per_email.use(email)
    user = find_user(db, email)
    if user:
        if user.is_verified == "true":
            raise HTTPException(status_code=400, detail="Email này đã được đăng ký và xác thực.")
    else:
        db.add(User(
            id=str(uuid.uuid4()),
            email=email,
            hashed_password=get_password_hash(user_req.password),
            is_verified="false",
        ))

    otp = _issue_code(db, email)
    if not send_otp_email(email, otp):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không gửi được email xác nhận. Vui lòng thử lại sau.",
        )

    return {"message": "Mã xác nhận đã được gửi đến email của bạn."}

@router.post("/verify")
def verify_email(req: VerifyRequest, db: Session = Depends(get_db)):
    user = _use_code(db, req, "Nhập sai quá nhiều lần. Vui lòng đăng ký lại để nhận mã mới.")
    if user.is_verified != "true":
        user.is_verified = "true"
        user.trial_expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    db.commit()
    return {"message": "Tài khoản đã được xác thực thành công. Bạn có thể đăng nhập."}

@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    """Email a code for choosing a new password.

    The answer is the same whether or not the account exists, so this cannot
    be used to find out who is registered.
    """
    email = normalize_email(req.email)
    _codes_per_ip.use(client_ip(request))
    _codes_per_email.use(email)

    demo = get_demo_credentials()
    user = find_user(db, email)
    if user is None or user.is_verified != "true" or (demo and demo["email"] == email):
        return {"message": RESET_SENT_MESSAGE}

    otp = _issue_code(db, email)
    if not send_otp_email(email, otp, purpose="reset"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không gửi được email. Vui lòng thử lại sau.",
        )
    return {"message": RESET_SENT_MESSAGE}

@router.post("/reset-password")
def reset_password(req: VerifyRequest, db: Session = Depends(get_db)):
    user = _use_code(db, req, "Nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.")
    if user.is_verified != "true":
        raise HTTPException(status_code=400, detail="Mã OTP không hợp lệ hoặc không tồn tại.")
    db.commit()
    return {"message": "Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới."}

@router.get("/demo-account")
def demo_account():
    """Public credentials of the shared demo account, shown on the login page."""
    credentials = get_demo_credentials()
    if credentials is None:
        return {"enabled": False}
    return {"enabled": True, **credentials}

@router.post("/login")
def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    email = normalize_email(form_data.username)
    ip = client_ip(request)
    login_key = f"{ip}|{email}"
    _failed_logins.check(login_key)
    _failed_logins_by_ip.check(ip)

    user = find_user(db, email)
    if not user or not verify_password(form_data.password, user.hashed_password):
        _failed_logins.add(login_key)
        _failed_logins_by_ip.add(ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    _failed_logins.reset(login_key)
    if user.is_verified != "true":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản chưa được xác thực. Vui lòng kiểm tra email."
        )

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "role": user.role}, expires_delta=access_token_expires
    )

    return {"access_token": access_token, "token_type": "bearer"}

@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "role": current_user.role,
        "is_verified": current_user.is_verified,
        "trial_expires_at": current_user.trial_expires_at,
        "trial_searches_left": current_user.trial_searches_left
    }
