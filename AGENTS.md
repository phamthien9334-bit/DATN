# Repository Guidelines

## Project Structure & Module Organization

Cassava Hub is split into a React/Vite client and a FastAPI service. Put UI work in `frontend/src/`: routes live in `pages/`, reusable UI in `components/`, translations in `locales/{en,vi}/translation.json`, and static assets in `public/` or `src/assets/`. Keep backend endpoints in `backend/api/routers/`, persistence code in `backend/db/`, and domain/integration helpers in `backend/services/`. Dataset utilities and CSV inputs belong in `data/` or `backend/scripts/` as appropriate. Deployment configuration is at the repository root (`docker-compose.yml`, `nginx.conf`).

## Build, Test, and Development Commands

- `cd frontend; npm ci` installs the locked frontend dependencies.
- `cd frontend; npm run dev` starts Vite for local UI development.
- `cd frontend; npm run lint` checks JavaScript/JSX with ESLint.
- `cd frontend; npm run build` creates the production bundle in `frontend/dist/`.
- `cd backend; python -m pip install -r requirements.txt` installs API dependencies.
- `cd backend; python -m uvicorn main:app --reload --port 8000` runs the API locally.
- `docker compose up --build` starts PostgreSQL, Redis, the Gunicorn API, and Nginx; build the frontend first when serving it through Nginx.

## Coding Style & Naming Conventions

Match the nearby code. Use four spaces and `snake_case` for Python modules, functions, and variables; use `PascalCase.jsx` for React components and `camelCase` for JavaScript functions and values. Route directories use lower-case names and typically expose `index.jsx`. Frontend files use two-space indentation and trailing commas, as enforced by the existing ESLint configuration. Keep user-facing text translatable: add matching English and Vietnamese keys rather than hard-coding new strings.

## Testing Guidelines

No automated test runner or coverage threshold is currently configured. Before opening a change, run `npm run lint` and `npm run build` from `frontend/`, then smoke-test affected API routes (for example, `GET /api/status`). New backend tests should go in `backend/tests/` as `test_*.py`; add a documented runner when introducing a test suite.

## Commit & Pull Request Guidelines

Use short, imperative, title-case commit subjects consistent with history, such as `Add gene search cache` or `Fix API deployment path`. Keep each commit focused. Pull requests should explain the user-visible and API/data impact, link the relevant issue when one exists, list validation commands, and include screenshots for UI changes. Do not commit `.env` files, database files, credentials, or generated build output; use environment variables for deployment secrets and restrict `ALLOWED_ORIGINS` outside local development.

## Automatic Git Synchronization

Always automatically stage, commit, and push changes to GitHub (`origin main`) after modifying files, implementing new features, fixing bugs, or upgrading the application during a task. Do not wait for the user to prompt for a commit/push. Verify that the working directory is clean and pushed before concluding the task.

