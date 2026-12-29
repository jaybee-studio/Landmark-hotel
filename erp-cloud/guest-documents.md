# Protected guest-document intake and archive (staged, not deployed)

This feature is for the authenticated staff ERP, **not the public demo, GitHub Pages, guest ordering portal, or a shared staff account**.

## Workflow

- Choose Mongolian citizen ID or foreign passport and one or two JPG/PNG/WebP images (front/back).
- The device decodes and re-encodes images (removes original file metadata) and uses local Tesseract JS with Mongolian and English language data to suggest printed fields. It detects checksum-valid TD3 passport MRZ lines; issuing state or birthplace is **not** treated as citizenship or residence. Address/city remain blank if absent/unreadable (most passports do not print residence addresses). It is not document-authenticity verification; OCR may be wrong.
- The authorized employee looks at the pictures, edits/checks each field, and confirms the lawful organizational collection/retention basis. The review callback provides only confirmed fields. The archive is only created for an existing, branch-scoped booking. No attachment is written before explicit review.
- The authorized employee can view archived images and reviewed names/address/country with an audit record. Manager alone can delete. The daily retention job removes expired ciphertext; expired records cannot be read even if the job is delayed.
- The archive stores a reduced JPEG copy (not byte-for-byte original), only selected fields and images encrypted at application level. Raw OCR text, browser localStorage/IndexedDB, logs, public repo, external OCR provider and public asset cache are not used. Source photos never included in the repository. Images are not transmitted by OCR; only explicitly reviewed images are sent to the protected same-origin archive endpoint.

## Integrate with the protected booking form

```js
import {mountGuestDocuments} from './guest-documents-ui.mjs';
const docs = await mountGuestDocuments(container, {
  branch, bookingId: existingBookingId || null, role: authenticatedSession.role,
  onReviewed(fields) {
    guestNameInput.value = [fields.surname, fields.patronymic, fields.givenName].filter(Boolean).join(' ');
  }
});
// Only after protected booking create returns success and the actual ID:
if (docs.hasReviewed()) await docs.archive(confirmedBookingId);
// Distinguish a saved booking from a failed archive; retry the archive with the same booking ID.
// Destroy on navigating / branch switch / lock/logout, never keep sensitive draft in background:
await docs.destroy();
```

The review callback alone must not save a booking or upload a photograph. The existing booking table stores display name/phone; the additional reviewed fields reside inside encrypted archive payload. For already existing bookings the panel has an explicit archive button and lists existing archive entries. This module verifies readiness via `GET /api/erp/guest-documents?branch=hotel&status=1` and does not expose upload UI until authorized and configured. It is safe to omit in the public demo.

Serve `guest-documents-ui.mjs` and `guest-document-parser.mjs` as JavaScript, with staff HTML, on the **same authenticated origin** as the ERP API. Build assets into a dedicated static bundle, never inside a public visitor page:
```bash
python3 erp-cloud/install-ocr-assets.py /path/to/staff-assets/ocr
```
The installer pins and SHA-512 verifies Tesseract.js 6.0.1 (Apache-2.0), Tesseract.js core 6.0.0, and mon/eng tessdata NPM packages 1.0.0 (package metadata MIT, upstream traineddata licensing accompanies the model source) from the public npm registry. No runtime external script or image transfer. Serve JavaScript with correct MIME, wasm as application/wasm, and .traineddata.gz as binary without automatically decompressing it. Keep the license notices. CSP must allow same-origin scripts/worker/fetch and WebAssembly (`wasm-unsafe-eval`), and blob URLs for the in-session document view; **do not allow third-party script/connect or analytics on this staff origin**. Never add a CDN fallback. The OCR engine is not in the repo; install assets before deployment.

## Server rollout (requires owner/organization approval)

1. Confirm documented privacy notice and lawful basis for full ID/passport copy, read roles, retention, deletion requests, jurisdiction/cloud provider, and staff audit/backup procedures. If only the booking data is necessary, do not collect a copy. Do not infer customer authorization from an upload. No legal advice or policy duration implied.
2. Apply additive `guest-documents.sql` to an authorized staging D1 first (after base schema); no live guest data in test. Deploy bundled Worker with the guest-documents import and existing JS modules. Existing Access JWT issuer/audience + active staff identity required; only same-branch hotel reception/resort and manager can access. No shared keys on client.
3. Configure a cryptographically random **32 byte** secret, standard base64 (44 characters); `GUEST_DOC_AES_KEY` in Cloudflare Secret only, no repo, client, screenshots, logs or chat. `GUEST_DOC_KEY_VERSION` is a non-secret version label (e.g. v1); use persistent strong key and secure key escrow. Changing the key without controlled migration makes prior records unreadable. Do not overwrite it casually.
4. Set `GUEST_DOC_RETENTION_DAYS` to the organization's approved number of days (1–3650); bind validated daily Cron to the Worker scheduled handler, set `GUEST_DOC_PURGE_ENABLED=1`; only once actual scheduled cleanup is tested, set `GUEST_DOCS_ENABLED=1`. Unconfigured/missing schema/key/Access fails closed. Test expiry and physical removal in staging first.
5. Apply actual data residency/transfer and security requirements; inspect D1 and Worker telemetry to ensure request/response bodies are never logged. Lock down provider dashboard/export/backups; no broad access. Use a separate synthetic preview DB and no production data in QA.
6. Test two staff devices, image readability for both document types, correct field parsing, duplicate prevention, checkout, access denial, audit lookup, manager delete, and owner-approved retention Cron. No real identity images for initial tests.

## Capacity and deletion caveat

Cloudflare D1 Free limit: 500 MB per database, 2 MB per row. Each document has max 450,000 bytes **combined JPEG photos**, then base64 + AES-GCM + base64 overhead (~800 KB at max). To protect the existing operational DB, intake stops at 400 archived documents (and 12 active entries per booking), with no automatic early eviction. This is a bounded pilot, not indefinite free production archive for a busy hotel. Monitor remaining DB size, and use hotel-controlled encrypted storage with an approved data retention/backup plan if longer/larger volume is needed. Do not silently pay or add services. D1 Free Time Travel recovery can retain **encrypted backup ciphertext** for 7 days after active row deletion, so the organization must account for backup retention. Audit metadata retains identifiers, not document content; operator must define audit retention and control access. See https://developers.cloudflare.com/d1/platform/limits/ and https://developers.cloudflare.com/d1/reference/time-travel/.

## Tests

`node erp-cloud/guest-documents.test.mjs` (Node 24 in-memory SQLite) checks synthetic printed-name fields, standard synthetic ICAO checksum example, bad MRZ, empty unknown fields, branch/role/CSRF gates, required review, archive encryption/integrity, metadata-only listing, delete restriction, audit entries and expiry purge. No actual passport/ID was processed or sent anywhere. Browser OCR and actual Access-protected path require the staged engine and real deployment validation.
