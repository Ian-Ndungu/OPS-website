"""Store short-lived password reset tokens as digests."""
from alembic import op
import sqlalchemy as sa

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("users") as table:
        table.add_column(sa.Column("password_reset_hash", sa.String(64), nullable=True))
        table.add_column(sa.Column("password_reset_expires", sa.Integer(), nullable=True))
        table.create_unique_constraint("uq_users_password_reset_hash", ["password_reset_hash"])


def downgrade():
    with op.batch_alter_table("users") as table:
        table.drop_constraint("uq_users_password_reset_hash", type_="unique")
        table.drop_column("password_reset_expires")
        table.drop_column("password_reset_hash")
