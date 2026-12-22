"""Allow individual and squad scrim entries."""
from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("scrim_entries", sa.Column("entry_type", sa.String(12), nullable=False, server_default="squad"))


def downgrade():
    op.drop_column("scrim_entries", "entry_type")
