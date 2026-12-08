# Car Rental System

## Overview

Car Rental System is a FastAPI application backed by SQLAlchemy and PostgreSQL. Customers can browse cars, check availability, get a price quote, and book online. Administrators manage the fleet and service periods.

[Backend setup](docs/backend-setup.md) · [API user guide](docs/user-guide.md) · [API reference](docs/api-reference.md) · [OpenAPI contract](api/openapi.yaml)

## Quick Start

Run these commands from the repository root in Windows PowerShell. Use Python 3.14 on Windows x64 and install PostgreSQL 18. The PostgreSQL commands below create a local demo cluster that trusts loopback connections.

1. Install the pinned backend dependencies.

   ```powershell
   python -m venv .venv-backend
   .\.venv-backend\Scripts\python.exe -m pip --isolated install --require-hashes --only-binary=:all: --index-url https://pypi.org/simple -r requirements/backend.lock
   .\.venv-backend\Scripts\python.exe -m pip check
   ```

2. Initialize an empty PostgreSQL cluster once and start it. Set `$pgBin` to your PostgreSQL `bin` folder. Leave this PowerShell window open while the server runs. On subsequent runs, start with the `postgres.exe` command.

   ```powershell
   $pgBin = 'C:\Program Files\PostgreSQL\18\bin'
   $demoPgData = '.backend-setup/postgres-demo'
   New-Item -ItemType Directory -Force .backend-setup | Out-Null
   & "$pgBin\initdb.exe" -D $demoPgData -U car_rental_demo --encoding=UTF8 --auth=trust
   & "$pgBin\postgres.exe" -D $demoPgData -h 127.0.0.1 -p 55433
   ```

3. Open a second PowerShell window at the repository root. Set `DATABASE_URL`, apply the migrations, and load the demo data. Enter an administrator email and a password of at least eight characters when prompted.

   ```powershell
   $env:PYTHONPATH = 'src'
   $env:DATABASE_URL = 'postgresql+psycopg://car_rental_demo@127.0.0.1:55433/postgres'
   .\.venv-backend\Scripts\python.exe -m alembic upgrade head

   $env:DEMO_ADMIN_EMAIL = Read-Host 'Demo administrator email'
   $demoPassword = Read-Host 'Demo administrator password' -AsSecureString
   try {
       $env:DEMO_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $demoPassword).Password
       .\.venv-backend\Scripts\python.exe -m car_rental.seed_demo
   } finally {
       Remove-Item Env:DEMO_ADMIN_PASSWORD -ErrorAction SilentlyContinue
       $demoPassword.Dispose()
   }
   ```

   The seed adds five cars to an empty catalog. Rerunning with the same email preserves the existing administrator password and any edits to the cars. Use a different email for the customer account. The seed exits with a conflict if the email already belongs to a customer.

4. Start Uvicorn and open [http://127.0.0.1:8000/ui/](http://127.0.0.1:8000/ui/).

   ```powershell
   .\.venv-backend\Scripts\python.exe -m uvicorn car_rental.main:app --app-dir src --host 127.0.0.1 --port 8000 --no-access-log
   ```

### Try a booking

1. Choose **Увійти** (Sign in), then **Створити акаунт** (Create an account). Register as a customer and sign in.
2. In **Каталог** (Catalog), choose an available future period and click **Знайти авто** (Find a car). The app uses Kyiv time. For a first booking, try 10:00 tomorrow through 10:00 the following day.
3. Open a car with **Переглянути авто** (View car). Review the period, click **Розрахувати вартість** (Calculate price), review the total, then click **Підтвердити бронювання** (Confirm booking).
4. Find the confirmed booking in **Мої бронювання** (My bookings).

### Open the administrator fleet

Sign out of the customer account, sign in with the email and password entered during seeding, and select **Автопарк** (Fleet).

## Testing

Run the unit and infrastructure tests from the repository root.

```powershell
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = '1'
.\.venv-backend\Scripts\python.exe -m pytest tests/infrastructure tests/unit -q -p no:cacheprovider
```

The full suite uses a dedicated PostgreSQL cluster on port 55432 and Caddy for its HTTPS test. [Prepare the test cluster](docs/backend-setup.md#окремий-тестовий-postgresql) · [Run the full suite](docs/backend-setup.md#перевірки-й-докази)
