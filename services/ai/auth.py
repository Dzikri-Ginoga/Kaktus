import os
import secrets

from fastapi import Header, HTTPException


def require_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    expected = os.getenv("AI_INTERNAL_API_KEY", "").strip()
    provided = (x_internal_api_key or "").strip()
    if not expected or not provided or not secrets.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")
