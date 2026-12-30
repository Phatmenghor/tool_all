# Coordinator

Owns the queue (`work/tasks/QUEUE.tsv`, `bash scripts/task.sh list|claim|done|fail|block|release`), assigns one owner
per task and file, serializes heavy jobs, refills idle workers, releases abandoned tasks only after checking nothing of
theirs still runs, keeps `MEMORY.md` current and writes the final report.
