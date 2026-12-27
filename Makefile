COMPOSE := docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml
API := cd apps/api && uv run --locked
.PHONY: setup up up-full down logs ps build lint format typecheck test integration check

setup:
	@umask 077; test -f .env || cp .env.example .env
	@set -e; umask 077; touch apps/api/.env; chmod 600 apps/api/.env; for key in APP_KEY POSTGRES_PASSWORD SOCIAL_CREDENTIAL_ENCRYPTION_KEY; do \
		if ! grep -Eq "^$$key=.+" apps/api/.env; then \
			value=$$(openssl rand -hex 32); printf '\n%s=%s\n' "$$key" "$$value" >> apps/api/.env; \
		fi; done
	@grep -q "^FACEBOOK_MODE=" apps/api/.env || printf "\nFACEBOOK_MODE=mock\n" >> apps/api/.env
	cd apps/api && uv sync --locked
	cd apps/web && npm ci

up:
	$(COMPOSE) up -d --build --wait

.PHONY: observe monitor
observe:
	OTEL_EXPORTER_OTLP_ENDPOINT=http://lgtm:4317 FIREBASE_EMULATOR_HOST=firebase $(COMPOSE) --profile firebase --profile observability up -d --build

monitor:
	bash infra/ops/monitor.sh

up-full:
	FIREBASE_EMULATOR_HOST=firebase $(COMPOSE) --profile firebase up -d --build --wait

.PHONY: up-live
up-live:
	GOOGLE_APPLICATION_CREDENTIALS="$${GOOGLE_APPLICATION_CREDENTIALS:-$$HOME/.config/publish/firebase-admin.json}" \
	docker compose --env-file .env --env-file apps/api/.env --env-file apps/web/.env \
		-f infra/docker-compose.yml -f infra/firebase-live.yml up -d --build --wait

down:
	$(COMPOSE) --profile firebase --profile observability down

logs:
	$(COMPOSE) --profile firebase logs -f

ps:
	$(COMPOSE) --profile firebase ps

build:
	$(COMPOSE) build

.PHONY: deploy deploy-dry-run
deploy:
	bash scripts/deploy-firebase.sh

deploy-dry-run:
	bash scripts/deploy-firebase.sh --dry-run

lint:
	$(API) ruff check src migrations ../../tests
	$(API) ruff format --check src migrations ../../tests
	cd apps/web && npm run lint

format:
	$(API) ruff format src migrations ../../tests

typecheck:
	$(API) pyright
	cd apps/web && npm run typecheck

test:
	$(API) pytest -c pyproject.toml ../../tests -m 'not infrastructure' --cov=publish
	cd apps/web && npm test

integration:
	$(API) pytest -c pyproject.toml ../../tests -m 'infrastructure and not firebase'

check: lint typecheck test
	cd apps/web && npm run build

.PHONY: auth-test
auth-test:
	$(API) pytest -c pyproject.toml ../../tests -m firebase
