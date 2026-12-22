"""Add an optional tournament registration poster."""
from alembic import op
import sqlalchemy as sa

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tournament_events", sa.Column("poster_path", sa.String(255), nullable=True))


def downgrade():
    op.drop_column("tournament_events", "poster_path")
