"""Fence worker attempts and persist retry and provider decisions."""

from alembic import op

revision = "0003_recovery"
down_revision = "0002_schedule"


def upgrade():
    op.execute("""ALTER TABLE atlas.jobs ADD lease_until timestamptz, ADD deadline timestamptz,
    ADD effect_started boolean NOT NULL DEFAULT false, ADD retry_at timestamptz""")
    op.execute(
        "UPDATE atlas.jobs SET effect_started=true, lease_until=now() WHERE status='running'"
    )
    op.execute(
        "CREATE INDEX expired_jobs ON atlas.jobs(lease_until) WHERE status='running'"
    )
    op.execute("ALTER TABLE atlas.events ADD actor text")
    op.execute(
        """CREATE TABLE atlas.limits(scope text PRIMARY KEY, bucket timestamptz NOT NULL, used int NOT NULL)"""
    )
    op.execute("""CREATE TABLE facebook_notifications(page text, post text, observed bigint NOT NULL,
    action text NOT NULL, PRIMARY KEY(page,post))""")


def downgrade():
    op.execute("""DO $$ BEGIN IF EXISTS (SELECT FROM atlas.jobs WHERE retry_at IS NOT NULL OR status='running')
    THEN RAISE EXCEPTION 'Drain retries and running jobs before downgrade'; END IF; END $$""")
    op.execute("DROP TABLE facebook_notifications,atlas.limits")
    op.execute("ALTER TABLE atlas.events DROP actor")
    op.execute(
        "ALTER TABLE atlas.jobs DROP lease_until,DROP deadline,DROP effect_started,DROP retry_at"
    )
