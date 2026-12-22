import sqlite3

DB_PATH = "./data/telemetry.db"

def init_db(db_path = DB_PATH):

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

    conn.close()

if __name__ == "__main__":
    init_db()
    print(f"Initialized {DB_PATH}")
