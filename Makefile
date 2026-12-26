COMPOSE := docker compose -f infra/docker-compose.yml

.PHONY: up down logs ps

up:
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps
