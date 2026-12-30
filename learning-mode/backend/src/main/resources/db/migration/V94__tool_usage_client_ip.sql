-- Client address of each tool opening, shown to administrators only. 45 characters fit any IPv6 form.
ALTER TABLE tool_usage_logs ADD COLUMN IF NOT EXISTS client_ip VARCHAR(45);
