"""Durable subscriber checkpoints for execution events."""

from alembic import op

revision = "0004_delivery"
down_revision = "0003_recovery"


def upgrade():
    op.execute("""CREATE TABLE atlas.deliveries(
      event_id bigint PRIMARY KEY REFERENCES atlas.events,
      attempts integer NOT NULL DEFAULT 0,
      available_at timestamptz NOT NULL DEFAULT now(),
      delivered_at timestamptz)""")
    op.execute(
        "CREATE INDEX deliveries_due ON atlas.deliveries(available_at,event_id) WHERE delivered_at IS NULL"
    )
    op.execute("""CREATE FUNCTION atlas.track_event() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN INSERT INTO atlas.deliveries(event_id) VALUES (NEW.id); RETURN NEW; END $$""")
    op.execute("""CREATE TRIGGER track_event AFTER INSERT ON atlas.events
      FOR EACH ROW WHEN (NEW.event IN ('job.completed','job.failed','job.unknown','job.reconciled','job.cancelled','job.replay'))
      EXECUTE FUNCTION atlas.track_event()""")
    op.execute("""INSERT INTO atlas.deliveries(event_id)
        SELECT max(id) FROM atlas.events WHERE event IN ('job.completed','job.failed','job.unknown','job.reconciled','job.cancelled')
        GROUP BY job_id""")


def downgrade():
    op.execute("DROP TRIGGER track_event ON atlas.events")
    op.execute("DROP FUNCTION atlas.track_event()")
    op.execute("DROP TABLE atlas.deliveries")
