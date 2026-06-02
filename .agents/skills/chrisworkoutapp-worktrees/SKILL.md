---
name: chrisworkoutapp-worktrees
description: Create and operate isolated linked worktrees for the chrisworkoutapp repo. Use when starting agent feature work in a separate checkout, adding or removing a linked worktree, initializing a worktree, running parallel dev servers or Docker Compose instances, selecting stable DEV_APP_PORT / DEV_DB_BRIDGE_PORT values, diagnosing worktree port or IndexedDB collisions, or reconciling migration prefixes across parallel branches.
---

# chrisworkoutapp worktrees

Use one branch and one linked worktree per coding agent. Keep ports stable for the
lifetime of a worktree because browser PGLite uses `idb://chrisworkoutapp` and
IndexedDB isolation comes from the Vite origin.

## Create and initialize

Create linked checkouts under the committed ignored `.worktrees/` directory:

```sh
git worktree add .worktrees/<name> -b <branch>
cd .worktrees/<name>
pnpm worktree:init
```

Run `pnpm worktree:init` once per new worktree. It:

- creates ignored `.env.local`
- assigns an unused stable Vite and SQL bridge port pair
- assigns a unique Compose project name
- runs `pnpm install --frozen-lockfile`
- prints host-local URLs and startup commands

Do not hand-edit generated ports unless resolving a collision deliberately. Do
not reuse a port pair across active branches.

## Run locally

Use commands from inside the target worktree:

```sh
pnpm dev
pnpm db:sql "SELECT 1"
pnpm db:exec ./path/to/script.sql
```

The commands read the same `.env.local`. The default main-checkout ports remain
`5173` for Vite and `5174` for the SQL bridge when `.env.local` is absent.

## Run with Compose

Use the generated Compose project name and port pair:

```sh
docker compose --env-file .env.local up
```

Compose publishes the SQL bridge on host loopback only. Keep
`DEV_DB_BRIDGE_HOST=0.0.0.0` container-only; Docker provides host containment.

## Verify

For a new workflow or a worktree-related fix, verify in a disposable linked
worktree rather than only in the main checkout:

1. Run `pnpm worktree:init`.
2. Confirm `.env.local`, local `node_modules`, and `.claude/skills`.
3. Run `docker compose --env-file .env.local config --quiet`.
4. Start `pnpm dev`.
5. Confirm Vite serves the assigned app port.
6. Confirm the SQL bridge responds on the assigned bridge port.
7. Stop the dev server and remove the disposable worktree.

## Migration branches

Before merging parallel schema work, rebase and inspect
`src/persistence/migrations/`. Regenerate or manually renumber duplicate version
prefixes, then run migration tests. Never merge duplicate migration prefixes.

Read `docs/worktrees.md` when user-facing setup detail is needed.
