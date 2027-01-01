"""Centralized seasonal theme settings."""
from alembic import op
import sqlalchemy as sa
revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("seasonal_settings", sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("config", sa.JSON(), nullable=False))


def downgrade():
    op.drop_table("seasonal_settings")
