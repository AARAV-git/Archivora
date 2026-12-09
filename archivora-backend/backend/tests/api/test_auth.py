def test_register_login_me_refresh_logout(client):
    r = client.post("/api/v1/auth/register", json={"email": "A@Example.com", "password": "Str0ng-pass-123"})
    assert r.status_code == 201
    tokens = r.json()
    assert tokens["user"]["email"] == "a@example.com"          # normalised
    h = {"Authorization": f"Bearer {tokens['access_token']}"}
    assert client.get("/api/v1/auth/me", headers=h).json()["email"] == "a@example.com"

    assert client.post("/api/v1/auth/register", json={"email": "a@example.com", "password": "Str0ng-pass-123"}).status_code == 409
    assert client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": "wrong-password-1"}).status_code == 401
    login = client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": "Str0ng-pass-123"})
    assert login.status_code == 200

    r2 = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r2.status_code == 200 and r2.json()["refresh_token"] != tokens["refresh_token"]
    # reuse of the rotated-out token => whole family revoked
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).json()["error"]["code"] == "token_reused"
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": r2.json()["refresh_token"]}).status_code == 401

    out = client.post("/api/v1/auth/logout", json={"refresh_token": login.json()["refresh_token"]})
    assert out.status_code == 204
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": login.json()["refresh_token"]}).status_code == 401


def test_requires_auth_and_weak_password(client):
    assert client.get("/api/v1/content").status_code == 401
    assert client.get("/api/v1/content", headers={"Authorization": "Bearer nope"}).json()["error"]["code"] == "invalid_token"
    r = client.post("/api/v1/auth/register", json={"email": "b@example.com", "password": "1234567890"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"
