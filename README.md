# myTelemetry

[https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white]
[https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white]
[https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white]
[https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white]

Небольшой локальный сервис для сбора и просмотра показаний с моих умных часов [SuperSmartWatches](https://github.com/zarozariowarudo/SuperSmartWatches). Часы отправляют температуру и влажность дома и на улице, бэкенд складывает их в SQLite, а веб-страница строит графики за неделю, месяц или всё время.

## Как всё связано

```mermaid
flowchart LR
    W["SuperSmartWatches"] -->|"POST /postTelemetry"| A["FastAPI"]
    A --> D[("SQLite")]
    D -->|"AVG по интервалам"| A
    A -->|"GET /getTelemetry"| U["Веб-дашборд (ECharts)"]
```

## Как это выглядит

| Десктоп | Телефон |
| :---: | :---: |
| *добавь `docs/desktop.png`* | *добавь `docs/mobile.png`* |

<!-- Когда зальёшь картинки в папку docs/, замени ячейки выше на:
| [docs/desktop.png] | [docs/mobile.png] |
-->

## Запуск

Основной вариант — через Docker Compose:

```bash
git clone [https://github.com/zarozariowarudo/myTelemetry.git](https://github.com/zarozariowarudo/myTelemetry.git)
cd myTelemetry
docker compose up -d --build
```

После старта интерфейс открывается на `http://localhost:8000`, база хранится в `./data/telemetry.db` и пробрасывается томом.

> [!NOTE]
> Файл `static/echarts.min.js` в репозиторий не включён — он лежит локально на сервере. Если поднимаешь проект с нуля, скачай сборку ECharts и положи её в `static/echarts.min.js`, иначе графики не отрисуются.

<details>
<summary>Запуск без Docker (venv + uvicorn)</summary>

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python init_db.py
uvicorn main:app --host 0.0.0.0 --port 8000
```

Если нужен другой путь к базе, задай переменную окружения `DB_PATH`.

</details>

## API

| Метод | Путь | Что делает |
| :--- | :--- | :--- |
| `GET` | `/` | Отдаёт веб-интерфейс |
| `POST` | `/postTelemetry` | Сохраняет один замер в SQLite |
| `GET` | `/getTelemetry` | Возвращает усреднённые точки за период `[start, end]` |

Ограничения на вход в `POST /postTelemetry`: температура от `-50` до `110`, влажность от `0` до `100`.

В `GET /getTelemetry` сервер сам выбирает шаг усреднения по длине диапазона:
- до 8 дней — раз в 30 минут (`1800` сек)
- до 32 дней — раз в 4 часа (`14400` сек)
- больше — раз в сутки (`86400` сек)

<details>
<summary>Примеры запросов (curl)</summary>

Отправка замера:

```bash
curl -X POST http://localhost:8000/postTelemetry \
  -H "Content-Type: application/json" \
  -d '{
    "temp_home": 22.4,
    "temp_out": 8.1,
    "humidity_home": 45.0,
    "humidity_out": 72.5
  }'
```

Ответ:

```json
{"status": "ok"}
```

Получение данных (`telemetry_type`: `tempHome`, `tempOutdoor`, `humidityHome` или `humidityOutdoor`; `start` и `end` — Unix-время в секундах):

```bash
curl "http://localhost:8000/getTelemetry?telemetry_type=tempHome&start=0&end=1767000000"
```

Ответ:

```json
[
  {"t": 1766998200, "value": 22.4}
]
```

</details>

## Что внутри

- `main.py` — сервер FastAPI, логирование запросов и работа с точками телеметрии
- `init_db.py` — создание таблицы `Telemetry` и путь к файлу базы
- `static/` — интерфейс (`index.html`, `style.css`, `script.js`) и место для `echarts.min.js`
- `Dockerfile`, `compose.yaml` — сборка и запуск контейнера
- `test_db.py` — небольшой скрипт для ручного просмотра записей в базе
