-- The processing strategy for tools run by the worker service is now SERVER_WORKER (was SERVER_PYTHON / PYTHON_WORKER).
UPDATE tool_definitions SET strategy = 'SERVER_WORKER' WHERE strategy IN ('SERVER_PYTHON', 'PYTHON_WORKER');
