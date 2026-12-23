# Landmark ERP — isolated staff backend (staged, not deployed)

This directory is a new staff-only backend foundation. The existing public GitHub Pages demo and guest restaurant order/service Worker are deliberately untouched. **Do not enter real guest or employee data in the public demo.**

## Data plane

- Isolated D1 database: `landmark-erp-db`, Cloudflare, Asia Pacific placement hint (not a Mongolia-only residency guarantee). The account Free dashboard showed 2/10 databases, 5 million reads/day, 100,000 writes/day and 5 GB storage hard limits before creating this third database. No paid plan change.
- `schema.sql` defines 22 normalized tables, 3 non-sensitive branch labels, foreign keys, indexes and DB constraints. It includes booking/payment/housekeeping, OTA blocks, stock and movement history, HR/staff, POS and shift, finance, attendance, role memberships and audit. It inserts no staff, rooms, guests, passwords, sessions, rates, payments or transactions.
- Booking overlap, check-out before settlement, moving a guest out of an occupied room, nine distinct proof references, stock underflow and POS payment mismatch are DB-level guards, not only UI checks.
- Housekeeping photos need a private object store with verified image bytes and ACL. DB photo references alone do not validate physical cleaning. Attendance requires physical-site enrollment, expiring one-use QR, verified coordinates and device attestation if required. Never claim browser GPS proves physical presence. These write endpoints intentionally fail closed until verified.
- Finance is an operational ledger, not certified accounting, VAT/eBarimt, real card settlement, payroll-tax computation or bank integration. Payments here are records of separately received payments, not actual transfers.

## Staff authentication

Use a new internal ERP Worker with same-origin staff UI behind Cloudflare Access (One-time PIN or existing corporate identity provider; verify actual plan and user count). The API validates RS256 signature against the configured Access team's public keys, issuer, application audience, expiry and subject, then checks a server-side active enrollment for that exact Access subject and email. Unknown or inactive accounts fail closed; there is no default role, user-controlled role header, bypass or fake password.

Set `ACCESS_ISSUER` and `ACCESS_AUD` from a new Access application and bind the isolated D1 as `DB`. Provision the real owner/manager using verified Access subject + exact email via a separately authorized, administrator-only enrollment flow. Only then onboard individually verified staff by one of: manager, reception (hotel), housekeeping (hotel/resort), restaurant (restaurant), resort (resort). No user has been provisioned. Do not add client-side service keys/tokens. For staff identity changes, revoke membership in `erp_users` and Access sessions. Auth and D1 must be tested on actual devices before enabling production.

The worker supports authentication/session, per-module read with explicit branch authorization, manager-only room/stock/staff/finance operations, reception/resort create/check-in/check-out/extend/move/cancel/payment, housekeeping start, OTA block creation, POS shift/order/line transition/payment/close, auditable writes, and manager finance summaries. Production needs a dedicated authenticated UI and all required module-specific read/detail endpoints; the public demo is not connected. The current API does not yet provide private photo upload, physical attendance enrollment/record, automated OTA provider sync, device binding, or full POS catalog management. Those features remain gated. Do **not** switch live staff UI to this service until end-to-end acceptance and owner identity enrollment complete.

## Tests

```bash
node --version # Node 24, uses built-in node:sqlite
node erp-cloud/schema.test.cjs
node erp-cloud/worker.test.cjs
```

The tests execute in memory with synthetic identities/records only: database overlap/branch constraints, unpaid checkout, housekeeping proof gate, stock underflow, POS settlement, QR replay/geofence table guards; signed RSA test tokens, tampered/expired/wrong-issuer/wrong-audience token, inactive account, module and branch denial, cross-origin mutation, authorized guest workflow and finance result. No Cloudflare authentication session or real-device checkout was tested. The isolated schema should be installed only into `landmark-erp-db`, not the existing restaurant or Dursamj databases.

## Deployment prerequisites

1. Confirm the organization's authorization to store guest/staff data outside Mongolia; confirm actual placement and retention, access logs, privacy notice, staff roles, credential provisioning and backups.
2. Apply this schema to the empty isolated D1, verify all tables and zero personal records. Disable public Data API-style access (no client-side direct D1 credential).
3. Create a new Worker on the proven free plan and protect production and previews with a separate Access application. Verify issuer/audience and real manager MFA/OTP. Never change the existing restaurant worker or token.
4. Build the staff UI adapter using same-origin API; display explicit demo/production environments. No localStorage guest/staff records in production.
5. Add necessary privacy-preserving photo upload and attendance device/site verification. Migrate only business-approved room types/rates/catalog and real data through reviewed mapping, without copying demo fixtures. Validate two actual devices and branch denial; test shift reconciliation, check-in and settlement, backups/restore and denial/expiry behavior.
6. Separately approve live payment and third-party integrations. Orbita and SharePoint are intentionally excluded.

Official references: [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 location](https://developers.cloudflare.com/d1/configuration/data-location/), [Cloudflare Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).
