import logging
import os
import secrets
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timedelta, timezone
import bcrypt
import jwt

logger = logging.getLogger(__name__)


def load_env_files():
    """Load key=value pairs from root .env and backend/.env if not already in os.environ."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    root_dir = os.path.dirname(backend_dir)
    for env_path in (os.path.join(backend_dir, ".env"), os.path.join(root_dir, ".env")):
        if os.path.isfile(env_path):
            try:
                with open(env_path, "r", encoding="utf-8") as f:
                    for raw_line in f:
                        line = raw_line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        key, val = line.split("=", 1)
                        key = key.strip()
                        val = val.strip().strip('"').strip("'")
                        if key and key not in os.environ:
                            os.environ[key] = val
            except OSError:
                pass


load_env_files()

# Cấu hình Secret Key cho JWT (Nên đặt vào biến môi trường trong Production)
SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not SECRET_KEY or SECRET_KEY.startswith("replace-with-"):
    if os.getenv("ENV", "development").strip().lower() == "production":
        raise RuntimeError("JWT_SECRET_KEY must be set when ENV=production.")
    # No fixed fallback: a key published in the source would let anyone forge
    # tokens. Generate a random one per process; set JWT_SECRET_KEY in
    # backend/.env to keep sessions across restarts.
    SECRET_KEY = secrets.token_urlsafe(32)
    logger.warning(
        "JWT_SECRET_KEY is not set; using a random key for this process. "
        "Logins will not survive a restart."
    )
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not plain_password or not hashed_password:
        return False
    try:
        pw_bytes = plain_password.encode("utf-8")[:72]
        hash_bytes = hashed_password.encode("utf-8")
        return bcrypt.checkpw(pw_bytes, hash_bytes)
    except ValueError:
        # Stored value is not a valid bcrypt hash.
        logger.warning("Rejected login against a malformed password hash")
        return False


def get_password_hash(password: str) -> str:
    pw_bytes = password.encode("utf-8")[:72]
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt()).decode("utf-8")

def create_access_token(data: dict, expires_delta: timedelta = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def generate_otp():
    """Tạo mã OTP 6 số ngẫu nhiên"""
    return f"{secrets.randbelow(900000) + 100000:06d}"

_EMAIL_TEXT = {
    "register": (
        "Xác nhận đăng ký tài khoản Cassava Hub",
        "Mã OTP xác nhận đăng ký tài khoản của bạn là: {code}",
    ),
    "reset": (
        "Đặt lại mật khẩu Cassava Hub",
        "Mã OTP để đặt lại mật khẩu của bạn là: {code}",
    ),
}


def send_otp_email(to_email: str, otp_code: str, purpose: str = "register") -> bool:
    """
    Gửi OTP qua email và trả về True nếu gửi thành công.

    Khi chưa cấu hình đủ SMTP (chế độ giả lập), mã OTP được ghi vào log backend
    để kiểm thử. Khi đã cấu hình SMTP, mã OTP không bao giờ được ghi ra log.
    """
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = os.getenv("SMTP_PORT", 587)
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASSWORD")

    if not (smtp_host and smtp_user and smtp_pass):
        if os.getenv("ENV", "development").strip().lower() == "production":
            logger.error("SMTP is not configured; no verification email can be sent.")
            return False
        logger.warning(
            "SMTP is not configured; mock email mode is active. OTP for %s: %s",
            to_email,
            otp_code,
        )
        return True

    try:
        msg = MIMEMultipart()
        msg['From'] = smtp_user
        msg['To'] = to_email
        subject, code_line = _EMAIL_TEXT.get(purpose, _EMAIL_TEXT["register"])
        msg['Subject'] = subject

        body = f"""
        Xin chào,
        
        {code_line.format(code=otp_code)}
        Mã này có hiệu lực trong vòng 10 phút.
        
        Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.
        
        Trân trọng,
        Đội ngũ Cassava Hub.
        """
        msg.attach(MIMEText(body, 'plain'))

        server = smtplib.SMTP(smtp_host, int(smtp_port), timeout=15)
        server.starttls()
        server.login(smtp_user, smtp_pass)
        text = msg.as_string()
        server.sendmail(smtp_user, to_email, text)
        server.quit()
        return True
    except (smtplib.SMTPException, OSError, ValueError) as error:
        logger.error("Sending verification email failed: %s", error)
        return False
