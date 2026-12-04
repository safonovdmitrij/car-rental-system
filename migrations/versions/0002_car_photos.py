"""Store car photo metadata in PostgreSQL."""
import sqlalchemy as sa
from alembic import op

revision = "0002_car_photos"
down_revision = "0001_base"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "car_photos",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column(
            "car_id", sa.String(), sa.ForeignKey("cars.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("media_type", sa.String(), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_car_photos_car_id", "car_photos", ["car_id"])
    op.create_index(
        "uq_car_photos_primary", "car_photos", ["car_id"],
        unique=True, postgresql_where=sa.text("is_primary"),
    )


def downgrade():
    op.drop_table("car_photos")
