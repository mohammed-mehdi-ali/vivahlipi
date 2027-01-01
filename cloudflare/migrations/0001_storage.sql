CREATE TABLE IF NOT EXISTS storage_files (path TEXT PRIMARY KEY, version TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS storage_chunks (path TEXT NOT NULL, version TEXT NOT NULL, part INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY (path, version, part));
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, expires INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, expires));
