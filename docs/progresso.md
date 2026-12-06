# Progress and decisions

Agent notes, terse. History of what was done lives in git, issues and PRs; rules live in `CLAUDE.md` and the spec. Keep here only open items and decisions not written anywhere else. Delete items once done.

## Tooling gaps

- `src/domain/` is legacy (Portuguese names, 2 spaces); migrate into `src/modules/` when touched.

## Open items

- Media: BE-61 rechecks real `bytes`/`duration` of review media (as `validateStoredImage` does) and adds the `REVIEW` scope and videos. Orphans (signed never registered, failed destroy) → BE-88. No photo cap on unit/room type galleries; add abuse cap if Cloudinary quota suffers. Public room page shows room type photos via BE-15 (#76).
- Schema part 3: doc 25 §15 onwards (§21-23 done in DB-14, DB-15, DB-16).
- DB-13 must add the FK `reservation_room.promotion_id → promotion(id)` `RESTRICT` (column and index exist since DB-06).
- Rooms: extend `roomRepository.hasHistory` and `roomTypeRepository.hasRoomReferences` with reservations (price periods and blocks already count in `hasHistory`); warn on future reservations when deactivating (RN012); block type change with future reservations; deactivating a unit or type does not touch its rooms. Block writes do not invalidate an availability cache yet (BE-24).
- Public catalog: `rating` is a fixed `{ average: null, count: 0 }` until BE-60 adds reviews; `PUBLIC_HOTEL_FIELDS` in `hotel-repository.js` is the manager select (has CNPJ), not the public one.
- `hotelEvents.publish` and `passwordResetService` publisher are no-ops until RabbitMQ/e-mail (BE-80, BE-83).
- `HotelService.submitForReview`: require an active unit with coordinates (after geocoding) and at least one hotel photo.
- Geocoding runs synchronously in unit create/update (up to ~7 s); move it to a job with RabbitMQ (BE-80) and retry units left without coordinates. Search and maps skip units without them. Deploy must set `NOMINATIM_USER_AGENT` (contact per Nominatim policy), else geocoding answers 503.
- Units: deactivated unit is still editable in the API (the manager screen shows it read-only; decide the API rule); block overbooking change and deactivation with active reservations.
- Audit log: query API and screen (doc 14, route not in doc 10), `result = FAILURE` for denied attempts, DB-level immutability (GRANT, triggers).
- Prisma 8 drops `prisma.$transaction`; only `src/lib/transaction.js` and the seed use it.
- Health: QA-16 lists `/api/health*` as `public` in `route-access.table.js`; BE-80 adds the RabbitMQ probe. Redis client has no `reconnectStrategy` (logs every retry).
- Pagination for `GET /api/admin/hotels` (capped 100) and `GET /api/hotels`.
- Hotel `is_active`: no route changes it, queries ignore it.
- Login rate limit trusts `x-forwarded-for` (proxy must overwrite it); no atomic check-and-increment; Auth.js form callback returns redirect `code=rate_limited`, not 429.
- Password reset does not revoke open JWTs (`password_changed_at` would); expired tokens never deleted.
- Auth.js `pages.signIn` → `/login`; guards redirect without `callbackUrl`.
- Add `global-error.jsx`.
- Product questions: RN120 blocks any edit of a published hotel (also amenities, acceptances, policies); can a MANAGER book as customer (unique CPF, one role); require `currentPassword` for e-mail change; admin moderation of manager amenities.
- Admin user management: use `auditLogger.recordAdminAction`, add `USER` to `AUDIT_ENTITY_TYPES`.
- Cancellation and change: `REFUND_REQUESTED` and `RESERVATION_CHANGED` go to the no-op publisher; BE-93 (after DB-08/DB-09) must create the `REFUND` rows, also for items cancelled before it (change refunds use the same event) (`reservation_room.cancelled_at` with no refund row, refundable per the event rule). A customer can still cancel after the check-in time passed (no refund); decide whether to refuse once the stay started. Manager cancellation does not notify the customer yet (RN040, BE-83).
- Overbooking: hold creation does not check the commercial limit (the reservation refuses later); the admin alert (RN051, RF069) only publishes the event to the no-op publisher until BE-80/BE-83, no dashboard yet (RF105).
- Reservation status: `cancel-room` and `PATCH` still check statuses by hand (`CANCELLABLE_ROOM_STATUSES`), not through `reservation-status-machine.js`; no screen for no-show/complete yet.
- Availability: RN072 (room back 1 h after a cancellation) can now use `RESERVATION_ROOM.cancelled_at`; block creation must lock the rooms like `assertRoomsAvailable`; the Redis hold key (doc 11) is not read, only the MySQL hold.

## Decisions log

One line per decision not recorded in the spec or `CLAUDE.md`: date, decision, why.

- 2026-10-04: Prettier owns formatting, ESLint only code rules; `@next/eslint-plugin-next` directly (`eslint-config-next` pulls `typescript`, DT002). Prettier ignores `*.md`, `package.json`, `src/domain/`.
- 2026-10-11: `.gitattributes` forces LF so Prettier passes on Windows.
- 2026-10-11: code-review-graph MCP adopted; `.code-review-graph/` and `.mcp.json` git-ignored.
- 2026-10-11: Prisma 7.10 with `@prisma/adapter-mariadb`; `prisma.config.mjs` loads `.env` via `process.loadEnvFile` (no dotenv); client generated to `src/generated/prisma` by `postinstall`.
- 2026-10-11: Auth.js v5 beta pinned exact; custom login/logout routes skip Auth.js CSRF, mitigated by JSON-only bodies and `SameSite=Lax`; route rejects `X-Auth-Return-Redirect`.
- 2026-10-11: Unexpected errors log only `name`/`code` (Prisma messages can echo query args).
- 2026-10-11: `next build` needs no `AUTH_SECRET`, so CI has no secret.
- 2026-10-12: Request IP/User-Agent from headers are informative only (forgeable).
- 2026-10-13: Room price lives in `ROOM_PRICE_HISTORY` (`valid_until` null = current), no price column on `ROOM`; a room has history with any price row or more than one type-history row.
- 2026-10-14: MySQL checks are scripts (`db:check`, `smoke`), not Vitest.
- 2026-10-14: Component tests use a separate Vitest project by folder (DT012 forbids the per-file environment comment).
- 2026-10-14: Integration Redis isolated by logical DB index, not key prefix; `resetDatabase` uses `DELETE` in FK order, not `TRUNCATE`.
- 2026-11-21: npm audit allowlist empty (`deepmerge-ts`, `mysql2` no longer reported); `effect` advisory GHSA-7589-6fvf-x4pw (prisma CLI only) fixed by `overrides` `@prisma/config > effect 3.22.5`, drop it when Prisma bumps `effect`. Lockfile is written by npm 11 (npm 10 strips `libc` fields).
- 2026-10-15: pino without `pino-pretty`/worker; redaction done by the wrapper (pino paths allow one wildcard level).
- 2026-10-15: `integration` job keeps an explicit `migrate deploy` step and stays out of the ruleset (team decision).
- 2026-11-09: Coverage thresholds = baseline minus 2, only go up.
- 2026-11-09: `ConfirmDialog` is a custom `role="dialog"` (jsdom has no `showModal`).
- 2026-11-09: e2e users are fixed fake low-entropy accounts, port 3100.
- 2026-11-11: Demo seed writes through Prisma (services cannot create `PUBLISHED` hotels); reruns only create what is missing.
- 2026-11-11: Gallery core shared by hotel, unit and room type. Unit and room type have no photo cap; room type gallery has no cover and refuses writes on an inactive type (`ROOM_TYPE_INACTIVE`), unlike the unit (team decision, BE-13).
- 2026-11-11: Agent docs (`CLAUDE.md`, this file, the issue-cycle skill) are written only for the agent: terse, essentials only. Tests run only in CI on the PR.
- 2026-11-11: BE-14 has no `/api/room-types/:id/price-periods` despite the issue: doc 25 says a period always targets a room.
- 2026-11-11: Acceptances/policies screen (FE-13): UI only toggles `is_system` policies (no text edit), though `PATCH /api/policies/:id` still allows it; server `VALIDATION_ERROR` has no field path, so the screens show it as a form error.
- 2026-11-11: BE-21: unit address is replaced and re-geocoded only when a location field changes (complement alone keeps coordinates), so the edit form does not wipe a manual marker correction. Marker range = Brazil bounding box with oceanic islands (lat -33.76..5.28, lng -74..-28.84, https://pt.wikipedia.org/wiki/Pontos_extremos_do_Brasil).
- 2026-11-11: FE-15: unit map lives on the unit edit page; Leaflet loaded with `next/dynamic` `ssr: false`, OSM tiles, `divIcon` marker (no Leaflet PNGs), attribution also as visible text below the map. Pages pass units through `toClientUnit` (Prisma `Decimal` coordinates are not serializable to client components).
- 2026-11-11: FE-18: one `AmenityPicker` for the 4 targets, data loaded on the server (`loadAmenityPickerData`: every page of `GET /api/amenities` plus the current associations, so an amenity of another manager of the hotel shows only when already associated, since `listAvailableTo` lists global + own). Editable under the same rule as the page structure (DRAFT, active unit/type/room); creating an amenity selects it but saving the set stays explicit.
- 2026-11-11: FE-19: one `MediaGallery` for hotel, unit and room type (`GALLERY_TARGETS`); upload by `XMLHttpRequest` (fetch has no upload progress), files one at a time, reorder by up/down buttons (no drag-and-drop dependency), `alt` generic ("Foto N do hotel", no column). A failed registration calls `DELETE /api/media/:id` best effort; the list reloads from `GET .../images` after each write. Images via `next/image` `unoptimized` (no `next.config`).
- 2026-11-11: DB-05: `UNIT_BLOCK`/`ROOM_BLOCK` periods are half-open `DATE` (`start_at` first blocked night, `end_at` first free night, `CHECK (start_at < end_at)`), so the §30 conflict condition serves blocks and reservations in one availability query; doc 25 §13 said neither the type nor the bounds. Migration written by hand (`prisma migrate diff` needs `binaries.prisma.sh`, blocked in the agent sandbox); CI proves it applies.
- 2026-11-11: FE-20: "Preços" screen is a card on the room edit page (periods belong to a room, no type-level periods); editable under `canOperateHotel` + active room; "today" for the read-only check comes from the server in `America/Sao_Paulo`; overlap shown on the start date field; form schema client-side (`price-period-form.js`, server schemas import Prisma `Decimal`).
- 2026-11-11: BE-15: public reads under `/api/public/{hotels,units,rooms}/:id` (team decision, doc 10 had no public route). Only published + active hotel, active unit/type, room active and `AVAILABLE` (`MAINTENANCE`/`UNAVAILABLE` hidden); else 404. Presenters whitelist fields; `effectivePrice` = room price or type default (no period/promotion yet); coordinates as strings.
- 2026-11-26: DB-06: no `UNIQUE(room_id, stay_date)` (cancelled/expired nights stay as history, MySQL has no partial index); the room-night race is closed by the transactional revalidation with a lock in BE-22/BE-40. `promotion_id` without FK until DB-13. Reservation money `DECIMAL(12, 2)` (doc 25 §2), dates `DATE`, CHECKs for non-negative money and the RN111 sums (not the 10% fee, rounded down in the service).
- 2026-11-26: DB-14 follows doc 25 §21, not the issue text: `is_read` (no `readAt`), no channel column (in-app = `NOTIFICATION`, e-mail = `EMAIL_DELIVERY`), `correlationId` belongs to jobs (DB-15). `notification.type` is `VARCHAR(50)` with code constants, since doc 13 events arrive across phases.
- 2026-11-26: FE-32: blocked hotels screen is the `BLOCKED` filter of `/admin/hotels` (doc 18), no new route; only that filter loads the latest `toStatus = BLOCKED` review note (`lastBlockNote`, also in `GET /api/admin/hotels?status=BLOCKED`) and shows `AdminHotelActions` limited to unblock (`allowedActions`); other filters unchanged.
- 2026-11-26: DB-15: `job_execution.id` is the `jobId` (no separate column); `correlation_id` added to doc 25 §22 (doc 24 asks jobs to store or carry it); reference optional and paired, `reference_id` `VARCHAR(255)` for Cloudinary `public_id`; no `updated_at` (doc).
- 2026-11-11: FE-30: `/admin/hotels` opens on `UNDER_REVIEW`; filters are links (`?status=`, `ALL` = no status sent to the API), invalid status/page fall back to the defaults.
- 2026-11-21: FE-31: `/admin/hotels/:id` has no detail API route; the page calls the services as ADMIN (`loadAdminHotelDetail`, every page of units, rooms per unit and room types) and reuses the manager panels and `MediaGallery` with `isEditable={false}`; hotel gallery shown, unit and room type galleries left out. Actions come from `listAvailableActions` in the status machine; reason required (1-1000) for all four, unblock target with no default.
- 2026-12-02: QA-07: e2e checks state with no UI (audit log) through Prisma on the `_test` DB (`e2e/support/database.js`); unique names per run, so reruns need no reset.
- 2026-11-11: DB-16: search tables keyed by `unit_id` as doc 25 §23/§27 (the issue said hotel); `search_id` FKs stay `RESTRICT`, so BE-33 nulls `search_id` in impressions/clicks before pruning history past 10 per user.
- 2026-11-11: FE-30: `/admin/hotels` opens on `UNDER_REVIEW`; filters are links (`?status=`, `ALL` = no status sent to the API), invalid status/page fall back to the defaults; items have no link until FE-31 adds the detail page.
- 2026-12-02: BE-22: an active hold is `RESERVATION_ROOM` `PENDING_PAYMENT` with `reservation.hold_expires_at > now` (MySQL, never Redis); a room is unavailable when not `AVAILABLE`, inactive or of an inactive type. `GET /api/availability` is public; RN020 (1 h notice) is left to checkout. `assertRoomsAvailable` locks rooms by id order (`FOR UPDATE`) and takes `excludeReservationId` for the caller's own hold.
- 2026-12-02: BE-30: search card per unit (metrics, DB-16 and the map are per unit); party rule = at least `rooms` public (free) rooms whose largest `rooms` capacities sum to `adults + children`; capacity and pagination applied in memory over one candidate query (BE-33 adds cache); without dates no availability filter. Card price = total stay price of the cheapest free room (team decision), via `pricingService` after BE-40 merges; no price without dates.
- 2026-12-06: BE-48: reservation statuses in `reservation-status-machine.js` (no `EXPIRED`: expiration becomes `CANCELLED`, doc 25 §14); no-show and completion apply to the whole reservation, MANAGER only, from the unit check-in/check-out time, no event.
- 2026-12-03: QA-28: CSP is `Report-Only` (no report endpoint: violations only in the browser console) with `'unsafe-inline'` scripts/styles; enforce later with a nonce from `proxy.js` (doc 15). Stripe origins already allowed for FE-50.
- 2026-12-02: BE-23: block over a confirmed or held reservation = 409, future reservations outside it = `warnings` (RN012 vs issue, team decision); `DELETE /api/blocks/:id` deletes a future block, ends a started one today, refuses a finished one (`BLOCK_PAST`); blocks of the same target never overlap; block writes lock the hotel and the rooms (same lock as reservation confirmation); room `status` never becomes `BLOCKED`.
- 2026-12-02: DB-07: `GUEST` has no `updated_at` (doc) and no child flag (derived from `birth_date` at check-in); CPF not unique, digits-only CHECK; migration written by hand like DB-05.
- 2026-12-02: BE-41: hold keys per room and night (doc 11 said `{dateRange}`, which lets overlapping ranges coexist), written all-or-nothing by a Lua script; one hold = rooms of one public unit; technical caps 20 rooms and 365 nights (Redis keys = rooms x nights, spec has no limit; confirm with the team); Redis failure = 503 (fail-closed); release of another customer's or an expired hold = 404 `HOLD_NOT_FOUND`; `getActiveHold` (for BE-42) answers `HOLD_EXPIRED` when missing.
- 2026-12-02: BE-40: `pricingService.quoteStay({ roomIds, checkIn, checkOut }, client)` only prices (no route, no availability check, `ROOM_NOT_FOUND` for an unknown room); period bounds inclusive, room price = open `ROOM_PRICE_HISTORY` row at quote time; `basePrice` snapshot = room or type price (never the period); discount clamped to 0..subtotal; promotion hook `applyPromotion({ roomId, stayDates, subtotalAmount })` injected by BE-101.
- 2026-12-05: BE-43: guests validated as a flat list with `roomId` (`guest-schemas.js`, `guest-rules.js`); CPF unique within a reservation, ≥1 guest per room, no adult required, age ≤120, child = age ≤12 at check-in (doc 25 §15).
- 2026-12-05: BE-42: `POST /api/reservations` is idempotent by `reservation.hold_id` (UNIQUE, new column; no idempotency header); a concurrent duplicate that hits `ROOM_NOT_AVAILABLE` or `P2002` returns the existing reservation; `code` = 8 random chars without ambiguous ones (spec had no format); the Redis hold is not released after booking (it expires, MySQL decides); RN020 uses the unit `check_in_time` in `America/Sao_Paulo`.
- 2026-12-06: BE-45: cancellation stored on `reservation_room` (`cancelled_at`, `cancellation_reason`, `cancelled_by_user_id`, new columns, doc 25 §14); `PENDING_PAYMENT` items cancel without refund; reservation totals unchanged after a cancellation; ADMIN cannot cancel (`cancellation-rules.js`); repeat on a cancelled item = 200 with `isAlreadyCancelled`, no event.
- 2026-12-05: BE-44: reservation hotel comes from its rooms (`room.unit.hotel`, no `hotel_id` column); lists return a summary, the detail adds `unit`/`hotel`; hotel list period = overlapping stay; `GET /api/hotels/:id/reservations` is MANAGER only (admin list is a separate screen); issue cited RF099-101 (dashboards) by mistake.
- 2026-12-06: BE-46: `PATCH /api/reservations/:id` changes the same reservation (same `code`): old active items `CANCELLED` ("Alteração da reserva."), new items and header `PENDING_PAYMENT` with a new 15-min `hold_expires_at`, totals = new items; refund requested at change time (doc 12 order), so an unpaid change expires and the customer keeps only the refund; guests-only change marks old `GUEST` rows `replaced_at` (new column, doc 25 §15); CUSTOMER only, same unit, reservation `CONFIRMED`/`PARTIALLY_CANCELLED`; issue error `CHANGE_NOT_ALLOWED` replaced by doc 10 `RESERVATION_CANNOT_BE_CHANGED`.
- 2026-12-06: BE-47: overbooking counted per night (formula in doc 07 under RN050); the unit row is locked first in the create and stay-change transactions (`overbookingService.lockUnit`) so the count sees concurrent commits under REPEATABLE READ; the stay change reads its unit before the transaction; `OVERBOOKING_LIMIT_REACHED` goes to the no-op reservation publisher.
