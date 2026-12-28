import sqlite3

from init_db import DB_PATH


def test_db():
    conn = sqlite3.connect(DB_PATH)

    try:
        data = conn.execute("""SELECT * from Telemetry""").fetchall()
        for row in data:
            print(row)

    except sqlite3.Error as e:
        print(f"Error: {e}")

    finally:
        conn.close()


if __name__ == "__main__":
    test_db()
