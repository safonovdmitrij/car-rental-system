# ADD-002: статична перевірка кандидата OpenAPI

Дата: 4 листопада 2026 року. Перевірений файл: [`api/openapi.yaml`](../../../api/openapi.yaml), OpenAPI 3.1.0, `info.version=0.2.0-draft`; SHA-256 `91D5C8187146860B2DFD29671C04CFC2317229B2C81C750FE4B8BBA2F55AB875`. Після людського SPEC-ADDENDUM-GATE GO у контракті оновлено позначку статусу й описи цього рішення; валідатори запущено повторно на поточному хеші. Попередня погоджена база `0.1.0-draft`: `88989941676702EE28C13D5A16A1320D3636F97B100958CEE48021A59BE8282E`. Новий хеш ще не має API-GATE GO.

## Фактичні команди та результати

Запуск із кореня репозиторію в наявному `.venv-api-validation`; залежності не встановлювалися:

```powershell
.\.venv-api-validation\Scripts\python.exe -W default api/validate_openapi.py
# exit code: 0
.\.venv-api-validation\Scripts\python.exe -m openapi_spec_validator --schema 3.1 --validation-errors all --subschema-errors all api/openapi.yaml
# exit code: 0
Get-FileHash api/openapi.yaml -Algorithm SHA256
```

Версії з фактичного виводу: Python 3.14.0; openapi-spec-validator 0.9.0; openapi-schema-validator 0.9.0; jsonschema 4.26.0; PyYAML 6.0.3.

```text
header_examples: 41
openapi_errors: 0
operations: 22
parameter_examples: 27
refs: 483
request_examples: 20
response_examples: 271
schema_examples: 3
schemas: 56
unique_examples: 78
RESULT: PASS; errors=0; warnings=4
VALIDATOR_EXIT=0
api/openapi.yaml: OK
CLI_EXIT=0
```

Чотири попередження: невикористані `headers/Allow`, `schemas/CatalogQuery`, `schemas/AvailabilityQuery`, `responses/MethodNotAllowed`; вони були в попередній базі. [`validate_openapi.py`](../../../api/validate_openapi.py) перевірив рівно OP-01–OP-22, відповідність маршрутів [`operations.md`](../../../api/operations.md), посилання, схеми й приклади. У чинному OP-01 задекларовано необов’язковий query-параметр `brand`; `CatalogQuery` оновлено без зміни умов для `startsAt`/`endsAt`. Статична перевірка не доводить фільтрації, видимості чи доступності в backend. Нових тестів і бізнес-коду не створювали. Файл `api/scenario-validation-results.json` уже був змінений у робочому дереві до цього завдання, має хеш попереднього кандидата й не використовується як доказ цієї редакції.
