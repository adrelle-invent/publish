import os

# Allow unit tests to import the ASGI entry point without a developer .env.
os.environ.setdefault("APP_KEY", "t" * 32)
