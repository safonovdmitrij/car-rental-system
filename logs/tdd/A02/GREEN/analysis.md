# A02 GREEN: фільтр brand після окремого RED-коміту

База RED: коміт `b158db2` містить 12 тестів і фактичні 12 assertion failures без помилок середовища. Після цього змінено лише `src/car_rental/catalog_api.py`: для OP-01 дозволено brand, порожній/пробільний/повторений параметр дає 422 з полем brand, повний збіг порівнює `characteristics["Марка"]` після strip і Unicode casefold. Чинні приховування, повна пара дат, доступність та форма відповіді лишилися на місці. Міграцій і змін інших маршрутів немає.

Команда: `$env:TDD_CONTRACT_CHECK='1'; .\.venv-backend\Scripts\python.exe scripts/tdd_run.py A02 GREEN tests/integration/test_brand_search.py`. Фактична pytest-команда, версії та 12 test IDs — у [manifest.json](manifest.json); запис запуску — у [runs.jsonl](runs.jsonl), результати — [junit.xml](junit.xml) і [runner.txt](runner.txt). **pytest exit 0; runner exit 0; 12 PASS, 0 FAIL/ERROR/SKIP, 1.73 с.** Невдалих GREEN-спроб не було.

Через `TDD_CONTRACT_CHECK=1` 21 фактична HTTP-відповідь у [contract-checks.jsonl](contract-checks.jsonl) пройшла схеми/статуси/заголовки OpenAPI `0.2.0-draft`; `conforms=false` немає. [api-events.jsonl](api-events.jsonl): 21 `request.start` і 21 `request.end`, усі request_id мають пару, статус і тривалість збережені. У доказах немає canary пароля/токена/контакту, адрес fixture, Bearer-значень або полів із приватними даними. Публічні синтетичні параметри brand не експортуються як тіло запиту.

Це GREEN пакета A02, а не повна регресія чи продуктивне приймання; повний набір запущено окремо після цього.
