# Parallel worktrees

Each coding agent should work on its own branch in its own linked worktree.
Create worktrees under `.worktrees/`, then initialize each new checkout:

```sh
git worktree add .worktrees/my-feature -b my-feature
cd .worktrees/my-feature
pnpm worktree:init
```

`pnpm worktree:init` creates an ignored `.env.local`, assigns a unique stable
port pair, installs dependencies with `pnpm install --frozen-lockfile`, and
prints the app and SQL bridge URLs. Keep that file for the lifetime of the
worktree. Reusing a Vite port for a different branch reuses that origin's
IndexedDB database and can expose newer schema state to older code.

The main checkout keeps the defaults when `.env.local` is absent:

```env
DEV_APP_PORT=5173
DEV_DB_BRIDGE_PORT=5174
```

Use `pnpm dev`, `pnpm db:sql`, and `pnpm db:exec` normally inside the worktree.
All three commands read the same local port assignment. Vite's dependency
cache stays inside that worktree's `.vite/`.

## Docker Compose

The initializer also writes a unique `COMPOSE_PROJECT_NAME`. Start Compose with
the local environment file so parallel worktrees receive distinct containers,
volumes, and ports:

```sh
docker compose --env-file .env.local up
```

Inside the container the SQL bridge listens on the container interface. Docker
publishes it only on host `127.0.0.1`, so it remains unavailable from the LAN.

## Migrations

Parallel branches can generate the same next migration number. Before merging
schema work, rebase and regenerate or manually renumber migrations, then run
migration tests. Never merge duplicate migration version prefixes.
