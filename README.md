# Car Rental System

`car-rental-system` — REST API сервісу прокату автомобілів. Клієнти можуть переглядати каталог, перевіряти доступність, отримувати розрахунок вартості й керувати своїми бронюваннями. Адміністратори керують автопарком і періодами службової недоступності. Сервер використовує FastAPI, SQLAlchemy і PostgreSQL. [Вимоги SRS](spec/srs.md) · [Довідник API](docs/api-reference.md) · [OpenAPI](api/openapi.yaml)

## Базовий запуск

Команди нижче розраховані на Windows x64 і PowerShell. Виконуйте їх із кореня репозиторію.

- **CPython 3.14.0** із `venv` і `pip`. Набір залежностей перевірено з pip 25.2. [Версія Python](.python-version) · [Файл фіксованих залежностей](requirements/backend.lock)
- **PostgreSQL 18.4** — перевірена версія для локального запуску та інтеграційних тестів. Для створення й запуску окремого локального кластера потрібні `initdb` і `pg_ctl` з PostgreSQL. [Налаштування PostgreSQL](docs/backend-setup.md#окремий-тестовий-postgresql)

### 1. Встановіть залежності

Для нового середовища створіть `.venv-backend` і встановіть пакети за lock-файлом. Він містить версії й хеші коліс для перевіреної конфігурації Windows x64 та Python 3.14. Наявне середовище можна перевірити командою `pip check` нижче.

```powershell
python --version
python -m venv .venv-backend
.\.venv-backend\Scripts\python.exe -m pip --isolated install --require-hashes --only-binary=:all: --index-url https://pypi.org/simple -r requirements/backend.lock
.\.venv-backend\Scripts\python.exe -m pip check
```

Онлайн-встановлення потребує доступу до PyPI. Якщо доступу немає й усі колеса з lock-файла вже підготовлені локально, замініть `--index-url https://pypi.org/simple` на `--no-index --find-links <каталог-коліс>`. Збережіть `--require-hashes` і `--only-binary=:all:`. [Протокол перевірки](docs/documentation-verification.md)

### 2. Підготуйте PostgreSQL і змінні середовища

Запустіть доступну локальну БД PostgreSQL. Для тестів підготуйте окремий кластер `.backend-setup/postgres-test` на `127.0.0.1:55432` з роллю `car_rental_test`. У чистому checkout цей кластер потрібно створити окремо. Інтеграційні фікстури перевіряють його каталог даних перед створенням тимчасових схем. [Порядок підготовки кластера](docs/backend-setup.md#окремий-тестовий-postgresql) · [Приклад тестового DSN](.env.test.example)

| Змінна | Призначення |
| --- | --- |
| `DATABASE_URL` | DSN для API й Alembic у форматі `postgresql+psycopg://…`. Задайте його в поточній сесії PowerShell перед запуском міграцій і сервера. |
| `TEST_DATABASE_URL` | DSN окремого тестового кластера. Задайте його в сесії PowerShell за потреби. `.env.test` автоматично не завантажується. |
| `PYTHONUTF8` | Значення `1` вмикає UTF-8 для команд Python. |
| `PYTHONPATH` | Значення `src` дає змогу запускати модулі проєкту з кореня репозиторію. |

Приклад налаштування для локального ізольованого кластера з інструкції. Автентифікацію БД налаштуйте локально, без збереження секретів у Git.

```powershell
$env:PYTHONUTF8 = '1'
$env:PYTHONPATH = 'src'
$env:DATABASE_URL = 'postgresql+psycopg://car_rental_test@127.0.0.1:55432/postgres'
```

### 3. Застосуйте міграції й запустіть API

```powershell
.\.venv-backend\Scripts\python.exe -m alembic upgrade head
.\.venv-backend\Scripts\python.exe -m uvicorn car_rental.main:app --app-dir src --host 127.0.0.1 --port 8000 --no-access-log
```

API доступний за `http://127.0.0.1:8000/api/v1`. Для швидкої перевірки виконайте `GET /api/v1/cars`. Сервер зупиняється через Ctrl+C. Опис маршрутів і приклади дивіться в [довіднику API](docs/api-reference.md) та [OpenAPI YAML](api/openapi.yaml).

## Вебінтерфейс

Після налаштування `DATABASE_URL` і запуску Alembic та Uvicorn за кроками вище відкрийте [вебінтерфейс](http://127.0.0.1:8000/ui/). FastAPI віддає його разом з API. Окремий фронтенд-сервер або збірка не потрібні.

Клієнт може зареєструватися з форми входу. Для наповнення каталогу увійдіть з наявним обліковим записом з роллю `administrator` і додайте авто в розділі «Автопарк». Публічна реєстрація створює клієнтський акаунт.

### Фотографії автомобілів

Увійдіть як адміністратор і відкрийте «Автопарк» → «Додати авто» або «Редагувати». Виберіть один чи кілька файлів, перегляньте мініатюри, позначте головне фото й за потреби видаліть зайві зображення. Натисніть «Зберегти», щоб застосувати зміни. Якщо видалити головне фото, головним стане перше з тих, що залишилися. Каталог показує головне фото, сторінка авто показує всі фото, а для авто без зображень відображається заглушка.

Дозволено до 5 фото на авто у форматах JPEG, PNG або WebP, до 5 МБ (5 242 880 байтів) на файл. Завантажувати й видаляти фото може лише адміністратор.

`alembic upgrade head` створює в PostgreSQL таблицю зв’язків між авто та фото й додає позначку головного фото. Файли зберігаються в каталозі `.car-photos/` відносно робочого каталогу сервера. Git ігнорує цей каталог. Для іншого розташування задайте абсолютний шлях перед запуском Uvicorn, наприклад:

```powershell
$env:CAR_PHOTO_DIR = 'D:\car-rental-data\photos'
```

Для збереження фотографій після перезапуску використовуйте той самий каталог і базу даних. Для резервного копіювання зберігайте і дамп PostgreSQL, і каталог зображень.

## Тести

Модульні та інфраструктурні тести працюють без PostgreSQL.

```powershell
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = '1'
.\.venv-backend\Scripts\python.exe -m pytest tests/infrastructure tests/unit -q -p no:cacheprovider
```

Для повного набору підготуйте ізольований PostgreSQL та Caddy 2.11.7 для HTTPS-тесту. `TDD_CONTRACT_CHECK=1` вмикає перевірку відповідей за OpenAPI. [Повна процедура й тестові докази](docs/backend-setup.md#перевірки-й-докази)

```powershell
$env:TDD_CONTRACT_CHECK = '1'
.\.venv-backend\Scripts\python.exe -m pytest tests -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/manual-tests
```

## Додаткові інструменти

| Завдання | Інструменти й налаштування |
| --- | --- |
| Mock-сценарії | Node.js 24.18.0, npm 11.16.0, Prism CLI 5.16.0 і Caddy 2.11.7. Валідація сценаріїв використовує окреме Python-середовище `.venv-api-validation`. [Встановлення й запуск mock](api/mock-guide.md) · [Перевірка сценаріїв](api/scenario-validation-report.md) |
| Локальний HTTPS | Інтеграційний тест використовує `.mock-runtime/caddy-2.11.7/caddy.exe` та явно переданий CA-файл. [Підготовка HTTPS-тесту](docs/backend-setup.md#перевірки-й-докази) |
| Резервні копії | Окремий воркер `python -m car_rental.backups` запускається з активним backend-середовищем і `PYTHONPATH=src`. Потрібні `pg_dump`, `BACKUP_DIR` і `PGDATABASE`. `PG_DUMP` задає шлях до утиліти. `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` і `PGPASSFILE` задають підключення та локальну автентифікацію. [Режими воркера й обмеження](docs/backend-setup.md#логування-й-копії) |
