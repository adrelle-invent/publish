from fastapi import FastAPI

from publish.config import settings

app = FastAPI()


def create_app() -> FastAPI:
    app = FastAPI(title=settings.APP_NAME, debug=settings.APP_DEBUG)

    @app.get("/")
    def read_root():
        return {"Hello": "World"}

    @app.get("/items/{item_id}")
    def read_item(item_id: int, q: str | None = None):
        return {"item_id": item_id, "q": q}

    return app


app: FastAPI = create_app()
