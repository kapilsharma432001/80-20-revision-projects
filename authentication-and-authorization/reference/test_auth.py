import time
from urllib.parse import parse_qs, urlparse

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

import auth
import google_login
import main


@pytest.fixture
def client(monkeypatch):
    auth.store.flushall()
    monkeypatch.setattr(main, "issues", {500: {"created_by": "101"}})
    with TestClient(main.app, base_url=auth.ORIGIN, headers={"Origin": auth.ORIGIN}) as c:
        yield c


def sign_in(client, uid, kind="session"):
    body = {"user_id": uid, "password": "demo-" + uid}
    result = client.post("/login/" + kind, json=body)
    assert result.status_code == 200, result.text
    if kind == "token":
        return {"Authorization": "Bearer " + result.json()["access_token"]}
    return {}


@pytest.mark.parametrize("kind", ["session", "token"])
@pytest.mark.parametrize("uid,status", [("102", 403), ("101", 200), ("103", 200)])
def test_delete(client, kind, uid, status):
    headers = sign_in(client, uid, kind)
    assert client.get("/me", headers=headers).json()["id"] == uid
    result = client.delete("/issues/500?created_by=102&role=admin", headers=headers)
    assert result.status_code == status
    assert (500 in main.issues) == (status == 403)


def test_role_and_logout(client):
    assert client.delete("/issues/500").status_code == 401
    sign_in(client, "102")
    sid = client.cookies["sid"]
    assert client.get("/admin").status_code == 403
    assert client.post("/logout").status_code == 200
    client.cookies.set("sid", sid)
    assert client.get("/me").status_code == 401
    client.cookies.clear()
    sign_in(client, "103")
    assert client.get("/admin").status_code == 200
    assert client.delete("/issues/999").status_code == 404


def test_expired_or_bad_bearer_cannot_fall_back_to_cookie(client, monkeypatch):
    sign_in(client, "103")
    monkeypatch.setattr(auth, "ACCESS_SECONDS", -60)
    expired = sign_in(device(), "102", "token")
    for header in [{"Authorization": "Bearer invalid"}, expired]:
        assert client.get("/me", headers=header).status_code == 401


def test_refresh_reuse(client):
    sign_in(client, "102", "token")
    first = client.cookies["refresh"]
    result = client.post("/refresh")
    assert result.status_code == 200
    second = client.cookies["refresh"]
    assert first != second
    for value in [first, second]:
        client.cookies.clear()
        client.cookies.set("refresh", value)
        assert client.post("/refresh").status_code == 401


def test_logout_rejects_already_issued_jwt(client):
    headers = sign_in(client, "101", "token")
    assert client.post("/logout").status_code == 200
    assert client.post("/refresh").status_code == 401
    assert client.get("/me", headers=headers).status_code == 401


def test_reject_cross_site_write(client):
    sign_in(client, "101")
    result = client.delete("/issues/500", headers={"Origin": "https://other.example"})
    assert result.status_code == 403
    assert 500 in main.issues


def test_login_validation(client):
    bad = {"user_id": "101", "password": "wrong"}
    assert client.post("/login/token", json=bad).status_code == 401


# Fake only the provider's network calls. Authlib still checks the signed ID token.
@pytest.mark.parametrize(
    "case,expected",
    [
        ("valid", 303),
        ("wrong_state", 401),
        ("wrong_aud", 401),
        ("wrong_nonce", 401),
        ("wrong_issuer", 401),
    ],
)
def test_google_flow(client, monkeypatch, case, expected):
    provider = google_login.OAuth().register(
        name="offline",
        client_id="lab",
        client_secret="local-test",
        authorize_url="https://provider.example/auth",
        client_kwargs={"scope": "openid", "code_challenge_method": "S256"},
    )
    monkeypatch.setattr(google_login, "google", provider)
    issuer = "https://provider.example"
    provider.server_metadata.update(
        issuer=issuer, id_token_signing_alg_values_supported=["RS256"]
    )
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key(), as_dict=True)
    public["kid"] = "lab"

    async def keys():
        return {"keys": [public]}

    async def exchange(**params):
        assert case != "wrong_state"
        assert params["code"] == "one-time-code" and params["code_verifier"]
        now = int(time.time())
        claims = {
            "iss": "https://other.example" if case == "wrong_issuer" else issuer,
            "sub": "103",
            "iat": now,
            "exp": now + 300,
            "aud": "other" if case == "wrong_aud" else "lab",
            "nonce": "other" if case == "wrong_nonce" else query["nonce"][0],
        }
        token = jwt.encode(claims, key, algorithm="RS256", headers={"kid": "lab"})
        return {"access_token": "offline", "id_token": token}

    monkeypatch.setattr(provider, "fetch_jwk_set", keys)
    monkeypatch.setattr(provider, "fetch_access_token", exchange)
    start = client.get("/login/google", follow_redirects=False)
    query = parse_qs(urlparse(start.headers["location"]).query)
    assert query["code_challenge_method"] == ["S256"]
    state = "other" if case == "wrong_state" else query["state"][0]
    callback = client.get(
        "/auth/callback", params={"code": "one-time-code", "state": state}, follow_redirects=False
    )
    assert callback.status_code == expected, callback.text
    if case == "valid":
        assert client.get("/me").json()["id"] == "google:103"
        assert client.get("/admin").status_code == 403
        copied = client.cookies["sid"]
        assert client.post("/logout-all").status_code == 200
        client.cookies.set("sid", copied)
        assert client.get("/me").status_code == 401
    else:
        assert client.get("/me").status_code == 401


# Each TestClient below has its own cookies, like an independent browser profile.
def device():
    return TestClient(main.app, base_url=auth.ORIGIN, headers={"Origin": auth.ORIGIN})


def refreshed_header(client):
    result = client.post("/refresh")
    assert result.status_code == 200
    return {"Authorization": "Bearer " + result.json()["access_token"]}


def test_revoke_one_jwt_does_not_revoke_sibling_or_refresh(client):
    first = sign_in(client, "101", "token")
    second = refreshed_header(client)
    assert client.get("/me", headers=first).status_code == 200
    assert client.post("/revoke", headers=first).status_code == 200

    # Reuse the exact copied JWT. Test the API, not just the browser's memory.
    assert client.get("/me", headers=first).status_code == 401
    assert client.delete("/issues/500", headers=first).status_code == 401
    assert 500 in main.issues
    assert client.get("/me", headers=second).status_code == 200
    latest = refreshed_header(client)
    assert client.get("/me", headers=latest).status_code == 200

    token = first["Authorization"].split()[1]
    claims = jwt.decode(token, auth.SIGNING_KEY, algorithms=["HS256"], audience="issues")
    ttl = auth.store.ttl("revoked:" + claims["jti"])
    assert 0 < ttl <= claims["exp"] - int(time.time()) + 1


def test_device_logout_ends_sibling_jwts_but_leaves_phone_active(client):
    phone = device()
    phone_token = sign_in(phone, "101", "token")
    old = sign_in(client, "101", "token")
    new = refreshed_header(client)
    saved_refresh = client.cookies["refresh"]

    # An API caller can log out with only a bearer token.
    assert device().post("/logout", headers=new).status_code == 200
    assert client.cookies["refresh"] == saved_refresh
    for headers in (old, new):
        assert client.get("/me", headers=headers).status_code == 401
    assert client.post("/refresh").status_code == 401
    assert phone.get("/me", headers=phone_token).status_code == 200
    assert phone.post("/refresh").status_code == 200


@pytest.mark.parametrize("initiator", ["session", "token"])
def test_logout_all_devices(client, initiator):
    laptop, phone, tablet, rahul = client, device(), device(), device()
    sign_in(laptop, "101")
    session = laptop.cookies["sid"]
    old = sign_in(phone, "101", "token")
    new = refreshed_header(phone)
    saved_refresh = phone.cookies["refresh"]
    sign_in(tablet, "101")
    other = sign_in(rahul, "102", "token")

    # An untrusted user_id must never choose whose account gets logged out.
    caller = laptop if initiator == "session" else phone
    headers = {} if initiator == "session" else new
    result = caller.post("/logout-all?user_id=102", headers=headers, json={"user_id": "102"})
    assert result.status_code == 200
    assert "sid" not in caller.cookies and "refresh" not in caller.cookies
    assert tablet.get("/me").status_code == 401
    assert laptop.get("/me").status_code == 401
    for token in [old, new]:
        assert phone.get("/me", headers=token).status_code == 401
    assert phone.post("/refresh").status_code == 401

    # Logging back in creates new credentials. Stolen old ones stay invalid.
    fresh = sign_in(laptop, "101", "token")
    assert laptop.get("/me", headers=fresh).status_code == 200
    copy = device()
    copy.cookies.set("sid", session)
    copy.cookies.set("refresh", saved_refresh)
    assert copy.get("/me").status_code == 401
    assert copy.get("/me", headers=new).status_code == 401
    assert copy.post("/refresh").status_code == 401
    assert rahul.get("/me", headers=other).status_code == 200
    assert rahul.post("/refresh").status_code == 200


def test_logout_all_requires_authentication_and_local_origin(client):
    assert client.post("/logout-all").status_code == 401
    sign_in(client, "101")
    assert client.post("/revoke").status_code == 401
    assert (
        client.post("/logout-all", headers={"Authorization": "Bearer invalid"}).status_code == 401
    )
    assert (
        client.post("/logout-all", headers={"Origin": "https://other.example"}).status_code == 403
    )
    assert client.get("/me").status_code == 200


def test_denied_jwt_cannot_logout_all_or_change_other_login(client):
    token = sign_in(client, "101", "token")
    assert client.post("/revoke", headers=token).status_code == 200
    assert client.post("/logout-all", headers=token).status_code == 401
    assert client.post("/refresh").status_code == 200


def test_mixed_credentials_target_only_the_authenticated_account(client):
    phone = device()
    kapil = sign_in(phone, "101", "token")
    sign_in(client, "102")
    assert client.post("/logout-all", headers=kapil).status_code == 200
    assert phone.get("/me", headers=kapil).status_code == 401
    assert client.get("/me").json()["id"] == "102"


def test_reuse_ends_access_jwts_too(client):
    first = sign_in(client, "101", "token")
    previous = client.cookies["refresh"]
    second = refreshed_header(client)
    copy = device()
    copy.cookies.set("refresh", previous)
    assert copy.post("/refresh").status_code == 401
    assert client.get("/me", headers=first).status_code == 401
    assert client.get("/me", headers=second).status_code == 401
    assert client.post("/refresh").status_code == 401


def test_logout_all_preserves_new_logins_and_can_be_repeated(client):
    first = sign_in(client, "101", "token")
    assert client.post("/logout-all", headers=first).status_code == 200
    sign_in(client, "101")
    assert client.get("/me").status_code == 200
    new_device = device()
    second = sign_in(new_device, "101", "token")
    assert new_device.post("/refresh").status_code == 200
    assert client.post("/logout-all").status_code == 200
    assert new_device.get("/me", headers=second).status_code == 401
    assert new_device.post("/refresh").status_code == 401


def test_role_change_takes_effect_on_existing_jwt(client, monkeypatch):
    headers = sign_in(client, "103", "token")
    assert client.get("/admin", headers=headers).status_code == 200
    monkeypatch.setitem(auth.users["103"], "role", "employee")
    assert client.get("/admin", headers=headers).status_code == 403
    assert client.delete("/issues/500", headers=headers).status_code == 403
