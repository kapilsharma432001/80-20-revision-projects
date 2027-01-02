"""Authentication for a single-process FastAPI exercise. Restarting resets all data."""

import secrets
import time
from hashlib import sha256
from threading import Lock

import jwt
from fakeredis import FakeRedis
from fastapi import HTTPException, Request, Response
from pwdlib import PasswordHash
from pydantic import BaseModel, Field

ORIGIN = "http://127.0.0.1:8000"
SESSION_SECONDS = 7 * 86400
ACCESS_SECONDS = 15 * 60
REFRESH_SECONDS = 30 * 86400
SIGNING_KEY = secrets.token_bytes(32)

# FakeRedis implements the Redis commands in memory. Values come back as strings.
store = FakeRedis(decode_responses=True)
# Prevent two simultaneous refreshes from consuming the same token successfully.
# This lock only coordinates threads in this one process.
login_lock = Lock()

users = {
    "101": {"id": "101", "name": "Kapil", "role": "employee"},
    "102": {"id": "102", "name": "Rahul", "role": "employee"},
    "103": {"id": "103", "name": "Admin", "role": "admin"},
}
passwords = PasswordHash.recommended()
# Public demo credentials. Only password accounts have a password hash.
hashes = {uid: passwords.hash("demo-" + uid) for uid in users}


class Login(BaseModel):
    user_id: str
    password: str = Field(max_length=128)


def check_password(login: Login):
    """Verify the supplied password before returning any account data."""
    saved = hashes.get(login.user_id)
    if not saved or not passwords.verify(login.password, saved):
        raise HTTPException(401, "Incorrect credentials")
    return users[login.user_id]


def random_token():
    return secrets.token_urlsafe(32)


def digest(value):
    # Store fingerprints of unpredictable cookie secrets. Passwords need Argon2.
    return sha256(value.encode()).hexdigest()


def set_cookie(response: Response, name, token, seconds):
    # HTTP is for this loopback lab only. Use Secure cookies over HTTPS in deployment.
    response.set_cookie(name, token, max_age=seconds, httponly=True, samesite="lax")


# 1. The user's version applies to sessions, access JWTs and refresh families.
def current_version(uid):
    """Every account starts at 0. This counter must outlive its credentials."""
    return int(store.get("version:" + uid) or 0)


def logout_all(uid):
    """Advance this authenticated user's version once, without scanning Redis."""
    with login_lock:
        store.incr("version:" + uid)


def validate_login(record):
    """Reject a missing, expired or globally invalidated login."""
    if not record or int(record["deadline"]) <= time.time():
        raise HTTPException(401, "Login missing or expired")
    if int(record["version"]) != current_version(record["uid"]):
        raise HTTPException(401, "Logged out on all devices")
    return record["uid"]


# 2. An opaque session cookie identifies a single server-side record.
def start_session(response: Response, uid):
    """Create a new session after password or Google authentication."""
    token = random_token()
    key = "session:" + digest(token)
    deadline = int(time.time()) + SESSION_SECONDS
    record = {"uid": uid, "version": current_version(uid), "deadline": deadline}
    store.hset(key, mapping=record)
    store.expireat(key, deadline)
    set_cookie(response, "sid", token, SESSION_SECONDS)


# 3. A JWT has its own jti, a family ID for this login and a version for this user.
def access_token(uid, family, version, deadline):
    """Sign one JWT. Never extend it beyond this login's absolute deadline."""
    now = int(time.time())
    claims = {
        "sub": uid,
        "iss": ORIGIN,
        "aud": "issues",
        "iat": now,
        "exp": min(now + ACCESS_SECONDS, deadline),
        "jti": random_token(),
        "family": family,
        "token_version": version,
    }
    return jwt.encode(claims, SIGNING_KEY, algorithm="HS256")


def verified_claims(request: Request):
    """Check the JWT first. Only then trust its identifiers for Redis lookups."""
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Expected a Bearer token")
    try:
        claims = jwt.decode(
            token,
            SIGNING_KEY,
            algorithms=["HS256"],
            issuer=ORIGIN,
            audience="issues",
            options={"require": ["sub", "exp", "iat", "jti", "family", "token_version"]},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid or expired access token") from None

    # Single token: the signature can be valid even after we revoke this jti.
    if store.exists("revoked:" + claims["jti"]):
        raise HTTPException(401, "Access token revoked")

    # One device: its family must still exist. All devices: validate_login also
    # compares the family's version to the current account version.
    record = store.hgetall("active:" + claims["family"])
    uid = validate_login(record)
    if claims["sub"] != uid or claims["token_version"] != int(record["version"]):
        raise HTTPException(401, "Token does not match login")
    return claims


def revoke_access(claims):
    """Deny only this verified JWT until its original expiry. Refresh still works."""
    if claims["exp"] > time.time():
        store.set("revoked:" + claims["jti"], "1", exat=claims["exp"])


def current_user(request: Request):
    """Both authentication methods lead to the same authorization rules."""
    # Never let an invalid bearer token fall back to a valid cookie.
    if "authorization" in request.headers:
        uid = verified_claims(request)["sub"]
    else:
        sid = request.cookies.get("sid", "")
        uid = validate_login(store.hgetall("session:" + digest(sid)))

    # Look up the current role server-side. Ignore role or owner fields from the client.
    if uid not in users:
        raise HTTPException(401, "Unknown user")
    return users[uid]


# 4. Every refresh token from one login belongs to the same family.
def issue_pair(response: Response, uid, family=None, deadline=None):
    """Create a new family on login. Rotation keeps the existing deadline."""
    if family is None:
        family = random_token()
        deadline = int(time.time()) + REFRESH_SECONDS
    version = current_version(uid)
    token = random_token()
    fingerprint = digest(token)

    # Keep previous fingerprints until the original deadline so we can spot reuse.
    store.set("token:" + fingerprint, family, exat=deadline)
    store.hset(
        "active:" + family,
        mapping={
            "uid": uid,
            "fingerprint": fingerprint,
            "deadline": deadline,
            "version": version,
        },
    )
    store.expireat("active:" + family, deadline)
    set_cookie(response, "refresh", token, deadline - int(time.time()))
    access = access_token(uid, family, version, deadline)
    return {"access_token": access, "token_type": "bearer"}


def rotate(request: Request, response: Response):
    """Only the latest refresh token may be used, and only once."""
    fingerprint = digest(request.cookies.get("refresh", ""))
    with login_lock:
        family = store.get("token:" + fingerprint)
        active = store.hgetall("active:" + family) if family else {}
        # Check the saved version BEFORE issuing anything under the latest version.
        uid = validate_login(active)
        if active["fingerprint"] != fingerprint:
            # Reuse ends all JWTs and refresh tokens in this family only.
            store.delete("active:" + family)
            raise HTTPException(401, "Refresh token reused. Sign in again.")
        return issue_pair(response, uid, family, int(active["deadline"]))


# 5. Logout deletes the server record as well as expiring the browser cookie.
def forget_cookies(response: Response):
    response.delete_cookie("sid")
    response.delete_cookie("refresh")


def clear_cookies(request: Request, response: Response):
    """End the cookie-backed login, including when switching accounts."""
    with login_lock:
        sid = request.cookies.get("sid", "")
        store.delete("session:" + digest(sid))
        refresh = request.cookies.get("refresh", "")
        family = store.get("token:" + digest(refresh))
        if family:
            store.delete("active:" + family)
    forget_cookies(response)


def logout_device(request: Request, response: Response):
    """Accept cookies or a bearer by itself. Never end an unrelated cookie login."""
    if "authorization" not in request.headers:
        clear_cookies(request, response)
        return
    family = verified_claims(request)["family"]
    with login_lock:
        store.delete("active:" + family)
        refresh = request.cookies.get("refresh", "")
        if store.get("token:" + digest(refresh)) == family:
            response.delete_cookie("refresh")


def forget_user_cookies(request: Request, response: Response, uid):
    # A bearer may have been sent alongside another account's cookies.
    # Expire only cookies belonging to the user who just signed out everywhere.
    sid = request.cookies.get("sid", "")
    if store.hget("session:" + digest(sid), "uid") == uid:
        response.delete_cookie("sid")
    token = request.cookies.get("refresh", "")
    family = store.get("token:" + digest(token))
    if family and store.hget("active:" + family, "uid") == uid:
        response.delete_cookie("refresh")
