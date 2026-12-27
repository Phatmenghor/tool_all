-- ToolStatus.CONFIGURATION_INCOMPLETE is 24 characters; the V1 column only held 20.
ALTER TABLE tool_definitions ALTER COLUMN status TYPE VARCHAR(30);
