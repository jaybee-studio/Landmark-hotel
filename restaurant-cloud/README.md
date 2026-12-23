# Landmark restaurant service API (prepared, not deployed)

Isolated waiter / bill request backend. Intended for a dedicated free Cloudflare Worker and D1 database. It does not touch Namuun or any other project. The guest food catalogue, orders, and payments remain as before; this backend is only for service requests.

## Setup
- Create a dedicated D1 database on a verified Workers Free plan, and run `schema.sql` once.
- Create a dedicated Worker with `worker.mjs`, bind only that database as `DB`.
- Set two independently generated, high-entropy secrets: `POS_TOKEN` and `TABLE_MASTER` (at least 32 characters, 32 random bytes recommended). Never commit, log, or place these in public client code.
- The allowed frontend origin defaults to `https://jaybee-studio.github.io`. The backend requires a protected per-table token for guest service requests and the independent staff token for staff-only operations. Per-table tokens are derived by the backend and returned only to a verified POS token holder.
- Guest QR codes should carry the table token in the URL fragment, not in the query string. Do not add tokens to the public source repository; print only on the physical tables. Rotating TABLE_MASTER invalidates previously printed protected QR codes.
- All calls are POST /api/service. Guest actions: guest-list, guest-request. Staff actions: staff-list, staff-tables, staff-update. The staff token is passed as a Bearer authorization header.
- No personal data, food orders, payment records, or payment credentials are accepted.
- No subscription change or production deployment is made by this repository content. The service should be deployed only after confirming the account is free, adding the isolated database and secrets, connecting the UI, and testing from separate clients. Free limits can stop service until reset; do not upgrade without explicit approval.

## Test
Run `node restaurant-cloud/test.mjs` with Node 24. This uses an in-memory SQLite adapter to test the Worker API contract; it does not replace a remote integration test.
