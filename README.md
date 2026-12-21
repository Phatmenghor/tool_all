# Monorepo

```
shadowtools/   frontend, backend, worker, free-api, testing (sample inputs)
movie/         backend, frontend, tests, docs
resource-storage/   shared image-storage service (used by movie, available to all)
scripts/       dev/ db/ deploy/ git/ pdf/
docker-compose.yml   one shared postgres + redis; profiles: (default) tools, free-api, movie
data/          local Docker volumes and DB backups (git-ignored, do not delete)
```

Shared services, one compose file each (`services/postgres.yml`, `redis.yml`, `resource-storage.yml`) with one script each: `scripts/services/postgres.sh|redis.sh|resource-storage.sh [start|stop|restart|logs|status]`, or all in order with `scripts/services/all.sh start`.

Start one by one: `scripts/deploy/up.sh services|tools|free-api|movie|all|down`. Back up the database with `scripts/db/backup.sh`.

Test: `mvn -q -o test` in shadowtools/backend; in shadowtools/frontend run `npx tsc --noEmit -p .` and `npx vitest run`.
