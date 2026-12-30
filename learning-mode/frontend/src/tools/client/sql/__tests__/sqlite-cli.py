"""Stands in for `sqlite3 -batch -bail -json :memory:` where the program is missing (Windows): runs the SQL from stdin
with Python's own SQLite and prints each result set as JSON."""
import json
import sqlite3
import sys

db = sqlite3.connect(":memory:", isolation_level=None)
db.row_factory = sqlite3.Row
statement = ""


def run(sql):
    rows = [dict(row) for row in db.execute(sql)]
    if rows:
        print(json.dumps(rows))


for character in sys.stdin.read():
    statement += character
    # A semicolon ends a statement only when SQLite agrees (not inside a string or a trigger body).
    if character == ";" and sqlite3.complete_statement(statement):
        run(statement)
        statement = ""
if statement.strip():
    run(statement)
