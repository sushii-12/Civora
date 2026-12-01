"""Add optional, paired collection point coordinates."""

from alembic import op
import sqlalchemy as sa

revision = "e81936b5576d"
down_revision = "6b7509172a7c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("collection_points", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("collection_points", sa.Column("longitude", sa.Float(), nullable=True))
    op.create_check_constraint(
        "check_collection_point_coordinates",
        "collection_points",
        "(latitude IS NULL AND longitude IS NULL) OR "
        "(latitude IS NOT NULL AND longitude IS NOT NULL AND "
        "latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)",
    )


def downgrade() -> None:
    op.drop_constraint(
        "check_collection_point_coordinates", "collection_points", type_="check"
    )
    op.drop_column("collection_points", "longitude")
    op.drop_column("collection_points", "latitude")
