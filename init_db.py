import os
import sqlite3
from pathlib import Path

DB_PATH = os.getenv("DB_PATH", "./data/telemetry.db")


def init_db(db_path: str = DB_PATH) -> None:
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("""
            CREATE table IF NOT EXISTS Telemetry(
                id INTEGER PRIMARY KEY AUTOINCREMENT
                ,ts INTEGER not null default(unixepoch())
                ,tempHome REAL 
                ,humidityHome REAL
                ,tempOutdoor REAL
                ,humidityOutdoor REAL
                )
        """)
        conn.commit()

    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    print(f"Initialized {DB_PATH}")
