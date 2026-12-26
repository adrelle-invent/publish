import os
from collections.abc import Iterator
from contextlib import contextmanager

import firebase_admin
from firebase_admin import credentials
from google.auth.credentials import AnonymousCredentials


class EmulatorCredentials(credentials.Base):
    def get_credential(self) -> AnonymousCredentials:
        return AnonymousCredentials()


@contextmanager
def emulator_app(host: str) -> Iterator[None]:
    endpoints = {
        "FIREBASE_AUTH_EMULATOR_HOST": f"{host}:9099",
        "FIRESTORE_EMULATOR_HOST": f"{host}:8080",
        "FIREBASE_STORAGE_EMULATOR_HOST": f"{host}:9199",
        "STORAGE_EMULATOR_HOST": f"http://{host}:9199",
    }
    previous = {key: os.getenv(key) for key in endpoints}
    try:
        os.environ.update(endpoints)
        app = firebase_admin.initialize_app(
            EmulatorCredentials(),
            {"projectId": "demo-publish", "storageBucket": "demo-publish.appspot.com"},
        )
        try:
            yield
        finally:
            firebase_admin.delete_app(app)
    finally:
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


@contextmanager
def firebase_app(project_id: str, bucket: str = "") -> Iterator[None]:
    if any(
        os.getenv(key)
        for key in (
            "FIREBASE_AUTH_EMULATOR_HOST",
            "FIRESTORE_EMULATOR_HOST",
            "STORAGE_EMULATOR_HOST",
            "FIREBASE_STORAGE_EMULATOR_HOST",
        )
    ):
        raise RuntimeError(
            "Remove emulator endpoints before connecting to a live project"
        )
    app = firebase_admin.initialize_app(
        options={
            "projectId": project_id,
            "httpTimeout": 10,
            "storageBucket": bucket or f"{project_id}.firebasestorage.app",
        }
    )
    try:
        yield
    finally:
        firebase_admin.delete_app(app)
