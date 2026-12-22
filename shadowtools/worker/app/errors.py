"""The single error type that is allowed to reach clients."""


class ToolError(Exception):
    """A user-facing failure. `code` is stable for clients, `message` is safe to show (never a path or stack trace)."""

    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code, self.message, self.status = code, message, status
