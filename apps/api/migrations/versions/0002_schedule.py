"""Persist due times and recover dispatches until a worker claims the job."""

from alembic import op

revision = "0002_schedule"
down_revision = "0001_atlas"


def upgrade() -> None:
    op.execute("""
        ALTER TABLE atlas.jobs DROP CONSTRAINT jobs_status_check,
            ADD COLUMN scheduled_at timestamptz,
            ADD COLUMN original_schedule timestamptz,
            ADD COLUMN generation integer NOT NULL DEFAULT 0,
            ADD CONSTRAINT jobs_status_check CHECK
                (status IN ('pending','queued','running','completed','failed','unknown','cancelled'))
    """)
    op.execute("""
        CREATE TABLE atlas.outbox (
            job_id uuid PRIMARY KEY REFERENCES atlas.jobs,
            available_at timestamptz NOT NULL
        )
    """)
    op.execute("CREATE INDEX outbox_due ON atlas.outbox(available_at,job_id)")
    op.execute("""
        INSERT INTO atlas.outbox SELECT id,now() FROM atlas.jobs
        WHERE status IN ('pending','queued')
    """)


def downgrade() -> None:
    # Prevent older workers from immediately executing future or cancelled jobs.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM atlas.jobs WHERE scheduled_at IS NOT NULL OR status='cancelled')
            THEN RAISE EXCEPTION 'Scheduling data exists'; END IF;
        END $$
    """)
    op.execute("DROP TABLE atlas.outbox")
    op.execute("""
        ALTER TABLE atlas.jobs DROP CONSTRAINT jobs_status_check,
            DROP COLUMN scheduled_at, DROP COLUMN original_schedule, DROP COLUMN generation,
            ADD CONSTRAINT jobs_status_check CHECK
                (status IN ('pending','queued','running','completed','failed','unknown'))
    """)
