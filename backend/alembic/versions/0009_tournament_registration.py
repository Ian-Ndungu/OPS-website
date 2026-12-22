"""Tournament registration, organizer review and gated links."""
from alembic import op
import sqlalchemy as sa

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("tournament_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("discord_url", sa.String(255)),
        sa.Column("whatsapp_url", sa.String(255)),
        sa.Column("released_at", sa.DateTime(timezone=True)))
    op.create_table("tournament_entrants",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.Integer(), sa.ForeignKey("tournament_events.id"), nullable=False),
        sa.Column("ign", sa.String(64), nullable=False),
        sa.Column("uid", sa.String(24), nullable=False),
        sa.Column("discord", sa.String(64), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_by", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)))
    op.create_index("ix_tournament_entrants_event_id", "tournament_entrants", ["event_id"])


def downgrade():
    op.drop_table("tournament_entrants")
    op.drop_table("tournament_events")
