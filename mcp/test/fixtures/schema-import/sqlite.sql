PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body,                                 -- untyped column
  folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL,
  created REAL DEFAULT (julianday('now'))
);
CREATE TABLE folders (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, parent_id INTEGER REFERENCES folders) WITHOUT ROWID;
CREATE UNIQUE INDEX notes_body ON notes(body);
