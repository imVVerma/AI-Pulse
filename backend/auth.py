import os
from datetime import datetime
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
import httpx

CLERK_DOMAIN = os.getenv("CLERK_DOMAIN")
if not CLERK_DOMAIN:
    # Fallback to empty string to avoid crash during import if .env not loaded
    CLERK_DOMAIN = ""

CLERK_JWKS_URL = f"https://{CLERK_DOMAIN}/.well-known/jwks.json"

security = HTTPBearer()

_jwks_cache = None
_jwks_fetched_at = None

async def get_jwks():
    async with httpx.AsyncClient() as client:
        r = await client.get(CLERK_JWKS_URL)
        r.raise_for_status()
        return r.json()

async def get_jwks_cached():
    global _jwks_cache, _jwks_fetched_at
    now = datetime.utcnow()
    # Refresh every hour
    if _jwks_cache is None or (now - _jwks_fetched_at).total_seconds() > 3600:
        _jwks_cache = await get_jwks()
        _jwks_fetched_at = now
    return _jwks_cache

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> dict:
    """
    Verify Clerk JWT. Returns decoded payload containing:
      sub: str  — Clerk user ID (e.g. "user_2abc123")
    Raises 401 if token is invalid or expired.
    """
    token = credentials.credentials
    try:
        jwks = await get_jwks_cached()
        payload = jwt.decode(
            token,
            jwks,
            algorithms=["RS256"],
            options={"verify_aud": False}
        )
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token"
        )
