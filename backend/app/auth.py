from datetime import datetime, timedelta, timezone
import hashlib, hmac, os, secrets
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.db import connect
from app.config import settings

bearer = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"

def verify_password(password: str, encoded: str) -> bool:
    try:
        algo, salt_hex, digest_hex = encoded.split("$", 2)
        if algo != "scrypt": return False
        digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except Exception:
        return False

def issue_token(user_id: str, email: str) -> str:
    cfg = settings()
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": user_id, "email": email, "iat": now, "exp": now + timedelta(hours=12)}, cfg.jwt_secret_key, algorithm="HS256")

def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    try:
        payload = jwt.decode(credentials.credentials, settings().jwt_secret_key, algorithms=["HS256"])
        user_id = payload.get("sub")
        if not user_id: raise ValueError("missing subject")
    except Exception:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    with connect() as conn:
        user = conn.execute("SELECT id,email,display_name,created_at FROM users WHERE id=%s", (user_id,)).fetchone()
    if not user:
        raise HTTPException(status_code=401, detail="Account not found.")
    return dict(user)
