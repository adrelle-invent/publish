"""Persist Atlas execution state and history."""

from alembic import op

revision = "0001_atlas"
down_revision = None


def upgrade() -> None:
    op.execute("CREATE SCHEMA atlas")
    op.execute("""
        CREATE TABLE atlas.jobs (
            id uuid PRIMARY KEY,
            task text NOT NULL,
            payload jsonb NOT NULL,
            idempotency_key text UNIQUE NOT NULL,
            status text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','queued','running','completed','failed','unknown')),
            attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
            result jsonb,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            started_at timestamptz,
            completed_at timestamptz
        )
    """)
    op.execute("CREATE INDEX jobs_status ON atlas.jobs(status, created_at)")
    op.execute("""
        CREATE TABLE atlas.attempts (
            job_id uuid REFERENCES atlas.jobs,
            number integer CHECK (number > 0),
            worker text NOT NULL,
            status text NOT NULL DEFAULT 'running'
                CHECK (status IN ('running','completed','failed','unknown')),
            started_at timestamptz NOT NULL DEFAULT now(),
            completed_at timestamptz,
            result jsonb,
            PRIMARY KEY(job_id, number)
        )
    """)
    op.execute("""
        CREATE TABLE atlas.events (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            job_id uuid NOT NULL REFERENCES atlas.jobs,
            event text NOT NULL,
            attempt integer,
            created_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute("CREATE INDEX events_job ON atlas.events(job_id, id)")


def downgrade() -> None:
    op.execute("DROP TABLE atlas.events, atlas.attempts, atlas.jobs")
    op.execute("DROP SCHEMA atlas")
