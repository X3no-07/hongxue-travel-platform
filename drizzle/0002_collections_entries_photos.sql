DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE collections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  cover TEXT,
  day_meta_json TEXT,
  published_snapshot TEXT,
  published_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection_id INTEGER NOT NULL REFERENCES collections(id),
  title TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  place_name TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  gcj_lat REAL,
  gcj_lng REAL,
  wgs_lat REAL,
  wgs_lng REAL,
  altitude REAL,
  legacy_photo_count INTEGER NOT NULL DEFAULT 0,
  route_name TEXT,
  route_hint TEXT,
  map_blob_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER NOT NULL REFERENCES entries(id),
  blob_key TEXT NOT NULL,
  taken_at TEXT,
  wgs_lat REAL,
  wgs_lng REAL,
  gcj_lat REAL,
  gcj_lng REAL,
  altitude REAL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_entries_collection ON entries(collection_id);
--> statement-breakpoint
CREATE INDEX idx_photos_entry ON photos(entry_id);
