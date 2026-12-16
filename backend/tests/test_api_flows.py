import io
import os
import sys
import zipfile
from pathlib import Path

os.environ["FIREBASE_DEV_MODE"] = "true"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app import app


def test_text_conversion_estimate_and_history():
    text = 'def hello():\n    return "world"\n' * 40

    with TestClient(app) as client:
        estimate = client.post("/api/estimate?mode=dense", json={"text": text})
        assert estimate.status_code == 200
        assert estimate.json()["chars"] == len(text)

        conversion = client.post(
            "/api/convert-text?mode=dense&filename=sample.txt",
            json={"text": text},
        )
        assert conversion.status_code == 200
        assert conversion.json()["pages"]

        history = client.get("/api/history")
        assert history.status_code == 200
        assert history.json()["history"][0]["filename"] == "sample.txt"


def test_file_conversion_and_batch_zip():
    with TestClient(app) as client:
        file_conversion = client.post(
            "/api/convert",
            files={"file": ("sample.txt", b"file conversion\n" * 40, "text/plain")},
        )
        assert file_conversion.status_code == 200
        assert file_conversion.json()["pages"]

        batch = client.post(
            "/api/convert-batch",
            files=[("files", ("batch.txt", b"batch conversion\n" * 40, "text/plain"))],
        )
        assert batch.status_code == 200
        assert batch.headers["content-type"].startswith("application/zip")
        with zipfile.ZipFile(io.BytesIO(batch.content)) as archive:
            assert any(name.endswith(".png") for name in archive.namelist())


def test_cross_origin_preflight_without_credentials():
    with TestClient(app) as client:
        response = client.options(
            "/api/convert-text",
            headers={
                "Origin": "https://tokensaver.vercel.app",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "*"
    assert "access-control-allow-credentials" not in response.headers


def test_short_text_reports_when_image_is_estimated_to_use_more_tokens():
    text = "x\n" * 12

    with TestClient(app) as client:
        estimate = client.post("/api/estimate?mode=dense", json={"text": text})
        conversion = client.post(
            "/api/convert-text?mode=dense",
            json={"text": text},
        )

    assert estimate.status_code == 200
    assert estimate.json()["would_be_worse"] is True
    assert estimate.json()["estimated_savings_percent"] < 0
    assert conversion.status_code == 200
    assert conversion.json()["stats"]["savings_percent"] < 0
    assert "more tokens" in conversion.json()["stats"]["recommendation"]
