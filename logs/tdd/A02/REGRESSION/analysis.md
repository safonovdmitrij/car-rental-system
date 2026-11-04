# A02 REGRESSION: один повний запуск після GREEN

Команда: `$env:TDD_CONTRACT_CHECK='1'; .\.venv-backend\Scripts\python.exe scripts/tdd_run.py A02 REGRESSION tests`. Фактична pytest-команда, версії та всі test IDs — у [manifest.json](manifest.json); exit code/result — у [runs.jsonl](runs.jsonl); JUnit і stdout — [junit.xml](junit.xml), [runner.txt](runner.txt). **pytest exit 0; runner exit 0; 243 PASS, 0 FAIL/ERROR/SKIP, 28.26 с.** Це попередні 231 тести та 12 нових A02; повторного повного запуску не було. Невдалих регресійних спроб немає.

`TDD_CONTRACT_CHECK=1` перевірив 400 фактичних HTTP-відповідей у [contract-checks.jsonl](contract-checks.jsonl): усі `conforms=true`, відображено всі 22 OP, немає пропущеної операції. Перевірка використовує чинний OpenAPI SHA-256 `91d5c8187146860b2dfd29671c04cfc2317229b2c81c750fe4b8bba2f55ab875`; статичні mock-відповіді не замінювали реальне API. Наявний [responses.jsonl](responses.jsonl) містить лише синтетичні публічні каталожні відповіді з попереднього тестового helper; секретів або контактів немає.

[api-events.jsonl](api-events.jsonl): 403 `request.start` і 403 `request.end`, 0 непарних request_id, із безпечними подіями значущих дій. Скан доказів GREEN/REGRESSION не знайшов canary пароля/токена/контакту, fixture-адрес, Bearer-значень або приватних полів. `api/scenario-validation-results.json` — стороння попередня незакомічена зміна; у цей прогін не включалася як доказ і до коміту не додається.

Межі висновку: це тестова PostgreSQL у власному кластері з міграціями та синтетичними даними, не продуктивне середовище й не перевірка навантаження, відновлення чи браузера. Людські Validation/G-READY/G-ACCEPT для інших обсягів цим запуском не оголошуються.
