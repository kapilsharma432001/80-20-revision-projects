"""Optional OIDC login. The only configured issuer is Google."""

import os

from authlib.integrations.base_client.errors import OAuthError
from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse

import auth

router = APIRouter()
oauth = OAuth()
client_id = os.getenv("GOOGLE_CLIENT_ID")
secret = os.getenv("GOOGLE_CLIENT_SECRET")
google = None
if client_id and secret:
    google = oauth.register(
        name="google",
        client_id=client_id,
        client_secret=secret,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile", "code_challenge_method": "S256"},
    )


@router.get("/login/google")
async def login(request: Request):
    if google is None:
        raise HTTPException(503, "Configure Google credentials as described in the README.")
    return await google.authorize_redirect(request, auth.ORIGIN + "/auth/callback")


@router.get("/auth/callback")
async def callback(request: Request):
    if google is None or not request.query_params.get("code"):
        raise HTTPException(400, "Google sign-in unavailable or cancelled")
    try:
        # Authlib checks state, exchanges the code with PKCE and validates the ID token.
        tokens = await google.authorize_access_token(request)
    except OAuthError:
        raise HTTPException(401, "Google sign-in failed") from None
    identity = tokens.get("userinfo")
    if not identity or not identity.get("sub"):
        raise HTTPException(401, "Missing verified identity")

    # Separate namespace for Google subjects. Never grant roles by email.
    uid = "google:" + identity["sub"]
    auth.users.setdefault(
        uid, {"id": uid, "name": identity.get("name", "Google user"), "role": "employee"}
    )
    response = RedirectResponse("/", status_code=303)
    auth.clear_cookies(request, response)
    auth.start_session(response, uid)
    return response
