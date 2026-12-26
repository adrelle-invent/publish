from alembic import context
from sqlalchemy import create_engine, pool

from publish.config import Settings
from publish.core.database import database_url

engine = create_engine(
    database_url(Settings.model_validate({})), poolclass=pool.NullPool
)
with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
