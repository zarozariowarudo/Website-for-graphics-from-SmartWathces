import logging
import math
import sqlite3
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from pydantic import BaseModel, field_validator

from init_db import DB_PATH, init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(lifespan=lifespan)


class TelemetryIn(BaseModel):
    temp_home: float | None = None
    temp_out: float | None = None
    humidity_home: float | None = None
    humidity_out: float | None = None

    @field_validator("temp_home", "temp_out", "humidity_home", "humidity_out")
    @classmethod
    def reject_nan_or_inf(cls, value: float | None) -> float | None:
        if value is None:
            raise ValueError("Value can't be none")
        if value is not None and not math.isfinite(value):
            raise ValueError("Value must me finite")
        if value is not None and (value < -50 or value > 110):
            raise ValueError(f"Velue can't be {value}")

        return value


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
    return {"message": "Hello World"}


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
