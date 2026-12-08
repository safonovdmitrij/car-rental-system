"""Load the portfolio catalog and administrator into a migrated database."""

from contextlib import ExitStack
import json
import os
from pathlib import Path
from uuid import uuid4

from sqlalchemy import create_engine, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import ArgumentError, SQLAlchemyError

from car_rental.api import PASSWORDS
from car_rental.demo_photo_seed import DemoPhotoError, load_demo_photos, seed_demo_photos
from car_rental.storage import Account, Car


def required_env(name):
    value = os.environ.get(name)
    if not value or not value.strip():
        raise SystemExit(f"Demo seed requires the {name} environment variable.")
    return value


def main():
    database_url = required_env("DATABASE_URL")
    email = required_env("DEMO_ADMIN_EMAIL").strip()
    password = required_env("DEMO_ADMIN_PASSWORD")
    if email.count("@") != 1 or not all(email.split("@")) or any(
        character.isspace() for character in email
    ):
        raise SystemExit("DEMO_ADMIN_EMAIL must be a valid email address.")
    if len(password) < 8:
        raise SystemExit("DEMO_ADMIN_PASSWORD must be at least 8 characters.")

    catalog = Path(__file__).with_name("demo_cars.json")
    cars = json.loads(catalog.read_text(encoding="utf-8"))
    email_key = email.casefold()
    try:
        engine = create_engine(database_url, hide_parameters=True)
    except (ArgumentError, ImportError):
        raise SystemExit("Demo seed requires a valid PostgreSQL DATABASE_URL.") from None

    try:
        photos = load_demo_photos()
        with ExitStack() as cleanup:
            with engine.begin() as connection:
                added = seed_catalog(connection, cars, email, email_key, password)
                photos_added = seed_demo_photos(connection, photos, cleanup)
            cleanup.pop_all()
    except DemoPhotoError as error:
        raise SystemExit(str(error)) from None
    except OSError:
        raise SystemExit("Demo seed could not write to CAR_PHOTO_DIR.") from None
    except SQLAlchemyError:
        raise SystemExit(
            "Demo seed could not write to PostgreSQL. Check DATABASE_URL and run alembic upgrade head."
        ) from None
    finally:
        engine.dispose()

    print(f"Demo administrator ready. Added {added} of {len(cars)} demo cars.")
    if photos:
        print(f"Added {photos_added} of {len(photos)} demo photos.")


def seed_catalog(connection, cars, email, email_key, password):
    account_role = select(Account.role).where(Account.email_key == email_key)
    role = connection.scalar(account_role)
    if role is None:
        connection.execute(
            insert(Account).values(
                id=uuid4().hex,
                email=email,
                email_key=email_key,
                first_name="Demo",
                last_name="Administrator",
                phone="Demo",
                password_hash=PASSWORDS.hash(password),
                role="administrator",
            ).on_conflict_do_nothing(index_elements=[Account.email_key])
        )
        role = connection.scalar(account_role)
    if role != "administrator":
        raise SystemExit(
            "Demo seed conflict: DEMO_ADMIN_EMAIL belongs to a non-administrator account."
        )

    insert_cars = (
        insert(Car)
        .values([{**car, "hidden": False} for car in cars])
        .on_conflict_do_nothing(index_elements=[Car.id])
        .returning(Car.id)
    )
    return len(connection.scalars(insert_cars).all())


if __name__ == "__main__":
    main()
