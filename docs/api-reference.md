# PCI-DSS Scanner API reference

Every route, table, setting and error of PCI-DSS Scanner. For orientation, see the [README](README.md).

URL of every route: `<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api<path>`. The platform mounts the routes at `/api` followed directly by the path listed in `openapi.yaml`. Every route takes `Authorization: Bearer <operator-token>` and the role `PROJECT_ADMIN`. A route answers `409 EXTENSION_NOT_ENABLED` until the extension is enabled in the project, and `405 METHOD_NOT_ALLOWED` for a method the path does not serve.

An error answer is `{ "error": { "code", "message" } }`.

## Contents

1. [Functions](#1-functions)
2. [Routes](#2-routes)
3. [Tables](#3-tables)
4. [Schedules](#4-schedules)
5. [Settings](#5-settings)
6. [Events the extension writes](#6-events-the-extension-writes)
7. [Errors](#7-errors)

## 1. Functions

One function, `host`, receives every route request. It also serves three lifecycle calls from the platform: `enable` and `configure` (validate the settings, apply them and save them) and `purge` (clears the install state and the saved settings; it deletes no other rows). Install state is held in memory: after a restart it is rebuilt from the saved settings, and the daily scan and package counters start at zero.

## 2. Routes

### `GET /settings` and `PUT /settings`

Handle methods: `settings.get` (`GET`), `settings.update` (`PUT`)

`GET` returns the settings in force. `PUT` replaces the settings with the body: a setting not in the body returns to its default. Both answer the eight resolved settings (section 5). The body is validated as at enable: `pci_dss_version`, every `requirement_scope` id, every `cardholder_data_fields` entry and `audit_window_days`. A body that fails changes nothing. Numbers outside the ranges in section 5 are not refused by the route; the Console page refuses them.

**Errors**: `400 INVALID_REQUEST_BODY` (the body is not a JSON object); `400 PCI_DSS_SCANNER_VERSION_UNSUPPORTED`, `PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID`, `PCI_DSS_SCANNER_INVALID_CARDHOLDER_FIELD`, `PCI_DSS_SCANNER_INVALID_AUDIT_WINDOW`.

**Example**: `snippets/illustrative/update-settings.ts` (SDK), then `snippets/illustrative/update-settings.sh` (curl)

### `POST /scan/run`

Handle method: `scans.run`

Runs one scan. It reads the project audit log first (as `POST /audit/sync`), then scores each requested group and stores the run, the sub-control results and the gaps.

| | |
|---|---|
| Called by | operator, the Console **Run scan** button |
| Needs | `PROJECT_ADMIN` |
| Idempotent | no (each call is a new run and uses one of `max_scans_per_day`, counted before the scan starts) |
| Limits | `max_scans_per_day` a UTC day |

**Input**: an optional JSON object.

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `requirement_ids` | array of string | no | `requirement_scope` | Each `1` to `12`. |
| `force_refresh` | boolean | no | | Accepted and ignored: every scan reads again. |

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `run.run_id` | string | `run_<time>_<random>`. |
| `run.triggered_by` | string | `api-call`. |
| `run.started_at`, `run.completed_at` | ISO 8601 timestamp | |
| `run.requirement_scores` | object | Requirement id to integer 0 to 100. |
| `run.control_results` | array of object | `requirement_id`, `sub_control_id`, `outcome` (`pass`, `partial`, `fail`), `evidence_ref` (counts and reasons, never field values). |
| `run.gaps` | array of object | A group scoring below `score_gap_threshold_pct`: `requirement_id`, `sub_control_id` (the worst sub-control), `current_score`, `threshold_score`, `severity`, `recommendation`. |

Sub-control outcomes, by group. The groups not listed always score `partial` (`manual-attestation-pending`).

| Group | Sub-control | Outcome |
|---|---|---|
| 3 | `3.kibo-enclave-coverage` | `pass` when every declared field is on the protected-columns list; `fail` naming up to 10 that are not; `partial` with no field declared. |
| 4, 7, 8 | `4.tls-config`, `7.rbac-completeness`, `8.mfa-enforcement` | Always `partial`, not assessed. |
| 10 | `10.audit-log-present` | `pass` when the platform log holds events in the window and the window is fully read; `fail` when it is fully read and holds none; `partial` when not fully read. |
| 10 | `10.audit-event-elements` | `pass` only when each platform event carries actor, action, time, outcome, origin and resource; usually `partial`, with the percentage per element. |
| 10 | `10.audit-cardholder-access` | `pass` with at least one platform event on a declared field or its collection; otherwise `partial`. Needs declared fields. |
| 10 | `10.audit-daily-coverage` | `pass` when every complete UTC day has an event; `partial` with gap days listed; `fail` when a fully read window has no event. |
| 10 | `10.audit-tamper-protection`, `10.audit-log-review`, `10.audit-retention`, `10.audit-time-sync` | Always `partial`, not assessed. |
| 12 | `12.policy-documentation` | `pass` with at least one document tagged `pci_policy_tag`; `fail` with none. |

A group's score is the mean of its sub-controls (`pass` 1, `partial` 0.5, `fail` 0) times 100, rounded. Severity: score 0 is `critical`; otherwise by the shortfall under the threshold, 40 or more `critical`, 25 or more `high`, 10 or more `medium`, else `low`. Reported events never change an outcome.

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID` | 400 | An id in `requirement_ids` is not `1` to `12`. | Fix the id. |
| `PCI_DSS_SCANNER_MAX_SCANS_EXCEEDED` | 429 | The daily ceiling is reached. | After 00:00 UTC. |
| `PCI_DSS_SCANNER_SUBSTRATE_READ_FAILED` | 503 | A read failed mid-scan. Nothing is stored. | Run it again. |

**Example**: `snippets/illustrative/run-scan.ts` (SDK), then `snippets/illustrative/run-scan.sh` (curl)

### `GET /scan/report`

Handle method: `scans.report`

Returns the stored report of one run, or of the latest run. It reads the extension's tables and runs no scan.

| | |
|---|---|
| Called by | operator, the Console |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (read only) |
| Limits | 500 sub-control results read for the run |

**Input** (query): `run_id` (string, optional, 1 to 128 characters of letters, digits and `_ . : -`; the latest run when absent).

**Output** (`200`): `report`, which is `null` when the project has no run and no `run_id` was given, else `run_id`, `triggered_by`, `started_at`, `completed_at`, `requirement_scores` and `controls` (each `requirement_id`, `sub_control_id`, `outcome`, `evidence_ref`).

**Errors**: `400 INVALID_REQUEST_BODY` (malformed `run_id`); `404 RUN_NOT_FOUND` (no run has that id).

**Example**: `snippets/illustrative/get-scan-report.ts` (SDK), then `snippets/illustrative/get-scan-report.sh` (curl)

### `GET /findings`

Handle method: `gaps.list`

Lists the gap rows, optionally filtered.

| | |
|---|---|
| Called by | operator, the Console gap tracker |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (read only) |
| Limits | none set by the extension; no paging parameter |

**Input** (query): `severity` (`low`, `medium`, `high` or `critical`) and `requirement_id` (`1` to `12`), both optional.

**Output** (`200`): `gaps`, the rows of `pci_dss_gaps` (section 3). One row exists per gap per scan run; `stripe_signal_ref` is always `null`.

**Errors**: `400 PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID` (an unknown severity or requirement id).

**Example**: `snippets/illustrative/list-findings.ts` (SDK), then `snippets/illustrative/list-findings.sh` (curl)

### `POST /gaps/assign`

Handle method: `gaps.assign`

Writes an owner and a target date for a gap to the remediation tracker. It needs no approval and does not check that the gap exists.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (key: `gap_id`; a second call replaces the first assignment) |
| Limits | none |

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `gap_id` | string | yes | Non-empty. |
| `owner` | string | yes | Non-empty. |
| `target_date` | string | yes | Non-empty; stored as text. |
| `notes` | string | no | |

**Output** (`200`): `assigned` (`true`).

**Errors**: `400 INVALID_REQUEST_BODY` (a field missing or of the wrong type).

**Example**: `snippets/illustrative/assign-gap.ts` (SDK), then `snippets/illustrative/assign-gap.sh` (curl)

### `POST /qsa/package/generate`

Handle method: `qsaPackages.generate`

Builds a QSA evidence package for a period and returns it. It does not store the package. When `delegateToken` is given it also returns the platform-signed bundle and stores only the bundle's digest, size and signer.

| | |
|---|---|
| Called by | operator, the Console **Generate QSA package** button |
| Needs | `PROJECT_ADMIN`; `enable_qsa_package_generation` is `true` |
| Idempotent | no (each call uses one of `max_qsa_packages_per_day`) |
| Limits | `max_qsa_packages_per_day` a UTC day; 2,000 audit records a package |

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `since`, `until` | string | yes | `YYYY-MM-DD`, or an ISO 8601 date-time. A date-only `until` runs to the end of that UTC day. `since` is not after `until`. |
| `delegateToken` | string | no | A compliance-export token. Adds the platform-signed bundle to the response. |

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `package.package_id`, `pci_dss_version`, `since`, `until`, `generated_at` | string | |
| `package.control_results`, `package.gaps` | array of object | Rows evaluated or opened inside the period. |
| `package.audit` | object | `source_labels`, `records_by_source`, `records_truncated` (`true` past 2,000 records) and `records`, each stored audit record with `assurance` `platform_recorded` or `customer_asserted`. |
| `package.integrity_hash` | string | SHA-256 over the canonical JSON of the rest of the package, computed by this extension. It shows the package was not edited after it was built; it is not a platform signature. |
| `platform_bundle_sealed` | boolean | `true` when the platform-signed bundle was fetched; its digest, size and signer are recorded in `pci_platform_bundles`. |
| `platform_bundle` | object | The platform-signed bundle, untouched. Present only when `platform_bundle_sealed` is `true`. It is not kept in the project: save it. |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PCI_DSS_SCANNER_INVALID_PERIOD` | 400 | A date is invalid, or `since` is after `until`. No package is counted. | Fix the period. |
| `PCI_DSS_SCANNER_QSA_PACKAGE_GENERATION_FAILED` | 500 | The setting is `false`; the daily ceiling is reached; serialisation failed; or the platform bundle could not be fetched (nothing is stored then). | Read `message`. |

**Example**: `snippets/illustrative/generate-qsa-package.ts` (SDK), then `snippets/illustrative/generate-qsa-package.sh` (curl)

### `POST /audit/ingest`

Handle method: `auditRecords.ingest`

Stores audit events your application reports, each with `source: reported` (tenant-asserted).

| | |
|---|---|
| Called by | operator token, from your application |
| Needs | `PROJECT_ADMIN` (the route checks the role again; `403 FORBIDDEN` without it) |
| Idempotent | yes (key: `event_id` when given, else a hash of the event's fields; the first record stands) |
| Limits | 100 events and 128 KiB a request; burst of 1,000 events, then 50 a second per install, held in memory |

**Input**: `{ "events": [ ... ] }`, 1 to 100 events, and no other key. An event holds only these fields.

| Field | Type | Required | Notes |
|---|---|---|---|
| `actor_id` | string | yes | 1 to 128 characters of letters, digits and `. _ : -`. |
| `action` | string | yes | Same characters, 1 to 128. |
| `occurred_at` | ISO 8601 timestamp | yes | With `Z` or an offset. At most 5 minutes ahead, not older than 400 days. |
| `event_id` | string | no | As `actor_id`. |
| `actor_type` | string | no | A lower case letter, then up to 31 lower case letters, digits or `_`. |
| `resource_type` | string | no | 1 to 64 characters of letters, digits and `. _ : -`. |
| `resource_id` | string | no | 1 to 200 characters of letters, digits and `. _ : - /`. |
| `outcome` | string | no | `success`, `failure` or `denied`. |
| `origin_ip` | string | no | An IPv4 or IPv6 address. |

Every value is a string. A field name that looks like a card number, CVV, token, key or password is refused whatever it holds. A value that is only digits, spaces and dashes with 13 to 19 digits is refused; so is a 13 to 19 digit run inside text that passes the Luhn check, and a JWT, bearer token, PEM block, provider key prefix or opaque string of 40 or more characters.

**Output** (`200`): `accepted` (integer, newly stored) and `duplicates` (integer, already stored).

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PCI_DSS_SCANNER_AUDIT_INGEST_INVALID` | 400 | The body is not `{ "events": [...] }`, is empty, has more than 100 events, or any event is invalid. One invalid event refuses the whole batch and nothing is stored; the message names the first five events' index, field and rule, never a value. | Fix and send again. |
| `PCI_DSS_SCANNER_AUDIT_INGEST_TOO_LARGE` | 413 | Body over 128 KiB. | Split the batch. |
| `PCI_DSS_SCANNER_AUDIT_INGEST_RATE_LIMITED` | 429 | The rate limit is used up. | Wait and send again. |
| `FORBIDDEN` | 403 | The caller is not a `PROJECT_ADMIN`. | Use an admin token. |

**Example**: `snippets/illustrative/report-audit-events.ts` (SDK), then `snippets/illustrative/report-audit-events.sh` (curl)

### `POST /audit/sync`

Handle method: `auditRecords.sync`

Reads the project audit log for the audit window into the scanner. Only events that touch a declared cardholder-data field or its collection are stored, as `source: platform`; the others are counted by UTC day and not stored, and the extension's own audit reads are skipped. It resumes from the saved cursor.

| | |
|---|---|
| Called by | operator, the Console **Read project audit log** button, and every scan |
| Needs | `PROJECT_ADMIN`; read access to the project audit log |
| Idempotent | yes (an event is stored once) |
| Limits | 15 pages of 200 events a call |

**Input**: none.

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `status.state` | string | `covered` (the window is read to within 15 minutes of now), `incomplete` (the page budget ran out; call again), `rate_limited` (the platform's audit read limit; call again; not an error), `failed` or `not_run`. |
| `status.code`, `status.covered_from`, `status.covered_to` | string or null | The platform error code when `failed`; the interval read. |
| `pages`, `fetched`, `stored`, `duplicates` | integer | This call. |
| `skipped_invalid`, `skipped_own`, `not_stored_unmapped` | integer | Events without an id, action or valid time; the extension's own reads; valid events that map to no check (counted by day, not stored). |

**Errors**: `502 PCI_DSS_SCANNER_AUDIT_SYNC_FAILED` (any platform failure other than rate limiting; the saved state is kept).

**Example**: `snippets/illustrative/sync-platform-audit.ts` (SDK), then `snippets/illustrative/sync-platform-audit.sh` (curl)

### `GET /audit/coverage`

Handle method: `auditRecords.coverage`

Returns the records and the daily coverage of both sources over a window. It reads stored records and syncs nothing.

| | |
|---|---|
| Called by | operator, the Console |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (read only) |
| Limits | the newest 50,000 stored rows are read (`truncated`) |

**Input** (query): `days` (integer, optional, 1 to 400, default `audit_window_days`).

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `window` | object | `from`, `to`, `days`, `complete_days`. |
| `truncated` | boolean | More stored rows exist than were read. |
| `sources.platform`, `sources.reported` | object | `source`, `label`, `total`, `evidence` (excludes the extension's own reads), `first_at`, `last_at`, `gap_days` (complete UTC days with no evidence record; for `platform` only days inside the interval read), `longest_gap_days`. |
| `days` | array of object | Per complete UTC day: `day`, `platform`, `reported`. |
| `platform_sync` | object | `state`, `code`, `covered_from`, `covered_to`, `window_covered` (boolean). |

**Errors**: `400 INVALID_REQUEST_BODY` (`days` is not a whole number from 1 to 400).

**Example**: `snippets/illustrative/get-audit-coverage.ts` (SDK), then `snippets/illustrative/get-audit-coverage.sh` (curl)

## 3. Tables

Eight tables of the extension in your project; only the extension reads and writes them.

| Table | Key | Holds |
|---|---|---|
| `pci_dss_scan_runs` | `run_id` | `triggered_by`, `started_at`, `completed_at`, `requirement_scores` (JSON). |
| `pci_dss_control_results` | `result_id` (`<run_id>:<sub_control_id>`) | `run_id`, `requirement_id`, `sub_control_id`, `outcome`, `evidence_ref`, `evaluated_at`. |
| `pci_dss_gaps` | `gap_id` (`gap_<run_id>_<requirement_id>`) | `requirement_id`, `sub_control_id`, `current_score`, `threshold_score`, `severity`, `recommendation`, `opened_at`, `status` (`open`), `stripe_signal_ref` (always null). |
| `pci_dss_remediation_tracker` | `tracker_id` (`track_<gap_id>`) | `gap_id`, `owner`, `target_date`, `status` (`assigned`), `updated_at`, `notes`. |
| `pci_dss_audit_inventory` | `inventory_id` (`platform:<id>`, `reported:<event_id>` or `reported:h:<hash>`) | `source` (`platform` or `reported`), `event_id`, `actor_id`, `actor_type`, `action`, `resource_type`, `resource_id`, `occurred_at`, `outcome`, `origin_ip` (platform: as the platform presents it, truncated), `submitted_by` (reported only), `recorded_at`. Indexed by source and time, and by time. |
| `pci_dss_audit_sync` | `sync_key` (`platform`) | The covered interval, the pass in progress, per-day counters and the last error code, as JSON; `updated_at`. |
| `pci_platform_bundles` | `package_id` | `framework` (`PCI-DSS`), `convenience_hash` (SHA-256 of the bundle's JSON serialisation; not tamper evidence), `size_bytes` (length of that serialisation in UTF-8 bytes), `signer` (`platform`), `sealed_at`. The bundle itself is not stored. |
| `pci_dss_settings` | `setting_key` (`current`) | `feature_flags` (JSON, the saved settings), `updated_at`. |

The extension deletes no row; the per-day counters in `pci_dss_audit_sync` are pruned past 400 days.

## 4. Schedules

None. The extension declares no cron expression and no background step. A scan runs only when `POST /scan/run` is called.

## 5. Settings

Changed by `PUT /settings` or the Console **Settings** page, by `PROJECT_ADMIN`. A change applies to the next call and keeps the daily counters.

| Setting | Type | Default | Range | Meaning |
|---|---|---|---|---|
| `pci_dss_version` | string | `4.0` | `4.0` | Other values are refused. |
| `enable_qsa_package_generation` | boolean | `false` | | Allows `POST /qsa/package/generate`. |
| `score_gap_threshold_pct` | number | `80` | 0 to 100 on the Console page | A group scoring below it is a gap. |
| `max_scans_per_day` | number | `48` | at least 1 on the Console page | Scans a UTC day, counted in the running function; the count restarts at zero if it restarts. |
| `max_qsa_packages_per_day` | number | `3` | at least 1 on the Console page | Packages a UTC day, counted the same way. |
| `requirement_scope` | array of string | `3`, `4`, `7`, `8`, `10`, `12` | ids `1` to `12` | Groups a scan scores when it is given no `requirement_ids`. |
| `cardholder_data_fields` | array of string | empty | up to 200 entries `<collection>.<column>` | Fields Requirement 3 and Requirement 10 check. Changing them restarts the platform audit coverage. |
| `audit_window_days` | integer | `30` | 1 to 400 | Days Requirement 10 looks back and a sync reads back. |

## 6. Events the extension writes

None. It writes no audit event and triggers no workflow; the platform records the actions.

## 7. Errors

| Code | Status | Meaning | Retry |
|---|---|---|---|
| `PCI_DSS_SCANNER_SUBSTRATE_READ_FAILED` | 503 | A read failed mid-scan. | Yes. |
| `PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID` | 400 | A requirement id (or, on `/findings`, a severity) is not accepted. | After a fix. |
| `PCI_DSS_SCANNER_QSA_PACKAGE_GENERATION_FAILED` | 500 | A package could not be produced: setting off, ceiling reached, serialisation or platform bundle failure. | After a fix, or after 00:00 UTC. |
| `PCI_DSS_SCANNER_MAX_SCANS_EXCEEDED` | 429 | The daily scan ceiling is reached. | After 00:00 UTC. |
| `PCI_DSS_SCANNER_VERSION_UNSUPPORTED` | 400 | `pci_dss_version` is not `4.0`. | After a fix. |
| `PCI_DSS_SCANNER_INVALID_CARDHOLDER_FIELD` | 400 | An entry is not `<collection>.<column>`, or there are more than 200. | After a fix. |
| `PCI_DSS_SCANNER_INVALID_PERIOD` | 400 | A package period is not valid. | After a fix. |
| `PCI_DSS_SCANNER_AUDIT_INGEST_INVALID` | 400 | The ingest body or an event is invalid. | After a fix. |
| `PCI_DSS_SCANNER_AUDIT_INGEST_TOO_LARGE` | 413 | Ingest body over 128 KiB. | After splitting. |
| `PCI_DSS_SCANNER_AUDIT_INGEST_RATE_LIMITED` | 429 | The ingest rate limit is used up. | After a wait. |
| `PCI_DSS_SCANNER_AUDIT_SYNC_FAILED` | 502 | The project audit log could not be read. | Yes. |
| `PCI_DSS_SCANNER_INVALID_AUDIT_WINDOW` | 400 | `audit_window_days` or `days` is not a whole number from 1 to 400. | After a fix. |
| `INVALID_REQUEST_BODY` | 400 | The body, a query value or a field is not valid for the call. | After a fix. |
| `RUN_NOT_FOUND` | 404 | No scan run has the `run_id`. | No. |
| `FORBIDDEN` | 403 | `POST /audit/ingest` called without `PROJECT_ADMIN`. | No. |
| `EXTENSION_NOT_ENABLED` | 409 | The extension is not enabled in this project. | After enabling. |
| `METHOD_NOT_ALLOWED` | 405 | The method is not served on the path. | No. |

The gateway answers `K9O_UNAUTHORIZED` and `K9O_FORBIDDEN` before a request reaches the extension.
