"""Copy the original demo galleries into an isolated photo directory."""

import json
import os
from pathlib import Path

from sqlalchemy import insert, select

from car_rental.car_photos import MAX_FILE_SIZE, photo_directory, photo_type, remove_photo_files
from car_rental.catalog_api import ApiFailure
from car_rental.storage import Car, CarPhoto


class DemoPhotoError(Exception):
    pass


def load_demo_photos():
    source = os.environ.get("DEMO_PHOTO_SOURCE_DIR")
    if not source:
        return []
    source = Path(source).resolve()
    if not os.environ.get("CAR_PHOTO_DIR") or source == photo_directory():
        raise DemoPhotoError("Set CAR_PHOTO_DIR to a separate directory for the demo photo copies.")

    manifest = Path(__file__).with_name("demo_photo_manifest.json")
    photos = []
    for metadata in json.loads(manifest.read_text(encoding="utf-8")):
        photo_id = metadata["id"]
        try:
            with (source / photo_id).open("rb") as file:
                content = file.read(MAX_FILE_SIZE + 1)
            if len(content) > MAX_FILE_SIZE or photo_type(content) != metadata["media_type"]:
                raise DemoPhotoError(f"Demo photo {photo_id} does not match the manifest.")
        except ApiFailure:
            raise DemoPhotoError(f"Demo photo {photo_id} is not a valid image.") from None
        except OSError:
            raise DemoPhotoError(f"Cannot read demo photo {photo_id} from DEMO_PHOTO_SOURCE_DIR.") from None
        photos.append((metadata, content))
    return photos


def seed_demo_photos(connection, photos, cleanup):
    if not photos:
        return 0
    car_ids = {metadata["car_id"] for metadata, _ in photos}
    # Fleet photo updates lock the same car row before editing its gallery.
    connection.scalars(
        select(Car.id).where(Car.id.in_(car_ids)).order_by(Car.id).with_for_update()
    ).all()
    existing_galleries = set(connection.scalars(
        select(CarPhoto.car_id).where(CarPhoto.car_id.in_(car_ids)).distinct()
    ))
    new_photos = [
        (metadata, content) for metadata, content in photos
        if metadata["car_id"] not in existing_galleries
    ]
    if not new_photos:
        return 0

    directory = photo_directory()
    directory.mkdir(parents=True, exist_ok=True)
    for metadata, content in new_photos:
        path = directory / metadata["id"]
        try:
            with path.open("xb") as file:
                cleanup.callback(remove_photo_files, [path])
                file.write(content)
        except FileExistsError:
            # A previous interrupted import may have left an identical copy.
            if path.is_symlink() or path.read_bytes() != content:
                raise DemoPhotoError(f"A different file already exists for demo photo {path.name}.")
    connection.execute(insert(CarPhoto), [metadata for metadata, _ in new_photos])
    return len(new_photos)
