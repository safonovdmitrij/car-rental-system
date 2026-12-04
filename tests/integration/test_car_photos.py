"""Verify photo validation, permissions and storage through the fleet routes."""
import asyncio
from io import BytesIO, StringIO
import json

from httpx import ASGITransport, AsyncClient
from PIL import Image
import pytest

from car_rental.api import create_app


CAR = {"characteristics": {"Марка": "Škoda"}, "dailyRate": "950.00"}


@pytest.fixture
def photo_api(db, api, tmp_path, monkeypatch):
    monkeypatch.setenv("CAR_PHOTO_DIR", str(tmp_path))
    app = create_app(db, lambda: api.now, StringIO())

    def request(method, path, *, token=None, fields=None, uploads=()):
        args = {}
        if token:
            args["headers"] = {"Authorization": f"Bearer {token}"}
        if fields is not None:
            args["files"] = [("data", (None, json.dumps(fields)))]
            args["files"].extend(("files", (name, data)) for name, data in uploads)

        async def send():
            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://testserver",
            ) as client:
                return await client.request(method, f"/api/v1{path}", **args)

        return asyncio.run(send())

    return request


@pytest.fixture
def png():
    file = BytesIO()
    Image.new("RGB", (4, 4), "red").save(file, format="PNG")
    return file.getvalue()


def test_invalid_batch_leaves_no_car_or_files(photo_api, admin, png, tmp_path):
    fields = {"car": CAR, "previous": [], "photos": [0, 1]}
    for data, status in [(b"not an image", 422), (b"x" * (5 * 1024 * 1024 + 1), 413)]:
        result = photo_api(
            "POST", "/cars", token=admin, fields=fields,
            uploads=[("valid.png", png), ("invalid.png", data)],
        )
        assert result.status_code == status
    result = photo_api(
        "POST", "/cars", token=admin, fields={**fields, "photos": list(range(6))},
        uploads=[("valid.png", png)] * 6,
    )
    assert result.status_code == 422
    assert photo_api("GET", "/cars").json() == {"items": []}
    assert list(tmp_path.iterdir()) == []


def test_admin_only_photo_updates_and_hidden_reads(photo_api, api, admin, client_token, png, tmp_path):
    fields = {"car": CAR, "previous": [], "photos": [0]}
    for token, status in [(None, 401), (client_token, 403)]:
        assert photo_api(
            "POST", "/cars", token=token, fields=fields, uploads=[("car.png", png)],
        ).status_code == status
    created = photo_api(
        "POST", "/cars", token=admin, fields=fields, uploads=[("car.png", png)],
    )
    assert created.status_code == 201
    car_id = created.json()["id"]
    path = f"/cars/{car_id}"
    photo, = photo_api("GET", f"{path}/photos").json()["items"]
    assert photo["isPrimary"]
    assert (tmp_path / photo["id"]).read_bytes() == png
    assert photo_api("GET", "/car-photos").json()["items"][car_id] == photo

    deletion = {"car": {}, "previous": [photo["id"]], "photos": []}
    assert photo_api("PATCH", path, token=client_token, fields=deletion).status_code == 403
    assert photo_api("PATCH", path, token=admin, fields={**deletion, "previous": []}).status_code == 409

    assert api("PATCH", path, {"hidden": True}, admin).status_code == 200
    image_path = photo["url"].removeprefix("/api/v1")
    assert photo_api("GET", f"{path}/photos").status_code == 404
    assert photo_api("GET", image_path, token=client_token).status_code == 404
    result = photo_api("GET", image_path, token=admin)
    assert result.headers["content-type"] == "image/png"
    assert result.content == png

    assert photo_api("PATCH", path, token=admin, fields=deletion).status_code == 200
    assert photo_api("GET", image_path, token=admin).status_code == 404
    assert list(tmp_path.iterdir()) == []
