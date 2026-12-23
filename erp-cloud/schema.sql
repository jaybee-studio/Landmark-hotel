-- Landmark ERP isolated database; schema only. No demo or personal data inserted.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS erp_branches(
 id TEXT PRIMARY KEY CHECK(id IN ('hotel','restaurant','resort')),
 name TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK(kind IN ('lodging','restaurant'))
);
INSERT OR IGNORE INTO erp_branches VALUES ('hotel','Landmark Hotel','lodging'),('restaurant','Landmark Restaurant','restaurant'),('resort','Bugat Resort','lodging');
CREATE TABLE IF NOT EXISTS erp_users(
 id TEXT PRIMARY KEY, access_subject TEXT UNIQUE NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 branch_id TEXT REFERENCES erp_branches(id), role TEXT NOT NULL CHECK(role IN ('manager','reception','housekeeping','restaurant','resort')),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 CHECK((role='manager' AND branch_id IS NULL) OR (role='reception' AND branch_id='hotel') OR (role='housekeeping' AND branch_id IN ('hotel','resort')) OR (role='restaurant' AND branch_id='restaurant') OR (role='resort' AND branch_id='resort'))
);
CREATE TABLE IF NOT EXISTS erp_units(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), number TEXT NOT NULL,
 unit_type TEXT NOT NULL, floor INTEGER, daily_rate INTEGER NOT NULL CHECK(daily_rate>=0),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 UNIQUE(branch_id,number), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_bookings(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), unit_id TEXT NOT NULL,
 guest_name TEXT NOT NULL CHECK(length(trim(guest_name)) BETWEEN 1 AND 100), guest_phone TEXT CHECK(length(guest_phone)<=40),
 arrival TEXT NOT NULL CHECK(date(arrival) IS NOT NULL AND date(arrival)=arrival),
 departure TEXT NOT NULL CHECK(date(departure) IS NOT NULL AND date(departure)=departure AND departure>arrival),
 status TEXT NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','occupied','completed','cancelled')),
 total INTEGER NOT NULL CHECK(total>=0 AND typeof(total)='integer'), nightly_rate INTEGER NOT NULL CHECK(nightly_rate>=0),
 created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 FOREIGN KEY(unit_id,branch_id) REFERENCES erp_units(id,branch_id), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_calendar_blocks(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL, unit_id TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN ('maintenance','booking','agoda','expedia','other')),
 reference TEXT NOT NULL, arrival TEXT NOT NULL CHECK(date(arrival)=arrival AND date(arrival) IS NOT NULL), departure TEXT NOT NULL CHECK(date(departure)=departure AND date(departure) IS NOT NULL AND departure>arrival),
 created_by TEXT NOT NULL REFERENCES erp_users(id),
 FOREIGN KEY(unit_id,branch_id) REFERENCES erp_units(id,branch_id), UNIQUE(unit_id,source,reference)
);
CREATE INDEX IF NOT EXISTS erp_bookings_unit_dates ON erp_bookings(unit_id,status,arrival,departure);
CREATE INDEX IF NOT EXISTS erp_bookings_branch_date ON erp_bookings(branch_id,arrival);
CREATE INDEX IF NOT EXISTS erp_calendar_dates ON erp_calendar_blocks(unit_id,arrival,departure);
CREATE TABLE IF NOT EXISTS erp_payments(
 id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, branch_id TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'), method TEXT NOT NULL CHECK(method IN ('cash','card','bank')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, created_by TEXT NOT NULL REFERENCES erp_users(id),
 FOREIGN KEY(booking_id,branch_id) REFERENCES erp_bookings(id,branch_id)
);
CREATE INDEX IF NOT EXISTS erp_payments_bookings ON erp_payments(booking_id);
CREATE TABLE IF NOT EXISTS erp_housekeeping(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL, unit_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','working','verified')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, verified_at TEXT, created_by TEXT NOT NULL REFERENCES erp_users(id),
 FOREIGN KEY(unit_id,branch_id) REFERENCES erp_units(id,branch_id), UNIQUE(id,branch_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS erp_housekeeping_open_unit ON erp_housekeeping(unit_id) WHERE status IN ('waiting','working');
CREATE TABLE IF NOT EXISTS erp_photo_proofs(
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL, branch_id TEXT NOT NULL, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 9),
 private_object_key TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(job_id,branch_id) REFERENCES erp_housekeeping(id,branch_id), UNIQUE(job_id,slot), UNIQUE(job_id,sha256)
);
CREATE TABLE IF NOT EXISTS erp_stock(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), sku TEXT NOT NULL, name TEXT NOT NULL,
 unit TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0 AND typeof(quantity)='integer'),
 min_quantity INTEGER NOT NULL DEFAULT 0 CHECK(min_quantity>=0 AND typeof(min_quantity)='integer'), UNIQUE(branch_id,sku), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_stock_moves(
 id TEXT PRIMARY KEY, stock_id TEXT NOT NULL, branch_id TEXT NOT NULL, delta INTEGER NOT NULL CHECK(delta!=0 AND typeof(delta)='integer'),
 reason TEXT NOT NULL CHECK(length(trim(reason))>0), created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(stock_id,branch_id) REFERENCES erp_stock(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_staff(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), account_id TEXT UNIQUE REFERENCES erp_users(id),
 display_name TEXT NOT NULL, job_title TEXT NOT NULL, base_salary INTEGER NOT NULL CHECK(base_salary>=0 AND typeof(base_salary)='integer'),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_worksites(
 branch_id TEXT PRIMARY KEY REFERENCES erp_branches(id), latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180), radius_m INTEGER NOT NULL CHECK(radius_m BETWEEN 30 AND 1000)
);
CREATE TABLE IF NOT EXISTS erp_attendance_challenges(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), token_sha256 TEXT NOT NULL UNIQUE CHECK(length(token_sha256)=64),
 expires_at INTEGER NOT NULL, created_by TEXT NOT NULL REFERENCES erp_users(id), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_attendance(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL, staff_id TEXT NOT NULL, challenge_id TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES erp_users(id), kind TEXT NOT NULL CHECK(kind IN ('in','out')),
 distance_m INTEGER NOT NULL CHECK(distance_m>=0), accuracy_m INTEGER NOT NULL CHECK(accuracy_m>=0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(staff_id,branch_id) REFERENCES erp_staff(id,branch_id), FOREIGN KEY(challenge_id,branch_id) REFERENCES erp_attendance_challenges(id,branch_id), UNIQUE(staff_id,challenge_id)
);
CREATE TABLE IF NOT EXISTS erp_pos_shifts(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), cashier_id TEXT NOT NULL REFERENCES erp_users(id),
 opening INTEGER NOT NULL CHECK(opening>=0), counted INTEGER CHECK(counted>=0),
 opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT, UNIQUE(id,branch_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS erp_pos_one_shift ON erp_pos_shifts(cashier_id,branch_id) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS erp_pos_tables(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), number TEXT NOT NULL, seats INTEGER NOT NULL CHECK(seats>0),
 UNIQUE(branch_id,number), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_pos_menu(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), name TEXT NOT NULL,
 category TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>=0), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),
 UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_pos_orders(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL, table_id TEXT, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','paid','void')),
 created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(table_id,branch_id) REFERENCES erp_pos_tables(id,branch_id), FOREIGN KEY(branch_id) REFERENCES erp_branches(id), UNIQUE(id,branch_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS erp_pos_one_order ON erp_pos_orders(table_id) WHERE status='open' AND table_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS erp_pos_lines(
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, branch_id TEXT NOT NULL, menu_id TEXT NOT NULL, name_snapshot TEXT NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100 AND typeof(quantity)='integer'), unit_price INTEGER NOT NULL CHECK(unit_price>=0 AND typeof(unit_price)='integer'),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','preparing','ready','served')),
 FOREIGN KEY(order_id,branch_id) REFERENCES erp_pos_orders(id,branch_id), FOREIGN KEY(menu_id,branch_id) REFERENCES erp_pos_menu(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_pos_payments(
 id TEXT PRIMARY KEY, order_id TEXT UNIQUE NOT NULL, branch_id TEXT NOT NULL, shift_id TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('cash','card','bank')), amount INTEGER NOT NULL CHECK(amount>0), tender INTEGER NOT NULL CHECK(tender>=amount),
 created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(order_id,branch_id) REFERENCES erp_pos_orders(id,branch_id), FOREIGN KEY(shift_id,branch_id) REFERENCES erp_pos_shifts(id,branch_id)
);
CREATE TABLE IF NOT EXISTS erp_finance(
 id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES erp_branches(id), description TEXT NOT NULL CHECK(length(trim(description))>0),
 kind TEXT NOT NULL CHECK(kind IN ('income','expense')), amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'),
 created_by TEXT NOT NULL REFERENCES erp_users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS erp_finance_branch_date ON erp_finance(branch_id,created_at);
CREATE TABLE IF NOT EXISTS erp_audit(
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES erp_users(id), branch_id TEXT NOT NULL REFERENCES erp_branches(id),
 operation TEXT NOT NULL, entity_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Booking overlap and checkout are enforced in the DB, including concurrent writes.
CREATE TRIGGER IF NOT EXISTS erp_booking_insert_guard BEFORE INSERT ON erp_bookings
WHEN NEW.status IN('reserved','occupied')
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM erp_bookings b WHERE b.unit_id=NEW.unit_id AND b.status IN('reserved','occupied') AND b.arrival<NEW.departure AND b.departure>NEW.arrival) OR EXISTS(SELECT 1 FROM erp_calendar_blocks c WHERE c.unit_id=NEW.unit_id AND c.arrival<NEW.departure AND c.departure>NEW.arrival) THEN RAISE(ABORT,'booking overlap') END;
 SELECT CASE WHEN NEW.status='occupied' AND EXISTS(SELECT 1 FROM erp_housekeeping h WHERE h.unit_id=NEW.unit_id AND h.status!='verified') THEN RAISE(ABORT,'room dirty') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_booking_update_guard BEFORE UPDATE ON erp_bookings BEGIN
 SELECT CASE WHEN NEW.branch_id!=OLD.branch_id OR NEW.id!=OLD.id OR NEW.created_by!=OLD.created_by OR OLD.status IN('completed','cancelled') THEN RAISE(ABORT,'booking immutable') END;
 SELECT CASE WHEN NEW.status IN('reserved','occupied') AND (EXISTS(SELECT 1 FROM erp_bookings b WHERE b.id!=OLD.id AND b.unit_id=NEW.unit_id AND b.status IN('reserved','occupied') AND b.arrival<NEW.departure AND b.departure>NEW.arrival) OR EXISTS(SELECT 1 FROM erp_calendar_blocks c WHERE c.unit_id=NEW.unit_id AND c.arrival<NEW.departure AND c.departure>NEW.arrival)) THEN RAISE(ABORT,'booking overlap') END;
 SELECT CASE WHEN NEW.status='occupied' AND (OLD.status!='occupied' OR OLD.unit_id!=NEW.unit_id) AND EXISTS(SELECT 1 FROM erp_housekeeping h WHERE h.unit_id=NEW.unit_id AND h.status!='verified') THEN RAISE(ABORT,'room dirty') END;
 SELECT CASE WHEN NEW.total < COALESCE((SELECT SUM(amount) FROM erp_payments WHERE booking_id=OLD.id),0) THEN RAISE(ABORT,'total below payments') END;
 SELECT CASE WHEN NEW.status='completed' AND (OLD.status!='occupied' OR NEW.total != COALESCE((SELECT SUM(amount) FROM erp_payments WHERE booking_id=OLD.id),0)) THEN RAISE(ABORT,'unsettled checkout') END;
 SELECT CASE WHEN NEW.status='cancelled' AND (OLD.status!='reserved' OR EXISTS(SELECT 1 FROM erp_payments WHERE booking_id=OLD.id)) THEN RAISE(ABORT,'cannot cancel paid or occupied booking') END;
 SELECT CASE WHEN OLD.status='occupied' AND NEW.status='reserved' THEN RAISE(ABORT,'invalid transition') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_booking_dirty AFTER UPDATE ON erp_bookings WHEN OLD.status='occupied' AND (NEW.status='completed' OR OLD.unit_id!=NEW.unit_id)
BEGIN
 INSERT INTO erp_housekeeping(id,branch_id,unit_id,created_by) SELECT lower(hex(randomblob(16))),OLD.branch_id,OLD.unit_id,NEW.created_by WHERE NOT EXISTS(SELECT 1 FROM erp_housekeeping h WHERE h.unit_id=OLD.unit_id AND h.status!='verified');
END;
CREATE TRIGGER IF NOT EXISTS erp_payment_guard BEFORE INSERT ON erp_payments BEGIN
 SELECT CASE WHEN (SELECT status FROM erp_bookings WHERE id=NEW.booking_id) NOT IN('reserved','occupied') OR NEW.amount+COALESCE((SELECT SUM(amount) FROM erp_payments WHERE booking_id=NEW.booking_id),0)>(SELECT total FROM erp_bookings WHERE id=NEW.booking_id) THEN RAISE(ABORT,'invalid payment') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_payment_immutable_update BEFORE UPDATE ON erp_payments BEGIN SELECT RAISE(ABORT,'payment immutable'); END;
CREATE TRIGGER IF NOT EXISTS erp_payment_immutable_delete BEFORE DELETE ON erp_payments BEGIN SELECT RAISE(ABORT,'payment immutable'); END;
CREATE TRIGGER IF NOT EXISTS erp_housekeeping_verify BEFORE UPDATE ON erp_housekeeping WHEN NEW.status='verified'
BEGIN SELECT CASE WHEN OLD.status!='working' OR (SELECT COUNT(*) FROM erp_photo_proofs WHERE job_id=OLD.id)!=9 THEN RAISE(ABORT,'nine distinct proofs required') END; END;
CREATE TRIGGER IF NOT EXISTS erp_stock_movement AFTER INSERT ON erp_stock_moves
BEGIN UPDATE erp_stock SET quantity=quantity+NEW.delta WHERE id=NEW.stock_id AND branch_id=NEW.branch_id; END;
CREATE TRIGGER IF NOT EXISTS erp_stock_immutable_update BEFORE UPDATE ON erp_stock_moves BEGIN SELECT RAISE(ABORT,'stock movement immutable'); END;
CREATE TRIGGER IF NOT EXISTS erp_stock_immutable_delete BEFORE DELETE ON erp_stock_moves BEGIN SELECT RAISE(ABORT,'stock movement immutable'); END;
CREATE INDEX IF NOT EXISTS erp_hk_branch_state ON erp_housekeeping(branch_id,status);
CREATE INDEX IF NOT EXISTS erp_pos_orders_branch_state ON erp_pos_orders(branch_id,status);
CREATE INDEX IF NOT EXISTS erp_pos_lines_orders ON erp_pos_lines(order_id);
CREATE INDEX IF NOT EXISTS erp_attendance_staff_date ON erp_attendance(staff_id,created_at);
CREATE INDEX IF NOT EXISTS erp_audit_branch_date ON erp_audit(branch_id,created_at);

CREATE TRIGGER IF NOT EXISTS erp_calendar_conflict BEFORE INSERT ON erp_calendar_blocks
WHEN EXISTS(SELECT 1 FROM erp_bookings b WHERE b.unit_id=NEW.unit_id AND b.status IN('reserved','occupied') AND b.arrival<NEW.departure AND b.departure>NEW.arrival)
BEGIN SELECT RAISE(ABORT,'calendar conflicts with booking'); END;
CREATE TRIGGER IF NOT EXISTS erp_pos_line_price_guard BEFORE INSERT ON erp_pos_lines BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM erp_pos_orders o WHERE o.id=NEW.order_id AND o.branch_id=NEW.branch_id AND o.status='open') OR NOT EXISTS(SELECT 1 FROM erp_pos_menu m WHERE m.id=NEW.menu_id AND m.branch_id=NEW.branch_id AND m.active=1 AND NEW.unit_price=m.price AND NEW.name_snapshot=m.name) THEN RAISE(ABORT,'invalid order item') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_pos_line_update_guard BEFORE UPDATE ON erp_pos_lines BEGIN
 SELECT CASE WHEN NEW.id!=OLD.id OR NEW.order_id!=OLD.order_id OR NEW.branch_id!=OLD.branch_id OR NEW.menu_id!=OLD.menu_id OR NEW.unit_price!=OLD.unit_price OR NEW.name_snapshot!=OLD.name_snapshot OR (OLD.status!='draft' AND NEW.quantity!=OLD.quantity) OR NOT(NEW.status=OLD.status OR (OLD.status='draft' AND NEW.status='sent') OR (OLD.status='sent' AND NEW.status='preparing') OR (OLD.status='preparing' AND NEW.status='ready') OR (OLD.status='ready' AND NEW.status='served')) THEN RAISE(ABORT,'invalid order line transition') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_pos_payment_guard BEFORE INSERT ON erp_pos_payments BEGIN
 SELECT CASE WHEN (SELECT status FROM erp_pos_orders WHERE id=NEW.order_id)!='open' OR (SELECT closed_at FROM erp_pos_shifts WHERE id=NEW.shift_id) IS NOT NULL OR (SELECT cashier_id FROM erp_pos_shifts WHERE id=NEW.shift_id)!=NEW.created_by OR EXISTS(SELECT 1 FROM erp_pos_lines WHERE order_id=NEW.order_id AND status='draft') OR NEW.amount!=COALESCE((SELECT SUM(quantity*unit_price) FROM erp_pos_lines WHERE order_id=NEW.order_id),0) THEN RAISE(ABORT,'invalid POS settlement') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_pos_payment_settled AFTER INSERT ON erp_pos_payments BEGIN UPDATE erp_pos_orders SET status='paid' WHERE id=NEW.order_id; END;
CREATE TRIGGER IF NOT EXISTS erp_pos_order_state_guard BEFORE UPDATE ON erp_pos_orders BEGIN
 SELECT CASE WHEN OLD.status!='open' OR NEW.branch_id!=OLD.branch_id OR NEW.id!=OLD.id OR (NEW.status='paid' AND NOT EXISTS(SELECT 1 FROM erp_pos_payments p WHERE p.order_id=OLD.id)) THEN RAISE(ABORT,'invalid POS state') END;
END;
CREATE TRIGGER IF NOT EXISTS erp_pos_payment_immutable_update BEFORE UPDATE ON erp_pos_payments BEGIN SELECT RAISE(ABORT,'POS payment immutable'); END;
CREATE TRIGGER IF NOT EXISTS erp_pos_payment_immutable_delete BEFORE DELETE ON erp_pos_payments BEGIN SELECT RAISE(ABORT,'POS payment immutable'); END;
CREATE TRIGGER IF NOT EXISTS erp_attendance_guard BEFORE INSERT ON erp_attendance BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM erp_staff s JOIN erp_worksites w ON w.branch_id=s.branch_id WHERE s.id=NEW.staff_id AND s.account_id=NEW.actor_id AND s.branch_id=NEW.branch_id AND s.active=1 AND NEW.distance_m<=w.radius_m AND NEW.accuracy_m<=max(100,w.radius_m)) OR NOT EXISTS(SELECT 1 FROM erp_attendance_challenges c WHERE c.id=NEW.challenge_id AND c.branch_id=NEW.branch_id AND c.expires_at>unixepoch()) OR NEW.kind=COALESCE((SELECT kind FROM erp_attendance WHERE staff_id=NEW.staff_id ORDER BY rowid DESC LIMIT 1),'out') THEN RAISE(ABORT,'invalid attendance') END;
END;
