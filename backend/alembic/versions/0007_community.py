"""Community features and private application status."""
from alembic import op
import sqlalchemy as sa

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("clan_requests") as batch:
        batch.add_column(sa.Column("status_hash", sa.String(64)))
        batch.add_column(sa.Column("public_note", sa.Text()))
        batch.create_unique_constraint("uq_clan_requests_status_hash", ["status_hash"])
    op.create_table("scrim_signup_settings",
        sa.Column("announcement_id", sa.Integer(), sa.ForeignKey("announcements.id"), primary_key=True),
        sa.Column("deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False))
    op.create_table("scrim_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("announcement_id", sa.Integer(), sa.ForeignKey("announcements.id"), nullable=False),
        sa.Column("captain_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("squad", sa.String(80), nullable=False),
        sa.Column("gamer_tags", sa.Text(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("announcement_id", "captain_id", name="uq_scrim_captain"))
    op.create_table("roster_profiles",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("squad", sa.String(80), nullable=False),
        sa.Column("mode", sa.String(10), nullable=False),
        sa.Column("captain", sa.Boolean(), nullable=False),
        sa.Column("public", sa.Boolean(), nullable=False))
    op.create_table("featured_clip",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("url", sa.String(255), nullable=False),
        sa.Column("caption", sa.String(300), nullable=False))


def downgrade():
    for table in ("featured_clip", "roster_profiles", "scrim_entries", "scrim_signup_settings"):
        op.drop_table(table)
    with op.batch_alter_table("clan_requests") as batch:
        batch.drop_constraint("uq_clan_requests_status_hash", type_="unique")
        batch.drop_column("public_note")
        batch.drop_column("status_hash")
