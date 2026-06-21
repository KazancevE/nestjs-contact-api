# Landing Contact API (NestJS)

Backend-сервис для формы обратной связи лендинга разработчика: валидация, email-уведомления, AI-анализ комментария (тональность + классификация + автоответ), file-based rate limiting, логирование, health/metrics эндпоинты, Swagger-документация.

## 1. Как запустить проект

### Требования
- Node.js 18+
- npm

### Установка
```bash
npm install
cp .env.example .env
# заполните .env: SMTP_*, SITE_OWNER_EMAIL, AI_PROVIDER, OPENAI_API_KEY / ANTHROPIC_API_KEY
```

### Запуск
```bash
npm run start:dev   # dev-режим с watch
npm run build && npm run start:prod   # production
```

По умолчанию сервис стартует на `http://localhost:3000`.
Swagger-документация: `http://localhost:3000/api/docs`.

### Переменные окружения
См. `.env.example`. Ключевые группы:
- `PORT`, `NODE_ENV`, `CORS_ORIGIN`
- `RATE_LIMIT_TTL`, `RATE_LIMIT_LIMIT` — окно и лимит запросов на `/api/contact`
- `SMTP_*`, `MAIL_FROM`, `SITE_OWNER_EMAIL` — отправка писем
- `AI_PROVIDER` (`openai` | `anthropic` | `none`), `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`
- `LOG_FILE`, `ERROR_LOG_FILE`, `CONTACTS_FILE`, `METRICS_FILE`, `RATE_LIMIT_FILE` — пути для файлового хранения

Если AI или SMTP не настроены — сервис не падает (см. раздел "AI-интеграция").

## 2. Стек технологий

- **Backend**: TypeScript, NestJS 10 (Express adapter)
- **Валидация**: class-validator / class-transformer
- **Почта**: nodemailer (SMTP)
- **AI**: OpenAI Chat Completions API или Anthropic Messages API (через axios), с эвристическим fallback
- **Логирование**: winston (файл + консоль)
- **Документация API**: @nestjs/swagger (OpenAPI 3)
- **Хранение данных**: файловая система (JSON) — без БД

## 3. Архитектура

```
src/
  ai/            AiService — анализ тональности/типа запроса, авто-ответ, fallback
  mail/          MailService — отправка писем владельцу и пользователю
  storage/       FileStorageService — JSON-хранилище логов контактов, метрик, rate-limit
  contact/       Controller → Service (бизнес-логика) — основной flow
  health/        GET /api/health
  metrics/       GET /api/metrics
  common/
    filters/     Глобальный AllExceptionsFilter
    middleware/  LoggerMiddleware — логирование каждого запроса
    guards/      FileRateLimitGuard — rate limiting без Redis/БД
    winston-logger.ts  Адаптер winston как Nest LoggerService
  app.module.ts
  main.ts
```

**Паттерн**: слоистая архитектура Controller → Service → (внешние интеграции: Ai/Mail) → Repository-аналог (FileStorageService). Каждый внешний интегрируемый сервис (AI, почта, хранилище) вынесен в отдельный модуль с единственной ответственностью и легко подменяется/мокается.

**Почему NestJS**: встроенный DI, модульность, декларативная валидация через DTO, готовая интеграция Swagger и guards/middleware/filters — то, что в обычном Express пришлось бы собирать руками, что важно показать как "архитектуру", а не просто роутинг.

**Почему файлы вместо БД**: задание явно допускает файловое хранение для лендинга с низкой нагрузкой; `FileStorageService` инкапсулирует доступ к JSON, так что замена на БД (Prisma/TypeORM) — это замена одного провайдера без изменения контроллеров/сервисов.

## 4. Реализация API

### POST /api/contact
Принимает заявку, прогоняет AI-анализ, отправляет email владельцу и копию пользователю, логирует и сохраняет метрики.

Request:
```json
{
  "name": "Ivan Petrov",
  "phone": "+79991234567",
  "email": "ivan@example.com",
  "comment": "Здравствуйте! Хочу обсудить разработку лендинга.",
  "source": "landing-page"
}
```

Response `200 OK`:
```json
{
  "success": true,
  "message": "Ваше сообщение получено. Мы скоро свяжемся с вами!",
  "data": {
    "analysis": { "sentiment": "positive", "requestType": "consultation", "aiProvider": "openai" },
    "notifications": { "ownerEmailSent": true, "userEmailSent": true }
  }
}
```

Response `422 Unprocessable Entity` (валидация):
```json
{
  "success": false,
  "statusCode": 422,
  "path": "/api/contact",
  "method": "POST",
  "timestamp": "2026-06-20T12:00:00.000Z",
  "message": ["Name must be at least 2 characters", "Email format is invalid"]
}
```

Response `429 Too Many Requests` — при превышении `RATE_LIMIT_LIMIT` запросов за `RATE_LIMIT_TTL` секунд с одного IP.

### GET /api/health
Статус сервиса, аптайм, признаки конфигурации AI/почты.

### GET /api/metrics
Статистика обращений: total/successful/failed, разбивка по тональности и типу запроса (читается из `data/metrics.json`).

### Валидация
DTO (`CreateContactDto`) через `class-validator`: имя (2–100 симв.), телефон (regex), email, комментарий (5–2000 симв.). Невалидные запросы → `422` с массивом сообщений.

### Обработка ошибок
Глобальный `AllExceptionsFilter` ловит все исключения (HTTP и не-HTTP), приводит к единому JSON-формату, пишет в `logs/errors.log` через winston, не "роняет" процесс.

Примеры curl — см. ниже и `postman_collection.json`.

```bash
curl -X POST http://localhost:3000/api/contact \
  -H "Content-Type: application/json" \
  -d '{"name":"Ivan Petrov","phone":"+79991234567","email":"ivan@example.com","comment":"Хочу обсудить проект"}'

curl http://localhost:3000/api/health
curl http://localhost:3000/api/metrics
```

## 5. AI-интеграция

**Что делает**: `AiService.analyzeComment()` отправляет комментарий пользователя выбранному провайдеру (OpenAI `chat.completions` или Anthropic `messages`) с промптом, требующим строгий JSON:
- `sentiment`: positive / neutral / negative
- `requestType`: consultation / job_offer / collaboration / spam / other
- `suggestedReply`: короткий авто-ответ на языке сообщения

Результат используется в письме владельцу (для приоритизации) и в письме пользователю (`suggestedReply` подставляется в тело копии).

**Промпт** (см. `AiService.buildPrompt`):
```
You are an assistant for a developer's landing page contact form.
Analyze the following message from a potential client named "<name>".
Message: """<comment>"""
Respond ONLY with strict JSON ... { "sentiment": ..., "requestType": ..., "suggestedReply": ... }
```

**Graceful fallback**: если `AI_PROVIDER=none`, нет API-ключа, таймаут, сетевая ошибка или невалидный JSON-ответ — `AiService` ловит исключение и переключается на `heuristicFallback()` — простую эвристику по ключевым словам (плохо/отлично/вакансия/спам и т.д.). Заявка в любом случае обрабатывается и письма отправляются — сервис никогда не падает из-за AI.

## 6. Что сделано с помощью AI (Claude)

- Базовый каркас NestJS-проекта (модули, DI-провязка Controller→Service→внешние интеграции) сгенерирован с помощью Claude по промпту "разработать бэкенд-сервис на NestJS под тестовое задание [текст задания]".
- Сгенерированы: DTO с валидацией, `AllExceptionsFilter`, `FileRateLimitGuard`, `FileStorageService`, `AiService` (включая промпт и fallback-эвристику), `MailService`.
- Вручную проверено/скорректировано: соответствие путей реальной структуре Nest-модулей, единый формат ответа об ошибках, чтобы fallback в `MailService`/`AiService` никогда не выбрасывал исключение наружу (изоляция сбоев внешних интеграций от основного потока).
- README и Postman-коллекция написаны вместе с кодом для соответствия требованиям задания.

## 7. Хранение данных

Файловое JSON-хранилище в каталоге `data/` (создаётся автоматически при первом запуске):
- `data/contacts.json` — архив всех обращений с результатом AI-анализа и статусом отправки писем
- `data/metrics.json` — агрегированная статистика (`GET /api/metrics`)
- `data/rate-limit.json` — состояние sliding-window rate limiter, ключ `route:ip` → массив timestamp'ов

Логи запросов и ошибок — в `logs/requests.log` и `logs/errors.log` (JSON-строки через winston), плюс цветной вывод в консоль.

**Rate limiting**: `FileRateLimitGuard` — sliding window на файле, лимит/окно задаются через `RATE_LIMIT_LIMIT`/`RATE_LIMIT_TTL`, ключ — IP + путь, при превышении — `429`.

## Деплой

Локально: см. раздел 1. Для облака (Render/Railway): задать переменные окружения из `.env.example` в панели хостинга, `npm run build`, старт-команда `npm run start:prod`. Каталоги `data/` и `logs/` должны быть доступны на запись (на ephemeral-хостингах данные сбрасываются при редеплое — это ожидаемо при файловом хранилище).
