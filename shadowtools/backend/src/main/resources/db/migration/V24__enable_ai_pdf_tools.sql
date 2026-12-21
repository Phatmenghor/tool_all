-- Promote all 25 verified AI PDF tools to READY after real Ollama qwen2.5:3b inference testing.
UPDATE tool_definitions
SET status = 'READY', published = true
WHERE strategy = 'AI_PROVIDER';
