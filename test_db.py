import sqlite3
from init_db import DB_PATH

conn = sqlite3.connect(DB_PATH)

data = conn.execute("""SELECT * from Telemetry""").fetchall()
for row in data:
    print(row)

conn.close()

