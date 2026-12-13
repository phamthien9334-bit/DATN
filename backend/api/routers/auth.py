from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from datetime import datetime, timedelta, timezone
import uuid

from db.database import get_db
from db.models import User, EmailVerification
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

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str

class VerifyRequest(BaseModel):
    email: EmailStr
    otp_code: str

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
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise credentials_exception
    return user

@router.post("/register")
def register(user_req: RegisterRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == user_req.email).first()
    if user:
        if user.is_verified == "true":
            raise HTTPException(status_code=400, detail="Email này đã được đăng ký và xác thực.")
    else:
        # Create unverified user
        hashed_password = get_password_hash(user_req.password)
        user = User(
            id=str(uuid.uuid4()),
            email=user_req.email,
            hashed_password=hashed_password,
            is_verified="false"
        )
        db.add(user)
    
    # Generate OTP
    otp = generate_otp()
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    
    # Update or create verification record
    verif = db.query(EmailVerification).filter(EmailVerification.email == user_req.email).first()
    if verif:
        verif.otp_code = otp
        verif.expires_at = expires
    else:
        verif = EmailVerification(email=user_req.email, otp_code=otp, expires_at=expires)
        db.add(verif)
        
    db.commit()
    
    # Send email
    if not send_otp_email(user_req.email, otp):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không gửi được email xác nhận. Vui lòng thử lại sau.",
        )
    
    return {"message": "Mã xác nhận đã được gửi đến email của bạn."}

@router.post("/verify")
def verify_email(req: VerifyRequest, db: Session = Depends(get_db)):
    verif = db.query(EmailVerification).filter(EmailVerification.email == req.email).first()
    if not verif or verif.otp_code != req.otp_code:
        raise HTTPException(status_code=400, detail="Mã OTP không hợp lệ hoặc không tồn tại.")
        
    if verif.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Mã OTP đã hết hạn.")
        
    user = db.query(User).filter(User.email == req.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")
        
    user.is_verified = "true"
    # Set trial period
    user.trial_expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    
    # Cleanup OTP
    db.delete(verif)
    db.commit()
    
    return {"message": "Tài khoản đã được xác thực thành công. Bạn có thể đăng nhập."}

@router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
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
