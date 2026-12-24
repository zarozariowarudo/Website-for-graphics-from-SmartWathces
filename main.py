import logging
import sqlite3
import time
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from init_db import DB_PATH, init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(lifespan=lifespan)
app.mount("/static", StaticFiles(directory="static"), name="static")


Telemetry_type = Literal["tempHome", "tempOutdoor", "humidityHome", "humidityOutdoor"]


class TelemetryIn(BaseModel):
    temp_home: float = Field(ge=-50, le=110, allow_inf_nan=False)
    temp_out: float = Field(ge=-50, le=110, allow_inf_nan=False)
    humidity_home: float = Field(ge=0, le=100, allow_inf_nan=False)
    humidity_out: float = Field(ge=0, le=100, allow_inf_nan=False)


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("Telemetry")


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000
    logger.info(
        "%s %s -> %s (%.1f ms)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


@app.get("/")
async def root():
    return FileResponse("satic/index.html")


@app.post("/postTelemetry")
def postData(data: TelemetryIn, db: sqlite3.Connection = Depends(get_db)):
    db.execute(
        """
        INSERT INTO Telemetry 
        (tempHome, humidityHome, tempOutdoor, humidityOutdoor)
        VALUES (?, ?, ?, ?)""",
        (data.temp_home, data.humidity_home, data.temp_out, data.humidity_out),
    )

    return {"status": "ok"}


@app.get("/getTelemetry")
async def getTelemetry(
    telemetry_type: Telemetry_type,
    start: int,
    end: int,
    db: sqlite3.Connection = Depends(get_db),
):
    db.row_factory = sqlite3.Row
    bucket = max((end - start) // 500, 1)
    rows = db.execute(
        f"""
        SELECT (ts / ?) * ? AS t,
            AVG({telemetry_type}) AS value
        from Telemetry
        WHERE ts BETWEEN ? and ?
        GROUP BY t / ?
        ORDER BY t
    """,
        (bucket, bucket, start, end),
    ).fetchall()
    return [dict(r) for r in rows]
