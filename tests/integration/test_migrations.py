"""Migration bootstrap: empty dedicated PostgreSQL schema and real business read.
This verifies deployment infrastructure, not a new functional requirement.
"""
from uuid import uuid4
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, insert, select, text

from car_rental.migrations import upgrade_database
from car_rental.storage import Car


def test_empty_database_upgrade_is_repeatable_and_preserves_data():
    url = 'postgresql+psycopg://car_rental_test@127.0.0.1:55432/postgres'
    admin = create_engine(url)
    schema = 'migration_' + uuid4().hex
    with admin.connect() as c:
        assert Path(
            c.scalar(
                text('SHOW data_directory')
            )
        ).resolve() == Path(
            '.backend-setup/postgres-test'
        ).resolve()
    with admin.begin() as c:
        c.execute(text('CREATE SCHEMA "' + schema + '"'))
    engine = create_engine(
        url,
        connect_args={'options': '-csearch_path=' + schema},
    )
    try:
        with engine.begin() as c:
            config = Config('alembic.ini')
            config.attributes['connection'] = c
            command.upgrade(config, '0002_car_photos')
            c.execute(insert(Car), [
                {
                    'id': 'legacy',
                    'characteristics': {'Марка': 'BMW', 'Модель': 'M3', 'Рік випуску': '2021',
                                        'Потужність': '480 к.с.', 'Колір': 'Blue'},
                    'daily_rate': '1500.00',
                },
                {
                    'id': 'mixed',
                    'characteristics': {'Марка': 'Old', 'Brand': 'Current', 'Модель': 'M3', 'brand': 'Custom'},
                    'daily_rate': '1600.00',
                },
            ])
            upgrade_database(c)
        assert set(inspect(engine).get_table_names()) == {
            'alembic_version',
            'accounts',
            'cars',
            'car_photos',
            'occupations',
            'login_sessions',
            'quotes',
            'bookings',
            'service_periods',
        }
        with engine.begin() as c:
            characteristics = dict(c.execute(select(Car.id, Car.characteristics)).all())
            assert characteristics == {
                'legacy': {'Brand': 'BMW', 'Model': 'M3', 'Model year': '2021',
                           'Power': '480 к.с.', 'Колір': 'Blue'},
                'mixed': {'Марка': 'Old', 'Brand': 'Current', 'Model': 'M3', 'brand': 'Custom'},
            }
            c.execute(text("INSERT INTO cars(id,characteristics,daily_rate,hidden,rate_version) VALUES ('preserved','{\"model\":\"Sport\"}','1500.00',false,0)"))
            upgrade_database(c)
            assert dict(c.execute(select(Car.id, Car.characteristics)).all()) == {
                **characteristics, 'preserved': {'model': 'Sport'},
            }
    finally:
        engine.dispose()
        with admin.begin() as c:
            c.execute(text('DROP SCHEMA "' + schema + '" CASCADE'))
        admin.dispose()
