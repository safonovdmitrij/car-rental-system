"""Build the catalog routes and shared REST error handlers."""
from datetime import datetime, timezone
import re
import sys

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from car_rental.availability import overlaps
from car_rental.calendar import parse_local_hour
from car_rental.pricing import CURRENCY
from car_rental.storage import Car, Occupation
from car_rental.observability import JsonEventLogger, RequestLoggingMiddleware


class ApiFailure(Exception):
    """Carry an HTTP failure in the repository's API error format."""

    def __init__(self, status, code, details=None, headers=None):
        """Set the status, API error code and optional metadata.

        details and headers default to empty mappings.
        """
        self.status, self.code, self.details = status, code, details or {}
        self.headers = headers or {}


def invalid(field):
    """Raise a 422 ApiFailure identifying the invalid request field."""
    raise ApiFailure(
        422,
        "VALIDATION_ERROR",
        {"fields": [{"field": field, "message": "Некоректне значення."}]},
    )


def _validate_query_encoding(request: Request) -> None:
    """Reject malformed percent escapes before query decoding."""
    if re.search(rb"%(?![0-9A-Fa-f]{2})", request.scope["query_string"]):
        raise ApiFailure(400, "BAD_REQUEST")


def period(request, required):
    """Parse the request's paired LocalHour query values.

    Return Kyiv start and end datetimes, or None if both are absent
    and required is false. Optional catalog queries also allow brand.
    Raise a 422 ApiFailure for unknown keys or an invalid interval.
    """
    allowed = {
        "startsAt",
        "endsAt",
    } if required else {
        "startsAt",
        "endsAt",
        "brand",
    }
    if set(request.query_params) - allowed:
        invalid("query")
    a, b = request.query_params.get(
        "startsAt"
    ), request.query_params.get("endsAt")
    if a is None and b is None and not required:
        return None
    if a is None or b is None:
        invalid("period")
    try:
        start, end = parse_local_hour(a), parse_local_hour(b)
        if end <= start:
            invalid("period")
    except ValueError:
        invalid("period")
    return start, end


def catalog_brand(request):
    """Return the stripped and case-folded brand query or None.

    Raise a 422 ApiFailure if brand is repeated or blank.
    """
    values = request.query_params.getlist("brand")
    if len(values) > 1 or (values and not values[0].strip()):
        invalid("brand")
    return values[0].strip().casefold() if values else None


def matches_brand(car, brand):
    """Match a normalized brand against the car's exact 'Brand' key.

    Trim and case-fold the stored string for an exact comparison.
    """
    value = car.characteristics.get("Brand")
    return isinstance(value, str) and value.strip().casefold() == brand


def public_car_view(car):
    return {
        "id": car.id,
        "characteristics": car.characteristics,
        "dailyRate": car.daily_rate,
        "currency": CURRENCY,
    }


def is_car_available(session, car, bounds, now=None):
    """Report whether a car is available throughout the supplied bounds.

    Use the caller's database session to check blocking intervals.
    The bounds are aware datetimes and adjacent intervals can meet.
    Hidden cars are unavailable. now defaults to the current UTC time.
    """
    if car.hidden:
        return False
    instant = now or datetime.now(timezone.utc)
    return not any(overlaps(
        *bounds,
        entry.starts_at,
        entry.ends_at,
    ) for entry in session.scalars(
        select(Occupation).where(
            Occupation.car_id == car.id,
            Occupation.kind.in_(["confirmed", "active", "service", "booking"]),
        )
    ) if entry.kind != 'booking' or entry.ends_at > instant)


def create_catalog_app(engine, event_stream=None):
    """Build the catalog ASGI app with shared error and logging hooks.

    Pass a SQLAlchemy engine for reads or None to report 503 for
    database-backed requests. Write request events to event_stream
    if supplied, otherwise use standard output.
    """
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    app.add_middleware(
        RequestLoggingMiddleware,
        logger=JsonEventLogger(
            event_stream if event_stream is not None else sys.stdout
        ),
    )

    @app.exception_handler(ApiFailure)
    async def failure(request, error):
        message = "Ресурс не знайдено." if (
            error.code
            == "NOT_FOUND"
        ) else "Операцію не виконано."
        return JSONResponse(
            {
                "error": {
                    "code": error.code,
                    "message": message,
                    "details": error.details,
                },
            },
            status_code=error.status,
            headers=error.headers,
        )

    @app.exception_handler(HTTPException)
    async def http_failure(request, error):
        code = "METHOD_NOT_ALLOWED" if (
            error.status_code
            == 405
        ) else "NOT_FOUND"
        result = await failure(request, ApiFailure(error.status_code, code))
        if error.headers:
            result.headers.update(error.headers)
        if error.status_code == 405:
            methods = set()
            for route in app.routes:
                matcher = getattr(route, 'path_regex', None)
                if matcher is not None and matcher.fullmatch(request.url.path):
                    methods.update(route.methods)
            result.headers['Allow'] = ', '.join(method for method in (
                'GET',
                'POST',
                'PUT',
                'PATCH',
                'DELETE',
                'OPTIONS',
                'HEAD',
                'TRACE',
            ) if method in methods)
        return result

    @app.exception_handler(OperationalError)
    async def unavailable(request, error):
        return await failure(request, ApiFailure(503, 'SERVICE_UNAVAILABLE'))

    @app.exception_handler(Exception)
    async def unexpected(request, error):
        return await failure(request, ApiFailure(500, 'INTERNAL_ERROR'))

    def session():
        if engine is None:
            raise ApiFailure(503, "SERVICE_UNAVAILABLE")
        return Session(engine)

    def projection(s, car, request):
        renderer = getattr(app.state, 'project_car', None)
        return renderer(s, car, request) if renderer else public_car_view(car)

    @app.get("/api/v1/cars")
    async def cars(request: Request):
        _validate_query_encoding(request)
        brand = catalog_brand(request)
        bounds = period(request, False)
        with session() as s:
            return {
                "items": [
                    projection(s, car, request)
                    for car in s.scalars(
                        select(Car).where(Car.hidden == False)
                    )
                    if (brand is None or matches_brand(car, brand))
                    and (
                        bounds is None
                        or is_car_available(
                            s,
                            car,
                            bounds,
                            getattr(
                                app.state,
                                'now',
                                lambda: datetime.now(timezone.utc),
                            )(),
                        )
                    )
                ],
            }

    @app.get("/api/v1/cars/{car_id}")
    async def details(car_id: str, request: Request):
        with session() as s:
            car = s.get(Car, car_id)
            if car is None:
                raise ApiFailure(404, "NOT_FOUND")
            result = projection(s, car, request)
            if car.hidden and 'hidden' not in result:
                raise ApiFailure(404, "NOT_FOUND")
            return result

    @app.get("/api/v1/cars/{car_id}/availability")
    async def availability(car_id: str, request: Request):
        _validate_query_encoding(request)
        bounds = period(request, True)
        with session() as s:
            car = s.get(Car, car_id)
            if car is None:
                raise ApiFailure(404, "NOT_FOUND")
            return {
                "carId": car.id,
                "startsAt": request.query_params['startsAt'],
                "endsAt": request.query_params['endsAt'],
                "timezone": "Europe/Kyiv",
                "available": is_car_available(
                    s,
                    car,
                    bounds,
                    getattr(
                        app.state,
                        'now',
                        lambda: datetime.now(timezone.utc),
                    )(),
                ),
            }
    return app
