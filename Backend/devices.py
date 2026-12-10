"""
devices.py — security helpers for connecting cloud device accounts (Withings, later others).

- Device tokens are stored encrypted (Fernet), with a key derived from HEALTHTRACK_SECRET_KEY,
  so a copied database file does not expose users' Withings accounts.
- The OAuth `state` is a short-lived signed token saying which HealthTrack user started the
  connection and which frontend to send them back to. The callback checks it, which also
  blocks cross-site request forgery.
"""
import base64
import hashlib
from datetime import datetime, timedelta, timezone

from cryptography.fernet import Fernet, InvalidToken
from jose import JWTError, jwt

STATE_PURPOSE = "device-oauth"
STATE_MINUTES = 10


def _fernet(secret_key: str) -> Fernet:
    key = hashlib.sha256(f"healthtrack-device-tokens:{secret_key}".encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt_token(token: str, secret_key: str) -> str:
    return _fernet(secret_key).encrypt(token.encode()).decode()


def decrypt_token(stored: str, secret_key: str) -> str | None:
    """None if the token cannot be decrypted (e.g. the secret key changed): reconnect needed."""
    try:
        return _fernet(secret_key).decrypt(stored.encode()).decode()
    except (InvalidToken, ValueError):
        return None


def make_state(user_id: int, provider: str, return_to: str, secret_key: str, algorithm: str = "HS256") -> str:
    payload = {
        "purpose": STATE_PURPOSE,
        "sub": str(user_id),
        "provider": provider,
        "return_to": return_to,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=STATE_MINUTES),
    }
    return jwt.encode(payload, secret_key, algorithm=algorithm)


def read_state(state: str, provider: str, secret_key: str, algorithm: str = "HS256") -> dict | None:
    """{"user_id", "return_to"} if the state is genuine, unexpired and for this provider; else None."""
    try:
        payload = jwt.decode(state, secret_key, algorithms=[algorithm])
    except JWTError:
        return None
    if payload.get("purpose") != STATE_PURPOSE or payload.get("provider") != provider:
        return None
    try:
        return {"user_id": int(payload["sub"]), "return_to": payload.get("return_to") or ""}
    except (KeyError, TypeError, ValueError):
        return None
