"""Validate, store and serve photos for the fleet interface."""
from dataclasses import dataclass
from io import BytesIO
import json
import logging
import os
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

from fastapi import Request, Response
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from car_rental.catalog_api import ApiFailure, invalid
from car_rental.storage import Car, CarPhoto


MAX_PHOTOS = 5
MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_REQUEST_SIZE = MAX_PHOTOS * MAX_FILE_SIZE + 2 * 1024 * 1024
MEDIA_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
LOG = logging.getLogger(__name__)


@dataclass(frozen=True)
class PhotoChanges:
    previous: list[str]
    selection: list[str | int]
    uploads: list[tuple[str, bytes]]


def photo_directory():
    return Path(os.environ.get("CAR_PHOTO_DIR", ".car-photos")).resolve()


def photo_type(content):
    formats = list(MEDIA_TYPES)
    try:
        with Image.open(BytesIO(content), formats=formats) as image:
            media_type = MEDIA_TYPES[image.format]
            image.verify()
        # verify() alone does not decode pixel data for every format.
        with Image.open(BytesIO(content), formats=formats) as image:
            image.load()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise ApiFailure(422, "INVALID_CAR_PHOTO") from None
    return media_type


async def photo_form(request):
    """Read the car data and the desired photos, with the primary first."""
    async def limited_stream():
        size = 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_REQUEST_SIZE:
                raise ApiFailure(413, "CAR_PHOTO_TOO_LARGE")
            yield chunk

    try:
        form = await MultiPartParser(
            request.headers, limited_stream(), max_files=MAX_PHOTOS, max_fields=1,
        ).parse()
    except MultiPartException:
        invalid("photos")

    try:
        raw = form.get("data")
        files = form.getlist("files")
        if (
            set(form) - {"data", "files"} or not isinstance(raw, str)
            or any(not isinstance(file, UploadFile) for file in files)
        ):
            invalid("photos")
        try:
            data = json.loads(raw)
        except ValueError:
            invalid("photos")
        if not isinstance(data, dict) or set(data) != {"car", "previous", "photos"}:
            invalid("photos")
        previous, selection = data["previous"], data["photos"]
        if (
            not isinstance(previous, list) or len(previous) > MAX_PHOTOS
            or any(not isinstance(item, str) for item in previous)
            or not isinstance(selection, list) or len(selection) > MAX_PHOTOS
            or any(type(item) not in (str, int) for item in selection)
            or len(set(selection)) != len(selection)
            or set(item for item in selection if isinstance(item, str)) - set(previous)
            or set(item for item in selection if isinstance(item, int)) != set(range(len(files)))
        ):
            invalid("photos")

        uploads = []
        for file in files:
            content = await file.read(MAX_FILE_SIZE + 1)
            if len(content) > MAX_FILE_SIZE:
                raise ApiFailure(413, "CAR_PHOTO_TOO_LARGE")
            uploads.append((await run_in_threadpool(photo_type, content), content))
        return data["car"], PhotoChanges(previous, selection, uploads)
    finally:
        await form.close()


def photos_for_car(session, car_id):
    return list(session.scalars(
        select(CarPhoto).where(CarPhoto.car_id == car_id)
        .order_by(CarPhoto.is_primary.desc(), CarPhoto.id)
    ))


def remove_photo_files(paths):
    for path in paths:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            LOG.exception("Could not remove car photo %s", path.name)


def save_car_photos(session, car, changes, directory):
    """Commit car fields and photo metadata together under the car row lock."""
    existing = photos_for_car(session, car.id)
    if changes.previous != [photo.id for photo in existing]:
        raise ApiFailure(409, "CAR_PHOTOS_CHANGED")
    retained = {photo.id: photo for photo in existing}
    removed = []
    written = []
    try:
        # Clear the old primary before assigning a new one to honor the index.
        for photo in existing:
            if photo.id in changes.selection:
                photo.is_primary = False
            else:
                session.delete(photo)
                removed.append(directory / photo.id)
        session.flush()

        if changes.uploads:
            directory.mkdir(parents=True, exist_ok=True)
        for index, item in enumerate(changes.selection):
            if isinstance(item, int):
                media_type, content = changes.uploads[item]
                photo = CarPhoto(id=uuid4().hex, car_id=car.id, media_type=media_type)
                path = directory / photo.id
                with path.open("xb") as file:
                    written.append(path)
                    file.write(content)
                session.add(photo)
            else:
                photo = retained[item]
            photo.is_primary = index == 0
        session.commit()
    except Exception:
        remove_photo_files(written)
        raise
    remove_photo_files(removed)


def photo_view(photo):
    car_id = quote(photo.car_id, safe="")
    return {
        "id": photo.id,
        "url": f"/api/v1/cars/{car_id}/photos/{photo.id}",
        "isPrimary": photo.is_primary,
    }


def add_photo_routes(app, engine, directory, authenticate):
    def session():
        if engine is None:
            raise ApiFailure(503, "SERVICE_UNAVAILABLE")
        return Session(engine)

    def visible_car(db, car_id, request):
        car = db.get(Car, car_id)
        if car is not None and car.hidden:
            try:
                authenticate(db, request, app.state.now(), ("administrator",))
            except ApiFailure:
                car = None
        if car is None:
            raise ApiFailure(404, "NOT_FOUND")

    @app.get("/api/v1/car-photos")
    def catalog_photos():
        with session() as db:
            photos = db.scalars(
                select(CarPhoto).join(Car).where(CarPhoto.is_primary, ~Car.hidden)
            )
            return {"items": {photo.car_id: photo_view(photo) for photo in photos}}

    @app.get("/api/v1/cars/{car_id}/photos")
    def car_photos(car_id: str, request: Request):
        with session() as db:
            visible_car(db, car_id, request)
            return {"items": [photo_view(photo) for photo in photos_for_car(db, car_id)]}

    @app.get("/api/v1/cars/{car_id}/photos/{photo_id}")
    def car_photo(car_id: str, photo_id: str, request: Request):
        with session() as db:
            visible_car(db, car_id, request)
            photo = db.get(CarPhoto, photo_id)
            if photo is None or photo.car_id != car_id:
                raise ApiFailure(404, "NOT_FOUND")
            try:
                content = (directory / photo.id).read_bytes()
            except FileNotFoundError:
                raise ApiFailure(404, "NOT_FOUND") from None
            return Response(
                content, media_type=photo.media_type,
                headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"},
            )
