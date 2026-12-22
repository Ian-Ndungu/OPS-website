"""Tie new tournament registrations to the signed-in member."""
from alembic import op
import sqlalchemy as sa

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tournament_entrants") as batch:
        batch.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        batch.create_foreign_key("fk_tournament_entrants_user", "users", ["user_id"], ["id"])


def downgrade():
    with op.batch_alter_table("tournament_entrants") as batch:
        batch.drop_constraint("fk_tournament_entrants_user", type_="foreignkey")
        batch.drop_column("user_id")
