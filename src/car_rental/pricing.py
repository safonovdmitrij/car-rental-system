"""Calendar billing component of T08 / REQ-F-036–037."""

from datetime import datetime, timezone
from decimal import Decimal, localcontext
import re

from car_rental.calendar import calendar_boundary


CURRENCY = "EUR"


def billable_days(start: datetime, end: datetime) -> int:
    """Count the calendar days charged for an ordered rental interval.

    Pass aware bounds. Round a partial final day up and raise
    ValueError if the end is at or before the start.
    """
    instant = end.astimezone(timezone.utc)
    if instant <= start.astimezone(timezone.utc):
        raise ValueError("End must be after start")
    days = 1
    while instant > calendar_boundary(start, days).astimezone(timezone.utc):
        days += 1
    return days


def total_price(rate: str, days: int) -> str:
    """Return a two-decimal price string using exact decimal arithmetic.

    Use a positive two-decimal rate string and a positive billable
    day count. Raise ValueError for an invalid rate or count below one.
    """
    if re.fullmatch(
        r"[0-9]+\.[0-9]{2}",
        rate,
    ) is None or Decimal(rate) <= 0 or days < 1:
        raise ValueError("Invalid positive decimal rate or day count")
    with localcontext() as context:
        context.prec = max(28, len(rate) + len(str(days)) + 4)
        return format(Decimal(rate) * days, ".2f")
