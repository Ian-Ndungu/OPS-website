"""Invite-only website registration."""
from alembic import op
import sqlalchemy as sa

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('clan_requests') as batch:
        batch.add_column(sa.Column('invite_hash', sa.String(64)))
        batch.create_unique_constraint('uq_clan_requests_invite_hash', ['invite_hash'])


def downgrade():
    with op.batch_alter_table('clan_requests') as batch:
        batch.drop_constraint('uq_clan_requests_invite_hash', type_='unique')
        batch.drop_column('invite_hash')
