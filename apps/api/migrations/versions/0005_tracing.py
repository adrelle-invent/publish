"""Preserve the trace parent across broker outages and delayed dispatch."""

from alembic import op

revision = "0005_tracing"
down_revision = "0004_delivery"


def upgrade():
    op.execute("ALTER TABLE atlas.jobs ADD traceparent varchar(55)")


def downgrade():
    op.execute("ALTER TABLE atlas.jobs DROP traceparent")
