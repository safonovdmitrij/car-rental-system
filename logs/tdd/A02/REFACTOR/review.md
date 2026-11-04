# A02 / пункт 6 — рефакторинг без зміни поведінки

Зміна: перевірку порожнього/повтореного `brand`, обрізання крайніх пробілів і Unicode casefold винесено з обробника GET `/cars` у `catalog_brand(request)`; порядок виклику перед `period(request, False)` збережено. Тести й контракт не змінено.

| Запуск | Точна команда після `PYTHONPATH=src`, `PYTHONUTF8=1`, `PYTEST_DISABLE_PLUGIN_AUTOLOAD=1` | Exit code | Результат |
| --- | --- | --- | --- |
| A02 | `.\.venv-backend\Scripts\python.exe -m pytest tests/integration/test_brand_search.py -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/A02-REFACTOR-BRAND` (`TDD_CONTRACT_CHECK` не встановлено) | 0 | 12 PASS, 0 FAIL, 2.51 с |
| Повна регресія | `.\.venv-backend\Scripts\python.exe -m pytest tests -q --tb=line --assert=plain --show-capture=no -p no:cacheprovider --basetemp=.backend-setup/A02-REFACTOR-REGRESSION` (`TDD_CONTRACT_CHECK=1`, `TDD_EVIDENCE_DIR=.backend-setup/A02-REFACTOR-CONTRACT`) | 0 | 243 PASS, 0 FAIL, 31.21 с; 400 фактичних контрактних перевірок, 0 `conforms=false` |

Порівняння з базою `7cf0d81`: ті самі 12/12 A02, 243/243 повної регресії та 400/400 контрактних перевірок. SHA-256 OpenAPI не змінився: `91d5c8187146860b2dfd29671c04cfc2317229b2c81c750fe4b8bba2f55ab875`. Тимчасові файли контрактного аналізу залишаються в ігнорованій `.backend-setup`, до коміту не включаються.
