"""In-process API smoke tests."""

from fastapi.testclient import TestClient

from app import app


client = TestClient(app)


def test_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_convert_file() -> None:
    content = b"def hello():\n    return True\n" * 100
    response = client.post(
        "/api/convert?mode=standard",
        files={"file": ("test.py", content, "text/plain")},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["success"] is True
    assert data["filename"] == "test.py"
    assert data["stats"]["characters"] == len(content)
    assert data["pages"]


def test_api_key_round_trip() -> None:
    generated = client.post("/api/keys/generate?tier=free&description=pytest")
    assert generated.status_code == 200
    api_key = generated.json()["api_key"]

    checked = client.get("/api/keys/check", headers={"X-API-Key": api_key})
    assert checked.status_code == 200
    assert checked.json()["tier"] == "free"
