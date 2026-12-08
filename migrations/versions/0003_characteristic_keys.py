"""Rename known car characteristic keys where the new key is absent."""

from alembic import op

revision = "0003_characteristic_keys"
down_revision = "0002_car_photos"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        WITH key_map(old_key, new_key) AS (
            VALUES ('Марка', 'Brand'), ('Модель', 'Model'),
                   ('Рік випуску', 'Model year'), ('Потужність', 'Power')
        )
        UPDATE cars AS car
        SET characteristics = (
            SELECT json_object_agg(
                CASE WHEN key_map.new_key IS NOT NULL
                          AND (car.characteristics -> key_map.new_key) IS NULL
                     THEN key_map.new_key ELSE entry.key END,
                entry.value ORDER BY entry.ordinality
            )
            FROM json_each(car.characteristics) WITH ORDINALITY AS entry
            LEFT JOIN key_map ON key_map.old_key = entry.key
        )
        WHERE json_typeof(car.characteristics) = 'object'
          AND EXISTS (
              SELECT 1 FROM key_map
              WHERE (car.characteristics -> old_key) IS NOT NULL
                AND (car.characteristics -> new_key) IS NULL
          )
    """)


def downgrade():
    raise RuntimeError("Restore a backup to recover the original characteristic keys.")
