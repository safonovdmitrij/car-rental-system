# A02: технічний TEST-GATE перед RED

**Рішення: технічний GO для 12 інтеграційних випадків** у [test_brand_search.py](../../../tests/integration/test_brand_search.py). Джерела: погоджений [ADD-002](../../../spec/srs-addendum-002.md), REQ-F-098, AC-F-098-01–06, BDD-021, OP-01 GET `/api/v1/cars` у [OpenAPI 0.2.0-draft](../../../api/openapi.yaml) з [API-GATE GO для точного хешу](api-gate.md). Погодження SPEC-ADDENDUM-GATE користувачем і дозвіл виконати TDD є в його повідомленнях від 4 листопада 2026 року. За [планом](../../../planning/tdd-implementation-plan.md) TEST-GATE — технічний огляд Test-ready, без окремого персонального людського GO; G-READY/Validation цим не оголошено пройденими.

| Джерело | Тести та незалежне очікування |
| --- | --- |
| AC-F-098-01, BDD-021 | `test_brand_without_dates_preserves_unfiltered_catalog`: без brand видимі авто з різними характеристиками; з brand — лише видимі Porsche, без оцінки доступності. `test_brand_works_for_guest_client_and_admin`: усі три ролі отримують однакові ID, проєкція А зберігається. |
| AC-F-098-02, BDD-021 | `test_brand_and_period_keep_half_open_availability`: на період 12 листопада 09:00–13 листопада 09:00 лише видимі доступні Porsche; підтверджене бронювання та служба перетинаються і виключають, суміжний період та скасоване бронювання не блокують. |
| AC-F-098-03 | `test_casefold_trim_and_full_match`: крайні пробіли й регістр значення не впливають, `Por` не є повним збігом `Porsche`. |
| AC-F-098-04, BDD-021 | Три параметри `test_valid_filter_without_visible_match_is_empty`: невідома марка, лише прихований збіг та лише зайнятий на період збіг → `200 {"items":[]}`. |
| AC-F-098-05, BDD-021 | Три параметри `test_invalid_brand_identifies_field`: порожній, пробільний і повторений brand → `422`, поле brand. `test_brand_does_not_relax_period_pair`: валідний brand з однією датою → чинне поле period. |
| AC-F-098-06 | `test_brand_requires_exact_key_but_not_on_car_creation`: авто без точного ключа `Марка` (з `Модель` або `марка`) присутні без фільтра та відсутні за brand. |

Фікстури створюють лише синтетичні авто/occupation у схемі, яку `tests/integration/conftest.py` мігрує в окремому кластері `.backend-setup/postgres-test` на loopback:55432. Фікстура перед записом перевіряє `SHOW data_directory`; після тесту схему видаляє. SQLite й робоча БД не використовуються. Збір: 12/12, exit 0; наявний DB smoke: 1 PASS, exit 0. Отже, імпорт, pytest і PostgreSQL працюють до бізнес-RED.

Очікуваний RED: код ще не приймає brand як query, тому позитивні фільтри та допустимі порожні результати повернуть `422` замість `200`; для некоректного brand поле помилки буде `query` замість `brand`; для повної пари дат також відбудеться відхилення brand до перевірки періоду. Це брак узгодженої поведінки, якщо фактичний запуск не покаже інших причин. Після RED: лише фільтр за точним ключем `Марка` з обрізанням крайніх пробілів і Unicode casefold; без міграції/зміни відповідей та інших маршрутів. Контрактні відповіді перевірити реальним API після GREEN, далі один повний регресійний запуск.
