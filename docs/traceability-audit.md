# Автоматичний аудит матриці простежуваності

Перевірено чинний §7 [матриці](../spec/traceability-matrix.md#L375) за [SRS](../spec/srs.md), [ADD-001](../spec/srs-addendum-001.md), [ADD-002](../spec/srs-addendum-002.md) та [критеріями прийняття](../spec/acceptance-criteria.md). Скрипт витягнув ID із нормативних рядків, зіставив таблицю з `x-req-ids` у YAML, прочитав визначення Python через AST і звірив позначки PASS зі збереженим [JUnit A02](../logs/tdd/A02/REGRESSION/junit.xml). Для документації перевірено локальні файли, секції й рядки, а методи та шляхи довідника звірено з [OpenAPI](../api/openapi.yaml) і реєстром FastAPI без надсилання HTTP-запитів.

## Результати

| Перевірка | Знахідка |
| --- | --- |
| Повнота й дублікати | Усі 110 чинних REQ мають по одному рядку. Відкликаний REQ-F-097 згадано лише в поясненні. Дублікатів вимог або однакових посилань у межах одного рядка не знайдено. |
| Критерії й тікети | 122 AC зіставлено з відповідними REQ і рядками джерел. Усі 105 посилань на попередні CP/Issue ведуть до рядка тієї самої вимоги. Чотири локальні пакети ADD-001 позначені без окремого Issue, а ADD-002 посилається на Issue #55. Мережеву доступність Issue не перевіряли. |
| Тести й код | 162 зв’язки ведуть до 61 конкретної функції тестів. Назви, файли, рядки та записи PASS збігаються. Усі 131 посилання на код ведуть до визначень відповідних функцій або класів. |
| Локальні посилання й документація | У §7 перевірено 978 локальних посилань із 979 входжень. Додатково перевірено 224 локальні посилання у п’яти пов’язаних документах. Усі 22 пари «метод і шлях» у довіднику збігаються з OpenAPI та зареєстрованими маршрутами FastAPI. |
| Порожні зв’язки | Незаповнених клітинок немає. Явний `—` позначає відсутні прямі зв’язки у 12 клітинках тестів, 10 клітинках коду й 7 клітинках API. Клітинки API з `—` містять посилання на контекстну документацію. |

Усі **31 прогалина** залишаються відкритими. У 27 рядках позначено неповні або відсутні докази (15 функціональних, 12 нефункціональних). Ще 4 рядки (`REQ-F-093`–`REQ-F-096`) позначають відсутність окремого Issue. Ці групи не перетинаються. Перевірка підтверджує облік прогалин, а для їх закриття потрібні відповідні докази. [Чинні позначки матриці](../spec/traceability-matrix.md#L375)

## Тести без прямого посилання з §7

З 88 функцій `test_*` у `tests/` 27 не мають прямого зв’язку з рядком REQ у §7. Список включає інфраструктурні перевірки та додаткові бізнес-перевірки, які можуть уже мати контекст у довіднику, історичних розділах або журналах.

| Файл | Функції без прямої прив’язки |
| --- | --- |
| [test_environment.py](../tests/infrastructure/test_environment.py) | `test_dependency_stack_imports`, `test_kyiv_timezone_data_is_available`, `test_minimal_asgi_app_accepts_http` |
| [test_logging.py](../tests/infrastructure/test_logging.py) | `test_concurrent_requests_correlate_operation_events_without_context_leak`, `test_event_allowlist_excludes_sensitive_fields_even_on_error`, `test_http_error_does_not_log_body_credentials_contacts_or_exception_text`, `test_http_start_end_status_duration_and_correlation`, `test_json_event_has_utc_time_type_result_and_request_id`, `test_test_run_journal_records_exact_command_exit_code_and_result` |
| [test_access_matrix.py](../tests/integration/test_access_matrix.py) | `test_service_wrong_car_and_missing_resource_indistinguishable` |
| [test_accounts.py](../tests/integration/test_accounts.py) | `test_unknown_credentials_same_failure` |
| [test_api_edges.py](../tests/integration/test_api_edges.py) | `test_allow_is_complete_and_role_independent`, `test_database_unavailable_503_without_error_details`, `test_malformed_json_400` |
| [test_base_verification.py](../tests/integration/test_base_verification.py) | `test_internal_error_is_contract_safe_without_exception_values` |
| [test_booking_create.py](../tests/integration/test_booking_create.py) | `test_quote_context_and_owner_not_forged` |
| [test_catalog.py](../tests/integration/test_catalog.py) | `test_public_details_hidden_and_unknown`, `test_query_encoding_distinguishes_syntax_from_value`, `test_search_does_not_inherit_rental_limits` |
| [test_fleet.py](../tests/integration/test_fleet.py) | `test_bad_tariff_rejected` |
| [test_migrations.py](../tests/integration/test_migrations.py) | `test_empty_database_upgrade_is_repeatable_and_preserves_data` |
| [test_operation_audit.py](../tests/integration/test_operation_audit.py) | `test_committed_registration_emits_safe_operation_event` |
| [test_quotes.py](../tests/integration/test_quotes.py) | `test_hidden_quote_rejected`, `test_quote_roles` |
| [test_booking_rules.py](../tests/unit/test_booking_rules.py) | `test_already_cancelled_cannot_cancel_again`, `test_dst_client_cancellation_inclusive_and_one_second_late`, `test_service_period_does_not_inherit_rental_duration` |

Окремо поза `testpaths` pytest є дві перевірки mock-інструмента без прямого REQ-зв’язку. `test_valid_uri_references` і `test_wrong_resource_or_address_is_rejected` перевіряють зіставлення URI у `Location`. [Конфігурація pytest](../pyproject.toml) · [Тести mock](../api/mock-tools/test_check_scenarios.py)

## Межі висновку

Автоматична перевірка підтверджує коректність адрес, ID і наявність записаних результатів. Відповідність тверджень тесту всім умовам конкретного AC, потрібність прямої прив’язки кожного тесту, достатність браузерних або відновлювальних доказів і статус прийняття залишаються предметом змістової оцінки. Наприклад, `test_quote_roles` перевіряє роль в OP-09, тому сам по собі не закриває прогалину REQ-F-090 для створення бронювання в OP-10. [Тест ролей](../tests/integration/test_quotes.py#L74) · [Рядок REQ-F-090](../spec/traceability-matrix.md#L475)

Очевидних помилок посилань або ID не знайдено. Матрицю залишено без правок, регресію не запускали.
