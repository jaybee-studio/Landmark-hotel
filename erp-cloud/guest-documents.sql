-- Additive migration; apply only on approved protected ERP database. No personal rows.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS erp_guest_documents (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL,
 branch_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('mn-id','passport')),
 encrypted_payload TEXT NOT NULL CHECK(length(encrypted_payload)>20 AND length(encrypted_payload)<1450000),
 nonce TEXT NOT NULL CHECK(length(nonce)=16),
 key_version TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES erp_users(id),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL CHECK(expires_at>created_at),
 FOREIGN KEY(booking_id,branch_id) REFERENCES erp_bookings(id,branch_id)
);
CREATE INDEX IF NOT EXISTS erp_guest_docs_booking ON erp_guest_documents(branch_id,booking_id,expires_at);
CREATE INDEX IF NOT EXISTS erp_guest_docs_expiry ON erp_guest_documents(expires_at);
-- Retain only non-content audit fields. No names, nationalities, images, addresses, OCR or keys.
CREATE TABLE IF NOT EXISTS erp_guest_doc_events (
 id TEXT PRIMARY KEY,
 actor_id TEXT REFERENCES erp_users(id),
 branch_id TEXT NOT NULL REFERENCES erp_branches(id),
 booking_id TEXT NOT NULL,
 document_id TEXT,
 operation TEXT NOT NULL CHECK(operation IN('archive','list','read','delete','expire')),
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS erp_guest_doc_events_created ON erp_guest_doc_events(created_at);
