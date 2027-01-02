"""Run with python -m uvicorn main:app --host 127.0.0.1 --port 8000."""

from pathlib import Path
from threading import Lock
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

import auth
import google_login

app = FastAPI(title="Issue Tracker • Auth lab")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
# This short-lived cookie holds Google login state, separate from the app session.
app.add_middleware(
    SessionMiddleware,
    secret_key=auth.random_token(),
    session_cookie="oidc_flow",
    same_site="lax",
    max_age=600,
)
app.include_router(google_login.router)

issues = {
    500: {"title": "Login bug", "created_by": "101"},
    501: {"title": "Payment bug", "created_by": "102"},
}
issue_lock = Lock()


@app.middleware("http")
async def require_local_origin(request: Request, call_next):
    # The lab UI and Swagger send an Origin on writes. Reject other sites.
    is_write = request.method in {"POST", "DELETE", "PUT", "PATCH"}
    if is_write and request.headers.get("origin") != auth.ORIGIN:
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(Path(__file__).with_name("lab.html"))


# Each alias tells FastAPI which dependency must succeed before a route runs.
# PasswordUser is for login. CurrentUser accepts either an app session or a JWT.
PasswordUser = Annotated[dict, Depends(auth.check_password)]
CurrentUser = Annotated[dict, Depends(auth.current_user)]
VerifiedJWT = Annotated[dict, Depends(auth.verified_claims)]


@app.post("/login/session")
def login_session(request: Request, response: Response, user: PasswordUser):
    auth.clear_cookies(request, response)
    auth.start_session(response, user["id"])
    return user


@app.post("/login/token")
def login_token(request: Request, response: Response, user: PasswordUser):
    auth.clear_cookies(request, response)
    return auth.issue_pair(response, user["id"])


@app.post("/refresh")
def refresh(request: Request, response: Response):
    return auth.rotate(request, response)


@app.post("/logout")
def logout(request: Request, response: Response):
    # A family can have several unexpired JWTs after refresh. End them together.
    auth.logout_device(request, response)
    return {"message": "Logged out on this device"}


@app.post("/revoke")
def revoke(claims: VerifiedJWT):
    # Read the target jti from the verified bearer token, never from request JSON.
    auth.revoke_access(claims)
    return {"message": "JWT revoked. Try My profile, then Refresh JWT."}


@app.post("/logout-all")
def logout_all(request: Request, response: Response, user: CurrentUser):
    # Always use the authenticated account, even if a client supplies another ID.
    auth.logout_all(user["id"])
    auth.forget_user_cookies(request, response, user["id"])
    return {"message": "Logged out on all devices. Sign in again."}


@app.get("/me")
def me(user: CurrentUser):
    return user


@app.get("/admin")
def admin(user: CurrentUser):
    if user["role"] != "admin":
        raise HTTPException(403, "Admin access required")
    return {"message": "Welcome, admin"}


def can_delete(user, issue):
    """Admins can delete any issue. Employees may delete only their own."""
    if user["role"] == "admin":
        return True
    return user["role"] == "employee" and user["id"] == issue["created_by"]


@app.delete("/issues/{issue_id}")
def delete_issue(issue_id: int, user: CurrentUser):
    # Keep the ownership check and deletion together in this one-process lab.
    with issue_lock:
        issue = issues.get(issue_id)
        if issue is None:
            raise HTTPException(404, "Issue not found")
        if not can_delete(user, issue):
            raise HTTPException(403, "Only the creator or an admin can delete this issue")
        del issues[issue_id]
    return {"deleted": issue_id}
