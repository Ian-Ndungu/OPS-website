"""Structured scrim details for published announcements."""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('announcements', sa.Column('scrim_at', sa.DateTime(timezone=True)))
    op.add_column('announcements', sa.Column('scrim_mode', sa.String(80)))
    op.add_column('announcements', sa.Column('scrim_signup_open', sa.Boolean()))


def downgrade():
    for column in ('scrim_signup_open', 'scrim_mode', 'scrim_at'):
        op.drop_column('announcements', column)
