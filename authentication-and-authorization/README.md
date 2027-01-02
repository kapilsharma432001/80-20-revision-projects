# FastAPI authentication lab

Build a small Issue Tracker backend. Your first goal is to predict which of Kapil’s credentials will still work after each kind of logout, then prove it by calling the API. The reference implementation works as soon as you install the dependencies. Practice runs leave it intact.

## 1. Set up once on macOS

Unzip the download. Open Terminal in the folder containing `main.py` and this README. The lab was tested with Python 3.12. No Docker, Redis server, database, Node.js or Google account is required for the local exercises.

```bash
python3 --version
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pytest -q
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Expect **27 passing tests** in the complete project. Open [the practice page](http://127.0.0.1:8000/) using that exact host and port. An initial **401** means you have no login yet. Use **Control+C** to stop the server. Restarting restores the issues and resets all local logins, so **keep the same server running throughout a revocation experiment**.

| Demo account | User ID | Password | Can delete |
|---|---|---|---|
| Kapil | 101 | `demo-101` | Issue 500 |
| Rahul | 102 | `demo-102` | Issue 501 |
| Admin | 103 | `demo-103` | Either issue |

The page supplies the demo passwords. Changing the dropdown only selects the **next** account. Click **Session** or **JWT** to sign in. The page replaces any previous login in that browser.

## 2. Try the new behaviour in five minutes

A **device** in this exercise means one independent login. Open one normal window and one private window. Two normal tabs usually share cookies.

| Step | Action | Expected result |
|---|---|---|
| 1 | Normal window A → Kapil → JWT → My profile | 200 |
| 2 | Private window B → Kapil → Session → My profile | 200 |
| 3 | A → Revoke this JWT → My profile | 401. The page deliberately sends the same token again. |
| 4 | A → Refresh JWT → My profile | 200. Only the previous JWT was revoked. |
| 5 | A → Log out here → Refresh JWT | 401. This login has ended. |
| 6 | B → My profile | 200. The second login still works. |
| 7 | A → JWT to log in as Kapil again | 200 |
| 8 | B → Log out all devices | 200. B is also signed out. |
| 9 | A → My profile, then Refresh JWT | Both return 401, even before the JWT expires. |
| 10 | A → JWT → My profile | 200. Fresh logins use the new account version. |

**Extra check:** Use a different browser for Rahul. His profile should still work after Kapil logs out everywhere. As Rahul, try deleting issue 500, then 501. Expect 403 and 200 respectively.

## 3. Practice again without seeing the answers

Keep the files at the project root as your answer key. Run this from the root after setup. In a new Terminal window, activate the environment again first.

```bash
source .venv/bin/activate
python practice.py logout
cd attempts/logout-01
python -m pytest -q -x --tb=short
```

The first failure is intentional. Open `TASKS.md` in the new folder. Each missing function body contains a `TODO` and raises `NotImplementedError`. The signatures, routes, UI and tests are ready. Write your code **inside the attempt**.

1. Spend two minutes writing the algorithm in your own words.
2. Implement the functions in the checklist. Use the first failing test to guide the next edit.
3. Run `python -m pytest -q -x --tb=short` after edits. Use `python -m pytest -q` for the final check.
4. Stop the reference server. From your attempt folder, run the same Uvicorn command as above and repeat the browser experiment.
5. Compare your answer with the root files only after trying it independently.

**Next repetition** — from inside the attempt, stop Uvicorn and run the following.

```bash
cd ../..
python practice.py logout
cd attempts/logout-02
```

Use the folder name printed by the script. Each run creates a new numbered folder and preserves all previous work. To repeat only the browser demo, restart Uvicorn from the project root. You can reuse the same virtual environment.

### Pick one drill per sitting

The times are practice targets. Your first attempt may take longer.

| Command from the root | Focus | Target |
|---|---|---|
| `python practice.py logout` | Account versions, denylist, verification and logout routes | 20–30 min |
| `python practice.py session` | Passwords, cookies, FastAPI dependencies, owner and admin checks | 20–30 min |
| `python practice.py jwt` | Signing, verification, rotation and reuse detection | 25–35 min |
| `python practice.py google` | OIDC redirect and callback with offline tests | 10–15 min |
| `python practice.py full` | All the above TODOs together | Split across sessions |

For the first round, use the algorithms below. In round two, rely on the checklist and tests. In round three, try to explain how a signed, unexpired JWT can receive a 401 before opening the files.

## 4. Algorithms and code map

Start at the route in `main.py` and follow its FastAPI dependency into `auth.py`. The dependency resolves the authenticated user before the route checks permissions. The tests in `test_auth.py` provide examples of actual requests.

### Login and authorization

- **Session** — `POST /login/session` verifies an Argon2 password hash, generates an opaque random token and saves a record under its digest for seven days. The browser gets an HttpOnly `sid` cookie.
- **JWT** — `POST /login/token` creates a login family, issues a 15-minute HS256 JWT and sets an opaque HttpOnly refresh cookie. A family means all credentials descended from one login.
- **Profile** — `GET /me` accepts a session or bearer JWT. An explicit invalid bearer always fails, even if the browser also holds a valid cookie.
- **Authorization** — `GET /admin` checks the current role. `DELETE /issues/{issue_id}` permits an admin or the employee whose verified ID matches the stored creator. The client cannot select its role or the issue owner.
- **Rotation** — `POST /refresh` validates the refresh fingerprint, active family, deadline and account version. It replaces the refresh token and mints a fresh access JWT, preserving the original 30-day deadline. Reusing a consumed refresh token ends that family, including its access JWTs. Normal rotation alone leaves previous unexpired access JWTs usable.

### Three ways to revoke access

| Route | Algorithm | Scope |
|---|---|---|
| `POST /revoke` | Verify the bearer JWT. Store its `jti` in the denylist until its original `exp`. Reject the same JWT on every protected endpoint. | One JWT. Other JWTs and refresh remain usable. |
| `POST /logout` | Delete the current session or active family. Clear matching local cookies. A bearer alone can also end its own family. | One login, including older access JWTs issued before rotation. |
| `POST /logout-all` | Authenticate with a session or valid bearer. Increment only that user’s version. Clear matching local cookies. | All earlier sessions, JWTs and refresh tokens for this account. Other users are unaffected. |

Imagine that Kapil’s laptop and phone both logged in at version 0. Logout everywhere increments `version:101` to 1. Both devices still hold version 0 credentials. The server rejects them on their next use, including refresh. Their old records expire naturally. The browser that requested logout cannot erase cookies on a different machine.

**Trade-off:** The signature is still verified locally. This version also consults server state on every protected request, so verification is no longer fully stateless. Immediate revocation applies to the next authentication check. It cannot cancel work already authorized.

### Redis keys to remember

| Key | Purpose | Lifetime |
|---|---|---|
| `version:<uid>` | Current account version, initially 0 | No expiry |
| `session:<digest>` | User, version and session deadline | 7 days |
| `active:<family>` | Current refresh fingerprint, user, version and deadline | Up to 30 days |
| `token:<digest>` | Maps current and consumed refresh tokens to their family | Until the original deadline |
| `revoked:<jti>` | Rejects a particular signed access JWT | Until that JWT expires |

## 5. Troubleshooting

- **401 after reloading a JWT login** — the page holds the JWT in memory. Click **Refresh JWT**. A revoked login requires signing in again.
- **401 on logout everywhere after revoking just one JWT** — obtain a fresh access token first. A revoked bearer cannot authorize account-wide changes.
- **403 on every write** — open the exact loopback URL above. For manual HTTP clients, include `Origin: http://127.0.0.1:8000` on writes, including login. See [API schemas](http://127.0.0.1:8000/docs).
- **Tests pass immediately in a blank exercise** — check `pwd`. Running tests from the root tests only the complete reference.
- **404 on a second delete** — the issue is already gone. Restart to reset it.
- **503 on Google login** — Google credentials are optional. Offline tests work without them.

## 6. Optional live Google setup

Allow extra time to register a Google OAuth **Web application** in [Google Cloud](https://console.cloud.google.com/auth/clients). Add this exact authorized redirect URI and configure your test account if required.

```text
http://127.0.0.1:8000/auth/callback
```

Stop the lab. In your local macOS Terminal (zsh), set the credentials in the same shell and restart. The silent prompt keeps your secret out of shell history.

```zsh
export GOOGLE_CLIENT_ID="your-client-id"
read -rs "GOOGLE_CLIENT_SECRET?Google client secret: "
export GOOGLE_CLIENT_SECRET
echo
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Open the lab and click **Google**. A new Google account owns neither seeded issue, even if its display name matches Kapil. Only the configured Google issuer is supported. To keep local accounts separate, Google IDs are prefixed with `google:`. No automatic email linking is performed.

In `google_login.py`, Authlib handles the redirect, state, PKCE and ID token validation. After successful sign-in, the app creates a local session. Logout everywhere ends that user’s local app sessions. It leaves their Google account signed in. The tests use signed test tokens with simulated provider responses.

## Local development limits

This exercise uses FakeRedis, public demo credentials, ephemeral signing keys and one application process. Keep it on loopback. Use HTTPS and Secure cookies in deployment, along with durable account versions, shared storage, managed signing keys and atomic refresh operations across workers. The Python lock only coordinates this process. Send one refresh request at a time because a duplicate can trigger reuse detection.

Further reading — [OWASP REST security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html), [OAuth refresh token protection](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14), [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).
