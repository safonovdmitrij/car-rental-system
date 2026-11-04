# A02 RED: фактичний запуск до бізнес-реалізації

Джерело очікувань: погоджений ADD-002 / REQ-F-098, AC-F-098-01–06, BDD-021, OP-01 OpenAPI SHA-256 `91d5c8187146860b2dfd29671c04cfc2317229b2c81c750fe4b8bba2f55ab875`. [Технічний TEST-GATE](../test-gate.md) звірив 12 тестів із джерелами; [API-GATE](../api-gate.md) обмежений цим хешем.

Перед RED: збір `tests/integration/test_brand_search.py --collect-only -q -p no:cacheprovider` → 12 тестів, exit 0; наявний `test_catalog.py::test_public_catalog_without_period` на окремій тестовій PostgreSQL → 1 PASS, exit 0. Власний кластер: `.backend-setup/postgres-test`, loopback:55432; ізольована схема на тест, перевірка `SHOW data_directory`. Середовище, міграції, імпорти та pytest працюють.

Команда запуску: `.venv-backend/Scripts/python.exe scripts/tdd_run.py A02 RED tests/integration/test_brand_search.py --expect 1` (у PowerShell `TDD_CONTRACT_CHECK=0`). Фактична pytest-команда з усіма прапорцями, версії Python/pytest та 12 test IDs — у [manifest.json](manifest.json); результат у [runs.jsonl](runs.jsonl), [junit.xml](junit.xml), [runner.txt](runner.txt). **pytest exit 1; runner exit 0**, бо він очікував змістовний RED. JUnit: 12 tests, 12 failures, 0 errors, 0 skipped; 2.19 с.

| Падіння | Причина, підтверджена запитами й чинним кодом |
| --- | --- |
| `test_brand_without_dates_preserves_unfiltered_catalog`, `test_brand_and_period_keep_half_open_availability`, `test_casefold_trim_and_full_match`, `test_brand_requires_exact_key_but_not_on_car_creation`, `test_brand_works_for_guest_client_and_admin` | `catalog_api.period()` відхиляє невідоме query-поле brand до пошуку: відповідь `422`; тест вимагав `200` і точного набору ID. Нефільтрований запит у першому тесті дав `200`; збій стосується нового фільтра. |
| `test_valid_filter_without_visible_match_is_empty` ×3 | Валідний brand зі схованим/недоступним/відсутнім збігом дає `422` через заборону query, а погоджене очікування — `200 {"items":[]}`. |
| `test_invalid_brand_identifies_field` ×3 | Відповідь має `422`, але вказує загальне поле `query`, тоді як ADD-002 вимагає конкретне `brand` для порожнього, пробільного й повтореного значення. |
| `test_brand_does_not_relax_period_pair` | Валідний brand з однією датою відхилено раніше за перевірку пари (`query` замість чинного `period`), тож новий параметр ще не співіснує з календарною перевіркою. |

[api-events.jsonl](api-events.jsonl): 40 структурованих безпечних подій `request.start`/`request.end` для 20 HTTP-запитів; для кожного запиту той самий request_id, статус і тривалість у завершенні. Exit 1 відповідає 12 assertion failures. У доказах немає тіла запитів, паролів, Bearer-токенів, контактів або персональних даних; скан за синтетичними canary й назвами credential-полів не знайшов збігів. Усі падіння — відсутність узгодженої поведінки; помилок середовища або тестового коду немає. Реалізація ще не змінювалася.
