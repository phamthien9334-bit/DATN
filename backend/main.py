from contextlib import asynccontextmanager
import logging
import os

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

from core.security import load_env_files
load_env_files()

from api.routers import genes, chat, workspace, auth, contact, expression, news
from db.database import create_tables
from services import news_service
from services.demo_account import ensure_demo_account
from anyio import CapacityLimiter
from anyio.lowlevel import RunVar

create_tables()
ensure_demo_account()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Tăng giới hạn Threadpool mặc định từ 40 lên 200/Worker để xử lý I/O đồng bộ (NCBI/Requests)
    RunVar("_default_thread_limiter").set(CapacityLimiter(200))
    news_service.warm_up()
    yield


app = FastAPI(title="Cassava Hub AI API - Refactored", lifespan=lifespan)

ENVIRONMENT = os.getenv("ENV", "development").strip().lower()


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    # Starlette re-raises the exception after this response is sent, so the
    # server log still records the full traceback.
    detail = str(exc) if ENVIRONMENT == "development" else "Lỗi máy chủ nội bộ"
    return JSONResponse(status_code=500, content={"detail": detail})
DEVELOPMENT_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
}


def get_allowed_origins() -> list[str]:
    configured_origins = os.getenv("ALLOWED_ORIGINS", "").strip()

    if not configured_origins or ENVIRONMENT == "development":
        if not configured_origins and ENVIRONMENT == "production":
            raise RuntimeError(
                "ALLOWED_ORIGINS must be set when ENV=production. "
                "Use a comma-separated list of trusted frontend origins."
            )
        if ENVIRONMENT == "development":
            extra = [
                origin.strip().rstrip("/")
                for origin in configured_origins.split(",")
                if origin.strip() and origin.strip() != "*"
            ]
            return sorted(DEVELOPMENT_ORIGINS.union(extra))

    origins = [origin.strip().rstrip("/") for origin in configured_origins.split(",") if origin.strip()]
    if not origins or "*" in origins:
        raise RuntimeError("ALLOWED_ORIGINS must contain explicit trusted origins, never '*'.")

    return origins


# Only explicitly trusted frontend origins can access the API.
origins = get_allowed_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(auth.router)
app.include_router(genes.router)
app.include_router(chat.router)
app.include_router(workspace.router)
app.include_router(expression.router)
app.include_router(contact.router)
app.include_router(news.router)

@app.get("/")
def read_root():
    return {"message": "Welcome to the Cassava Hub Backend API"}

@app.get("/api/status")
def get_status():
    return {"status": "ok", "service": "Cassava Hub Backend"}

if __name__ == "__main__":
    is_dev = ENVIRONMENT == "development"
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=is_dev)
