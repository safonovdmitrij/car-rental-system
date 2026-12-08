# Car Rental System

## Overview

Car Rental System is a FastAPI application backed by SQLAlchemy and PostgreSQL. Customers can browse cars, check availability, get a price quote, and book online. Administrators manage the fleet and service periods.

All prices are in euros (EUR).

[Backend setup](docs/backend-setup.md) · [API user guide](docs/user-guide.md) · [API reference](docs/api-reference.md) · [OpenAPI contract](api/openapi.yaml)

## Screenshots

[Browse all screenshots](docs/screenshots), including brand search, date selection, the unavailable-car message, and the admin car editor.

### Car catalog

![Car catalog with search filters and daily rates](docs/screenshots/Car%20catalog.jpg)

### Car details

![Car details with a photo gallery, specifications, and daily rate](docs/screenshots/Car%20details.jpg)

### Rental quote

![Rental quote showing seven days at €35 per day, for a total of €245](docs/screenshots/Rental%20quote.jpg)

### Confirmed booking

![Confirmed booking showing rental dates, total cost, and cancellation deadline](docs/screenshots/Confirmed%20booking.jpg)

## Quick Start

Run these commands from the repository root in Windows PowerShell. Use Python 3.14 on Windows x64 and install PostgreSQL 18. The PostgreSQL commands below create a local demo cluster that trusts loopback connections.

### First-time setup

1. Install the pinned backend dependencies.

   ```powershell
   python -m venv .venv-backend
   .\.venv-backend\Scripts\python.exe -m pip --isolated install --require-hashes --only-binary=:all: --index-url https://pypi.org/simple -r requirements/backend.lock
   ```

2. Set `$pgBin` to the actual `bin` directory of your PostgreSQL installation. Initialize and start the demo database, then keep this PowerShell window open.

   ```powershell
   $pgBin = 'C:\Program Files\PostgreSQL\18\bin'
   foreach ($exe in 'initdb.exe', 'postgres.exe') {
       if (-not (Test-Path -LiteralPath (Join-Path $pgBin $exe) -PathType Leaf)) {
           throw "Cannot find $exe in '$pgBin'. Set `$pgBin to your PostgreSQL bin directory."
       }
   }
   New-Item -ItemType Directory -Force .backend-setup | Out-Null
   & "$pgBin\initdb.exe" -D .backend-setup/postgres-demo -U car_rental_demo --encoding=UTF8 --auth=trust
   if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL initialization failed.' }
   & "$pgBin\postgres.exe" -D .backend-setup/postgres-demo -h 127.0.0.1 -p 55433
   ```

3. Open a second PowerShell window at the repository root. Set `DATABASE_URL`, apply the migrations, and load the demo data. Enter an administrator email and a password of at least eight characters when prompted.

   ```powershell
   $env:PYTHONPATH = 'src'
   $env:DATABASE_URL = 'postgresql+psycopg://car_rental_demo@127.0.0.1:55433/postgres'
   $env:CAR_PHOTO_DIR = Join-Path (Get-Location) '.backend-setup/demo-photos'
   .\.venv-backend\Scripts\python.exe -m alembic upgrade head
   if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }

   $env:DEMO_ADMIN_EMAIL = Read-Host 'Demo administrator email'
   $demoPassword = Read-Host 'Demo administrator password' -AsSecureString
   try {
       $env:DEMO_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $demoPassword).Password
       .\.venv-backend\Scripts\python.exe -m car_rental.seed_demo
       if ($LASTEXITCODE -ne 0) { throw 'Demo data could not be loaded.' }
   } finally {
       Remove-Item Env:DEMO_ADMIN_PASSWORD -ErrorAction SilentlyContinue
       $demoPassword.Dispose()
   }
   ```

   The seed adds five demo cars. To use the original photos, follow [Import local demo photos](#import-local-demo-photos). With PostgreSQL still running, use the app command below.

### Run again

Start PostgreSQL if it is stopped. Set `$pgBin` to the same installation directory used in setup.

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
& "$pgBin\postgres.exe" -D .backend-setup/postgres-demo -h 127.0.0.1 -p 55433
```

In a second PowerShell window, start the app and open [http://127.0.0.1:8000/ui/](http://127.0.0.1:8000/ui/).

```powershell
$env:DATABASE_URL = 'postgresql+psycopg://car_rental_demo@127.0.0.1:55433/postgres'
$env:CAR_PHOTO_DIR = Join-Path (Get-Location) '.backend-setup/demo-photos'
.\.venv-backend\Scripts\python.exe -m uvicorn car_rental.main:app --app-dir src --host 127.0.0.1 --port 8000 --no-access-log
```

### Import local demo photos

The original photo files stay local. A clean clone has the car data and photo manifest and shows placeholders until you supply the files. If you have the original files, set `DEMO_PHOTO_SOURCE_DIR` to the old `.car-photos` directory or the old `CAR_PHOTO_DIR`. Keep the original filenames, which are the photo IDs in [the manifest](src/car_rental/demo_photo_manifest.json).

```powershell
$env:DEMO_PHOTO_SOURCE_DIR = (Resolve-Path .car-photos).Path
$env:CAR_PHOTO_DIR = Join-Path (Get-Location) '.backend-setup/demo-photos'
```

Run step 3 against `postgres-demo` on port 55433 using the same administrator email if it is already set up. The seed copies the galleries into `CAR_PHOTO_DIR`, preserving their primary photos and MIME types. Existing galleries are kept on subsequent runs. Use the same `CAR_PHOTO_DIR` when starting Uvicorn.

Run `alembic upgrade head` before starting an existing demo database. The migration renames the four known legacy characteristic keys where the English counterpart is absent. `Brand` and `Model` are the standard keys for the car name, and catalog search reads `Brand`. Fleet saves characteristic names and values as entered.

### Try a booking

1. Select **Sign in**, then **Create an account**. Use an email different from the demo administrator's, select **Register**, then **Sign in**.
2. In **Catalog**, enter **Skoda** in **Brand**. For a two-day rental, set pickup to 10:00 tomorrow and return to 10:00 two days after pickup, in Kyiv time. Select **Find cars**, then **View car** on the Octavia (€35 per day).
3. Select **Get a quote** and check the €70 total. Select **Confirm booking** to see it in **My Bookings**.

### Open the administrator fleet

Select **Sign out**, then **Sign in** with the demo administrator credentials. In **Fleet**, select **Edit** beside a car.

## Testing

Run the unit and infrastructure tests from the repository root.

```powershell
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = '1'
.\.venv-backend\Scripts\python.exe -m pytest tests/infrastructure tests/unit -q -p no:cacheprovider
```

The full suite uses a dedicated PostgreSQL cluster on port 55432 and Caddy for its HTTPS test. [Prepare the test cluster](docs/backend-setup.md#окремий-тестовий-postgresql) · [Run the full suite](docs/backend-setup.md#перевірки-й-докази)
