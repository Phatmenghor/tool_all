"""Unit tests for number conversion in resource limits."""

import pytest

from app.config import Settings
from app.errors import ToolError
from app.validation import limits_from_request


@pytest.mark.parametrize("value", [float("inf"), float("-inf"), float("nan"), 10**400, "9" * 400])
def test_invalid_limit_numbers_raise_validation_error(value: float | int | str) -> None:
    with pytest.raises(ToolError) as error:
        limits_from_request({"maxPages": value}, Settings(api_key="k" * 40))
    assert (error.value.code, error.value.status) == ("VALIDATION_ERROR", 422)
