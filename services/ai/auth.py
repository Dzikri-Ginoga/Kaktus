import os
import secrets

from fastapi import Header, HTTPException


def require_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    expected = os.getenv("AI_INTERNAL_API_KEY", "")
    if not expected or not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")
