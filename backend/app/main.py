"""VASTRA AI API entrypoint.  Run: uvicorn app.main:app --reload"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router
from .api.sellers import router as sellers_router
from .config import get_settings
from .db import init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


settings = get_settings()
app = FastAPI(title="VASTRA AI API", version="1.0.0", lifespan=lifespan,
              description="Visual Attribute & Specification Tagging for Retail Assets: evidence-backed catalogue records from product photos.")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(router)
app.include_router(sellers_router, prefix="/v1")


@app.get("/health")
def health():
    return {"status": "ok", "llm_provider": settings.llm_provider, "model_revision": settings.model_revision}
