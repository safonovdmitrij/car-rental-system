"""Shared availability and cancellation deadline rules."""
from datetime import datetime, timezone

from car_rental.calendar import calendar_boundary


def overlaps(a: datetime, b: datetime, c: datetime, d: datetime) -> bool:
    """Test two ordered, half-open intervals for overlap.

    Pass aware datetimes as (a, b) and (c, d). Compare UTC instants
    so adjacent intervals do not overlap across clock changes.
    """
    a, b, c, d = (value.astimezone(timezone.utc) for value in (a, b, c, d))
    return a < d and c < b


def cancellation_deadline(start: datetime) -> datetime:
    """Return the inclusive deadline for customer cancellation.

    Use the prior Kyiv calendar day at the rental start's local time
    with the same clock-transition rules as calendar_boundary.
    """
    return calendar_boundary(start, -1)
