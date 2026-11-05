.PHONY: setup api web test up down

setup:            ## install backend + frontend dependencies
	cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt
	cd frontend && npm install

api:              ## run the FastAPI backend on :8000
	cd backend && . .venv/bin/activate && uvicorn app.main:app --reload --port 8000

web:              ## run the Next.js frontend on :3000
	cd frontend && npm run dev

test:             ## backend unit + end-to-end API tests
	cd backend && . .venv/bin/activate && pytest -q

up:               ## full stack with PostgreSQL in Docker
	docker compose up --build

down:
	docker compose down
