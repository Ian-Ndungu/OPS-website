"""Collect separate WhatsApp and Discord details for clan applications."""
from alembic import op
import sqlalchemy as sa

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("clan_requests", sa.Column("whatsapp_number", sa.String(16), nullable=True))
    op.add_column("clan_requests", sa.Column("discord_name", sa.String(32), nullable=True))


def downgrade():
    op.drop_column("clan_requests", "discord_name")
    op.drop_column("clan_requests", "whatsapp_number")
