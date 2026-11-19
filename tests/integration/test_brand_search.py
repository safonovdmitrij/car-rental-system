"""ADD-002: REQ-F-098, AC-F-098-01..06, BDD-021, OP-01.

Expected IDs, status and boundary behavior come from the approved addendum.
The shared api/db fixtures use the real ASGI app and isolated PostgreSQL schema.
"""

from datetime import datetime

import pytest
from sqlalchemy.orm import Session

from car_rental.storage import Car, Occupation


PERIOD = "startsAt=2026-11-12T09&endsAt=2026-11-13T09"


@pytest.fixture
def brand_cars(db):
    with Session(db) as session:
        session.add_all(
            [
                Car(
                    id="p-visible",
                    characteristics={"Марка": " Porsche ", "Модель": "911"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="p-booked",
                    characteristics={"Марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="p-service",
                    characteristics={"Марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="p-adjacent",
                    characteristics={"Марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="p-cancelled",
                    characteristics={"Марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="p-hidden",
                    characteristics={"Марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=True,
                ),
                Car(
                    id="other",
                    characteristics={"Марка": "BMW"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="no-brand",
                    characteristics={"Модель": "911"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="lowercase-key",
                    characteristics={"марка": "Porsche"},
                    daily_rate="100.00",
                    hidden=False,
                ),
                Car(
                    id="hidden-only",
                    characteristics={"Марка": "HiddenOnly"},
                    daily_rate="100.00",
                    hidden=True,
                ),
                Car(
                    id="busy-only",
                    characteristics={"Марка": "BusyOnly"},
                    daily_rate="100.00",
                    hidden=False,
                ),
            ]
        )

        def occupation(identifier, car, start, end, kind):
            return Occupation(
                id=identifier,
                car_id=car,
                starts_at=datetime.fromisoformat(start),
                ends_at=datetime.fromisoformat(end),
                kind=kind,
            )
        session.add_all(
            [
                occupation(
                    "brand-booking",
                    "p-booked",
                    "2026-11-12T10:00+02:00",
                    "2026-11-12T12:00+02:00",
                    "confirmed",
                ),
                occupation(
                    "brand-service",
                    "p-service",
                    "2026-11-12T10:00+02:00",
                    "2026-11-12T12:00+02:00",
                    "service",
                ),
                occupation(
                    "brand-adjacent",
                    "p-adjacent",
                    "2026-11-11T09:00+02:00",
                    "2026-11-12T09:00+02:00",
                    "confirmed",
                ),
                occupation(
                    "brand-cancelled",
                    "p-cancelled",
                    "2026-11-12T10:00+02:00",
                    "2026-11-12T12:00+02:00",
                    "cancelled",
                ),
                occupation(
                    "brand-busy",
                    "busy-only",
                    "2026-11-12T10:00+02:00",
                    "2026-11-12T12:00+02:00",
                    "service",
                ),
            ]
        )
        session.commit()


def ids(response):
    assert response.status_code == 200
    return {item["id"] for item in response.json()["items"]}


def test_brand_without_dates_preserves_unfiltered_catalog(api, brand_cars):
    """AC-F-098-01/06: no date means no availability assertion; missing brand remains unfiltered."""
    unfiltered = api("GET", "/cars")
    assert ids(unfiltered) == {
        "p-visible",
        "p-booked",
        "p-service",
        "p-adjacent",
        "p-cancelled",
        "other",
        "no-brand",
        "lowercase-key",
        "busy-only",
    }
    assert all("available" not in item for item in unfiltered.json()["items"])
    assert ids(api("GET", "/cars?brand=Porsche")) == {
        "p-visible",
        "p-booked",
        "p-service",
        "p-adjacent",
        "p-cancelled",
    }


def test_brand_and_period_keep_half_open_availability(api, brand_cars):
    """AC-F-098-02/BDD-021: booking and service exclude, adjacent/cancelled do not."""
    assert ids(api("GET", "/cars?brand=Porsche&" + PERIOD)) == {
        "p-visible",
        "p-adjacent",
        "p-cancelled",
    }


def test_casefold_trim_and_full_match(api, brand_cars):
    """AC-F-098-03: boundary whitespace and case differ; substring does not match."""
    assert ids(api("GET", "/cars?brand=%20pOrScHe%20")) == {
        "p-visible",
        "p-booked",
        "p-service",
        "p-adjacent",
        "p-cancelled",
    }
    assert ids(api("GET", "/cars?brand=Por")) == set()


def test_brand_requires_exact_key_but_not_on_car_creation(api, brand_cars):
    """AC-F-098-06: no alias for Модель or lowercase марка; existing cars still list unfiltered."""
    assert {"no-brand", "lowercase-key"}.issubset(ids(api("GET", "/cars")))
    assert ids(
        api(
            "GET",
            "/cars?brand=Porsche",
        )
    ).isdisjoint(
        {"no-brand", "lowercase-key"}
    )


@pytest.mark.parametrize(
    "query",
    ["brand=HiddenOnly", "brand=Unknown", "brand=BusyOnly&" + PERIOD],
    ids=["hidden-only", "unknown", "occupied-on-period"],
)
def test_valid_filter_without_visible_match_is_empty(api, brand_cars, query):
    """AC-F-098-04: both hidden and unavailable-only matches produce 200 with empty items."""
    response = api("GET", "/cars?" + query)
    assert response.status_code == 200
    assert response.json() == {"items": []}


@pytest.mark.parametrize(
    "query",
    ["brand=", "brand=%20%20", "brand=Porsche&brand=BMW"],
    ids=["empty", "whitespace", "repeated"],
)
def test_invalid_brand_identifies_field(api, brand_cars, query):
    """AC-F-098-05: invalid brand is 422, including repeated values, with the brand field."""
    response = api("GET", "/cars?" + query)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "brand" in {field["field"] for field in (
        response.json()
    )["error"]["details"]["fields"]}


def test_brand_does_not_relax_period_pair(api, brand_cars):
    """AC-F-098-05: one date remains a period validation error with a valid brand."""
    response = api("GET", "/cars?brand=Porsche&startsAt=2026-11-12T09")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "period" in {field["field"] for field in (
        response.json()
    )["error"]["details"]["fields"]}


def test_brand_works_for_guest_client_and_admin(
    api,
    brand_cars,
    client_token,
    admin,
):
    """REQ-F-098/OP-01: same matching IDs for all roles, without changing response projections."""
    expected = {
        "p-visible",
        "p-booked",
        "p-service",
        "p-adjacent",
        "p-cancelled",
    }
    for token in (None, client_token, admin):
        response = api("GET", "/cars?brand=Porsche", token=token)
        assert ids(response) == expected
        assert all(("futureBookingsCount" in item) == (
            token == admin
        ) for item in response.json()["items"])
