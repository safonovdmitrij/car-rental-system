# Завершальна верифікація

Перевірено 19 листопада 2026 року поточне робоче дерево від `d551b45`. Повний набір запущено на ізольованому PostgreSQL у `.backend-setup/postgres-test` на `127.0.0.1:55432`. Фікстури звіряють каталог даних і використовують тимчасові схеми. Застосовано `PYTHONUTF8=1`, `PYTHONPATH=src`, `PYTEST_DISABLE_PLUGIN_AUTOLOAD=1` і `TDD_CONTRACT_CHECK=1`. [Налаштування](backend-setup.md) · [Фікстури](../tests/integration/conftest.py)

## Команди й результати

| Перевірка | Фактичний результат |
| --- | --- |
| `.\.venv-backend\Scripts\python.exe -m pytest tests -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/final-verification-tests --junitxml=.backend-setup/final-verification-junit.xml` | Exit 1, 246 пройшли, 1 відмова за 255,58 с. HTTPS-тест не отримав очікуваний `200` через локальний проксі. [Твердження тесту](../tests/integration/test_https.py#L107) |
| `.\.venv-backend\Scripts\python.exe -m pytest tests/integration/test_https.py -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/final-verification-tls-retry --junitxml=.backend-setup/final-verification-tls-retry.xml` | Попередній повтор: exit 0, 1 пройшов за 6,28 с. |
| `.\.venv-backend\Scripts\python.exe -m pytest tests/integration/test_https.py::test_real_https_proxy_and_verified_local_certificate -vv --tb=long -s -p no:cacheprovider --basetemp=.backend-setup/final-verification-https-cause --junitxml=.backend-setup/final-verification-https-cause.xml` | Контрольний повтор 19 листопада: exit 0, 1 пройшов за 4,74 с. Створено й перевірено повний ланцюжок локального TLS та отримано `200`. |
| `.\.venv-backend\Scripts\python.exe -m pytest tests -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/final-verification-after-https --junitxml=.backend-setup/final-verification-after-https.xml` | Фінальний запуск 19 листопада: exit 0, **247 пройшли за 27,04 с** із `TDD_CONTRACT_CHECK=1`. Це єдиний повний запуск після діагностики HTTPS у межах продовження верифікації. |
| `.\.venv-api-validation\Scripts\python.exe -B -m openapi_spec_validator --schema 3.1 --validation-errors all --subschema-errors all api/openapi.yaml` | Exit 0, `api/openapi.yaml: OK`. |
| `.\.venv-api-validation\Scripts\python.exe -B -W default api/validate_openapi.py` | Exit 0, 22 операції, 56 схем, 483 посилання, 0 помилок. Чотири попередження про невикористані `Allow`, `CatalogQuery`, `AvailabilityQuery` і `MethodNotAllowed`. |
| `.\.venv-api-validation\Scripts\python.exe -B -m unittest discover -s api/mock-tools -p test_check_scenarios.py -v` | 2 тести пройшли. |
| Read-only PowerShell-перевірка Markdown-посилань у `README.md`, семи пов’язаних документах, матриці та цьому протоколі | Exit 0: 9 документів, 1 892 локальні Markdown-посилання, 0 відсутніх файлів, заголовків або номерів рядків. Попередній аудит §7 окремо звірив 110 REQ, 122 AC, 162 тестових зв’язки й 31 відкриту прогалину. |

## Діагностика HTTPS

**Підтверджено.** У каталозі першого невдалого запуску Caddy встиг створити `root.crt`, проміжний CA та `issue_cert_localhost.lock`, але залишив нульовий тимчасовий файл сертифіката. Файлів `localhost.crt`, `localhost.key` і `localhost.json` немає. Отже видача leaf-сертифіката `localhost` не завершилася, TLS-listener не став готовим і тест не міг отримати `200`. Порти backend `57783` і HTTPS `57784` у збереженій конфігурації різні, тому колізію портів виключено. У новому ізольованому каталозі всі три файли сертифіката створилися, той самий тест пройшов, а наступний повний набір також пройшов. [HTTPS-тест](../tests/integration/test_https.py#L25)

**Не встановлено.** Точний зовнішній чинник, який перервав першу видачу сертифіката, відновити постфактум неможливо: тест спрямовує stdout і stderr Uvicorn та Caddy у `DEVNULL`, а JUnit містить лише `AssertionError`. Відтворюваного дефекту коду, сертифіката або конфігурації не виявлено. Це обмеження діагностики, а не доказ усунення невідомої першопричини.

## Документація й інтерфейси

Під час продовження верифікації повторно підтверджено HTTPS-тест, повний набір із контрактною перевіркою, обидва OpenAPI-валідатори та локальні посилання. Mock-сценарії, статичне зіставлення 22 маршрутів і 13 Python-інтерфейсів, 30 практичних HTTP-результатів та аудит матриці нижче не запускалися повторно: наведені для них результати отримано під час безпосередньо попереднього етапу й збережено як чинні. Незавершеною лишається лише ідентифікація зовнішнього чинника першого зависання Caddy та відкриті прогалини специфікації, перелічені далі.

- Перевірено [README](../README.md), [конвенцію коду](coding-convention.md), [довідник API](api-reference.md), [посібник](user-guide.md), [протокол документації](documentation-verification.md), [аудит API](api-documentation-audit.md), [аудит простежуваності](traceability-audit.md) та [матрицю вимог](../spec/traceability-matrix.md).
- Реєстр FastAPI, OpenAPI й довідник збігаються за 22 методами, канонічними шляхами та успішними статусами. Зіставлено параметри шляху, дозволені й обов’язкові поля 11 JSON-запитів та 19 операцій посібника. Для останніх повторно звірено 30 раніше записаних HTTP-результатів. Реєстр містить лише маршрути API. [Довідник](api-reference.md) · [Записані HTTP-перевірки](documentation-verification.md#http-сценарії-посібника)
- Через `inspect.signature` перевірено 13 задокументованих Python-об’єктів і методів із таблиці аудиту, включно зі стороннім `OAS31Validator`. Звірено назви параметрів, а для відповідних функцій також значення за замовчуванням, іменовані параметри та асинхронний `__call__`. [Таблиця інтерфейсів](api-documentation-audit.md)
- Контрольні ASGI-запити повторили відомі результати. `/cars/` і `/bookings/` повертають `307` із `Location` на канонічний шлях. Пошкоджене кодування query каталогу дає `400`, `%25ZZ` як невалідне значення межі дає `422`, а `/cars/%ZZ` дає `404`. Запит `/profile?%ZZ=1` без токена дає `401`. Ширший опис `BadRequest` у YAML залишається задокументованою розбіжністю. SHA-256 YAML збігається з погодженою редакцією ADD-002. [Межі `400` і статус API-GATE](api-reference.md#звірка-з-реалізацією) · [Рішення API-GATE](../logs/tdd/A02/api-gate.md)

## Відомі відкриті питання

Зафіксовані у [§7 матриці](../spec/traceability-matrix.md#L375) 27 прогалин у доказах і 4 прогалини в призначенні Issue залишаються відкритими. Нижче наведено межі підтвердження для всіх 31 рядків.

| Вимоги | Відкритий доказ або рішення |
| --- | --- |
| REQ-F-014, 015, 021, 024 | Для зміни пароля перевірено коротке значення, пара на межі 7/8 ще відсутня. Для блокування бракує окремого сценарію адміністратора. У профілі бракує перевірки збереження нового прізвища, а в старому бронюванні — обох змінених компонентів імені. [Пароль і профіль](../tests/integration/test_profile.py) · [Блокування](../tests/integration/test_lockout.py) · [Контакти в бронюванні](../tests/integration/test_booking_read.py#L9) |
| REQ-F-059 | HTTP-тест відмови охоплює активне бронювання клієнта, а модульний тест — відмову адміністратору на початку. Повна HTTP-матриця обох ролей для активного й завершеного станів відсутня. [HTTP-тест](../tests/integration/test_api_edges.py#L93) · [Модульний тест](../tests/unit/test_booking_rules.py#L70) |
| REQ-F-071, 072 | Бракує окремих сценаріїв повернення авто зі збереженням обох типів пов’язаних записів і заборони видалення авто, яке має лише службовий період. [Тести автопарку](../tests/integration/test_fleet.py) |
| REQ-F-074, 077–080 | Бракує окремих HTTP-випадків для пропуску кожної межі, конфлікту з уже активним бронюванням, повторного читання стану бронювання після відмови, а також перетину й суміжності двох службових періодів. [Тести службової недоступності](../tests/integration/test_service.py) |
| REQ-F-088, 090 | Бракує порівняння двох адміністраторів за однакових умов і прямого тесту OP-10 від імені адміністратора з перевіркою відсутності нового запису. [Матриця доступу](../tests/integration/test_access_matrix.py) · [Обробник OP-10](../src/car_rental/api.py#L283) |
| REQ-F-093–096 | Локальні пакети й тести є; окремі Issue не призначено. [Матриця ADD-001](../spec/traceability-matrix.md#L478) |
| REQ-F-098 | Автоматичний випадок обрізання пробілів і зміни регістру використовує ASCII. Окремого не-ASCII прикладу `casefold` для AC-F-098-03 немає. [Тест марки](../tests/integration/test_brand_search.py#L180) |
| REQ-NF-001–004, 010–013 | Відкритий Q-10. Вебінтерфейсу немає, тому не підтверджено браузерні пороги продуктивності, локалізацію та сумісність із Chrome/Edge. [Реєстр питань](../spec/open-questions.md#L12) · [Межа інтерфейсу](user-guide.md) |
| REQ-NF-005, 007–009 | Є локальний TLS, тести добового планувальника й `pg_dump`. Довіру браузера та запуск у цільовому середовищі не підтверджено. Q-08 відкритий: читання архіву не підтверджує відновлення, RPO ≤24 год і RTO ≤4 год. [TLS-тест](../tests/integration/test_https.py) · [Діагностика копії](../logs/tdd/N01/backups/dump-diagnostic.json) · [Реєстр питань](../spec/open-questions.md#L11) |

**Додаткова межа доказів, виявлена під час огляду.** Для REQ-F-062 і REQ-F-064 тести підтверджують стан в історії та наявність `authorAccountId` у відповіді адміністратора. Вони не порівнюють `cancelledAt` з моментом виконаної дії, а `authorAccountId` — з конкретним ID автора. Код записує обидва значення, тому це уточнення покриття, а не встановлена помилка API. Матрицю залишено з наявним обліком прогалин. [Тести скасування](../tests/integration/test_cancellation.py#L13) · [Перевірка автора](../tests/integration/test_cancellation.py#L56) · [Запис скасування](../src/car_rental/api.py#L421)
