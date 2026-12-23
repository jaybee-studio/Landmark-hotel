CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  table_no INTEGER NOT NULL CHECK(table_no BETWEEN 1 AND 12),
  kind TEXT NOT NULL CHECK(kind IN ('waiter','bill')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acknowledged','completed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_request
  ON service_requests(table_no, kind) WHERE status <> 'completed';
CREATE INDEX IF NOT EXISTS requests_by_table ON service_requests(table_no, updated_at DESC);
CREATE INDEX IF NOT EXISTS requests_by_status ON service_requests(status, updated_at DESC);
