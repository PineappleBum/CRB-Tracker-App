# CRB Draft Tracker — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Single-Owner Write Control**: Only the verified league admin (`RichardsCJ@gmail.com` / `richardscj@gmail.com` with `email_verified == true`, or an existing UID in `/admins/{uid}`) may create, update, or delete `/gameweeks/{gwId}` documents. All other users (authenticated or unauthenticated) have read-only access to public `2627` gameweek records.
2. **No Self-Promotion**: Client writes to `/admins/{adminUid}` are unconditionally forbidden (`allow write: if false`).
3. **Strict Document Shape & Bounds**: Every `/gameweeks/{gwId}` document must have exact keys `['seasonId', 'gw', 'scores', 'visibility', 'updatedBy', 'createdAt', 'updatedAt']`, `seasonId == '2627'`, `gw` integer in `1..38`, `scores` list of exactly 8 integers in `0..300`, `visibility == 'public'`, `updatedBy == request.auth.uid`, and server timestamps (`request.time`).
4. **Immutable Core Identifiers**: On update, `seasonId`, `gw`, `visibility`, and `createdAt` cannot be modified; only `['scores', 'updatedBy', 'updatedAt']` may change.
5. **Path Variable Hardening**: `gwId` must match `^2627_gw_([1-9]|[12][0-9]|3[0-8])$` and pass `isValidId(gwId)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Anonymous client attempts to create `/gameweeks/2627_gw_17`.
2. **Non-Admin Authenticated Create**: Random signed-in Google user (`other@gmail.com`, `email_verified: true`) tries to create `/gameweeks/2627_gw_17`.
3. **Unverified Email Spoofing**: Token has `email: "richardscj@gmail.com"` but `email_verified: false`.
4. **Self-Promotion to Admin**: User attempts `setDoc(/admins/{theirUid}, { role: "admin" })`.
5. **Shadow Field Injection**: Admin sends valid gameweek payload plus ghost key `{ isOverride: true }`.
6. **Value Poisoning (Non-Int Score)**: Admin sends `scores: [50, "99", 40, 40, 40, 40, 40, 40]`.
7. **Out-of-Bounds Score / Array Length**: Admin sends 9 scores or a score of `9999` or `-5`.
8. **ID Poisoning**: Admin attempts to write `/gameweeks/invalid_id_with_1500_chars...` or `/gameweeks/2526_gw_1`.
9. **Client Timestamp Forgery**: Admin sends a forged past `createdAt` or `updatedAt` instead of `request.time`.
10. **Immutable Field Tampering**: Admin updates `/gameweeks/2627_gw_17` and attempts to change `createdAt` or `gw`.
11. **Identity Spoofing**: Admin sets `updatedBy` to a different UID than `request.auth.uid`.
12. **Unscoped List Scraping**: Client queries `/gameweeks` without filtering `visibility == 'public'` and `seasonId == '2627'` (or queries `/admins` collection).

## 3. Champions League Collection (`/championsLeagues/{seasonId}`) Invariants
- Public read (`get`/`list` where `visibility == 'public'`), verified admin-only `create`, `update`, and `delete`.
- Strict schema blueprint (`isValidChampionsLeague`): exact keys `['seasonId', 'startGw', 'groupGws', 'sfGws', 'finalGw', 'teams', 'fixturesCsv', 'koTieBreakers', 'visibility', 'updatedBy', 'createdAt', 'updatedAt']`, bounded 7-GW list (`1..38`), 2-GW SF list (`1..38`), 1-GW Final (`1..38`), 8 bounded team strings (`1..60`), exact 111-char round-robin `fixturesCsv` regex, 3-int `koTieBreakers` (`0..2`), immutable `seasonId`/`visibility`/`createdAt`, and strict `request.time` timestamps.

