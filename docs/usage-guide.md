# PCI-DSS Scanner usage guide

Tasks, in the order you do them. The calls are in the [API reference](api-reference.md); the placeholders are in the [README](README.md#8-placeholders). Each snippet calls the extension through its handle, `k9o.extensions.get("pci-dss-scanner")` on the `@k9o/core` client, and needs a caller with the `PROJECT_ADMIN` role. The handle methods are named group first and verb last, the group in camel case: `scans.run`, `scans.report`, `settings.get`, `settings.update`, `gaps.list` (`GET /findings`), `gaps.assign`, `qsaPackages.generate`, `auditRecords.ingest`, `auditRecords.sync` and `auditRecords.coverage`. Each is declared in `openapi.yaml` as `x-k9o-method`. The input object holds the query parameters under `query` and the body fields under `body`, and no other key; the result holds the fields of its `200` answer. A handle method sends one request to the extension's declared route, with the caller's credential, and the gateway admits operator sessions only.

| Placeholder | Meaning |
|---|---|
| `<collection>.<column>` | A cardholder-data field of your project, such as a collection slug and a column name. |
| `<event-id>`, `<actor-id>`, `<order-id>` | Your identifiers for one event, the person and the record: letters, digits and `. _ : -` (a resource id may also hold `/`). Never a card number or a credential. |
| `<occurred-at-iso-8601>` | An ISO 8601 time with an offset, such as `2026-05-01T09:30:00Z`. |
| `<run-id>` | The `run_id` of a scan run. |
| `<gap-id>` | A `gap_id` from `GET /findings`. |
| `<owner>`, `<notes>` | The remediation owner and a note, free text. |

## Contents

1. [Declare your cardholder-data fields](#1-declare-your-cardholder-data-fields)
2. [Run a scan and read the report](#2-run-a-scan-and-read-the-report)
3. [Read the project audit log and see coverage](#3-read-the-project-audit-log-and-see-coverage)
4. [Report audit events from your application](#4-report-audit-events-from-your-application)
5. [Work the gaps](#5-work-the-gaps)
6. [Generate a QSA package](#6-generate-a-qsa-package)

## 1. Declare your cardholder-data fields

**Goal**: tell the scanner which fields hold cardholder data, so Requirement 3 and Requirement 10 can check them.

**Before you start**: the extension is enabled. The fields you declare should already be on the project's protected-columns list.

1. Send `PUT /settings` with the whole settings body. `PUT` replaces the settings, so send each setting you want to keep (`snippets/illustrative/update-settings.ts`, `snippets/illustrative/update-settings.sh`). The Console **Settings** page does the same and sends back the values it does not edit.

`snippets/illustrative/update-settings.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Replace the settings: declare the cardholder-data fields and turn on QSA package generation. The body replaces all settings, so send every setting you want to keep.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const settings = await scanner.settings.update({
    body: {
      cardholder_data_fields: ["<collection>.<column>"],
      enable_qsa_package_generation: true,
      audit_window_days: 30,
      score_gap_threshold_pct: 80,
      max_scans_per_day: 48,
      max_qsa_packages_per_day: 3,
    },
  });
  // The settings in force, with defaults filled in.
  console.log(settings);
} catch (error) {
  // PCI_DSS_SCANNER_INVALID_CARDHOLDER_FIELD, PCI_DSS_SCANNER_INVALID_AUDIT_WINDOW, PCI_DSS_SCANNER_VERSION_UNSUPPORTED or PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/update-settings.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Replace the settings: declare the cardholder-data fields and turn on QSA package generation. The body replaces all settings, so send every setting you want to keep.
# Needs a caller with the PROJECT_ADMIN role.
curl -X PUT "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/settings" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "cardholder_data_fields": ["<collection>.<column>"],
    "enable_qsa_package_generation": true,
    "audit_window_days": 30,
    "score_gap_threshold_pct": 80,
    "max_scans_per_day": 48,
    "max_qsa_packages_per_day": 3
  }'
```

**Check**: `200` with the settings in force: `cardholder_data_fields` is your list and every other setting is filled from its default.

**When it goes wrong**: `400 PCI_DSS_SCANNER_INVALID_CARDHOLDER_FIELD` (an entry is not `<collection>.<column>`, or there are more than 200); `400 PCI_DSS_SCANNER_INVALID_AUDIT_WINDOW` (`audit_window_days` is not a whole number from 1 to 400); `409 EXTENSION_NOT_ENABLED`. A rejected body changes nothing.

**Next**: task 2.

## 2. Run a scan and read the report

**Goal**: score the requirement groups and see each sub-control's outcome.

**Before you start**: task 1 done. For Requirement 12, tag at least one policy document with `pci_policy_tag` in the `pci_policy_documents` collection.

1. Send `POST /scan/run` with `{}` to scan the groups in `requirement_scope` (`3`, `4`, `7`, `8`, `10`, `12` by default), or `{ "requirement_ids": ["3", "10"] }` for some. The scan first reads the project audit log (task 3), so it can take several calls' worth of pages.

`snippets/illustrative/run-scan.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Run a scan of the requirement groups in scope and print each score and each gap.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const { run } = await scanner.scans.run({});
  // requirement_scores maps a requirement id to a score from 0 to 100; gaps lists the groups below the threshold.
  console.log(run.run_id, run.requirement_scores, run.gaps);
} catch (error) {
  // PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID: a requirement id outside 1 to 12.
  // EXTENSION_NOT_ENABLED: the extension is not enabled in this project.
  // PCI_DSS_SCANNER_MAX_SCANS_EXCEEDED: the daily ceiling is reached; try again after 00:00 UTC.
  // PCI_DSS_SCANNER_SUBSTRATE_READ_FAILED: a read failed mid-scan; run it again.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/run-scan.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Run a scan of the requirement groups in scope.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/scan/run" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

2. Read the stored report with `GET /scan/report`, optionally `?run_id=<run-id>`.

`snippets/illustrative/get-scan-report.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Read the stored report of the latest scan run. Reads only; runs no scan.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const { report } = await scanner.scans.report({});
  // report is null when the project has no run yet.
  for (const control of report?.controls ?? []) {
    console.log(control.requirement_id, control.sub_control_id, control.outcome, control.evidence_ref);
  }
} catch (error) {
  // INVALID_REQUEST_BODY: run_id is malformed. RUN_NOT_FOUND: no run has that run_id.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/get-scan-report.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the stored report of the latest scan run. Reads only; runs no scan.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/scan/report" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
```

**Check**: `run.requirement_scores` holds a score for each requested group; `run.control_results` holds each sub-control with `outcome` (`pass`, `partial` or `fail`) and an `evidence_ref` that carries counts and reasons, never field values. Groups below `score_gap_threshold_pct` appear in `run.gaps`.

**When it goes wrong**: `429 PCI_DSS_SCANNER_MAX_SCANS_EXCEEDED` (daily ceiling); `503 PCI_DSS_SCANNER_SUBSTRATE_READ_FAILED` (a read failed; the scan stores nothing and you run it again); `400 PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID`.

**Next**: task 3.

## 3. Read the project audit log and see coverage

**Goal**: copy the audit records Requirement 10 needs and see which days have events.

**Before you start**: the extension has read access to the project audit log. Without it the platform checks stay `partial`.

1. Send `POST /audit/sync` (`snippets/illustrative/sync-platform-audit.ts`, `snippets/illustrative/sync-platform-audit.sh`). A call reads up to 15 pages of 200 events and saves where it stopped; a `rate_limited` or `incomplete` status continues on the next call.

`snippets/illustrative/sync-platform-audit.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Read the project audit log into the scanner now.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const sync = await scanner.auditRecords.sync({});
  // A rate_limited or incomplete state continues on the next call.
  console.log(sync.status.state, sync.pages, sync.fetched, sync.stored, sync.duplicates);
} catch (error) {
  // PCI_DSS_SCANNER_AUDIT_SYNC_FAILED: the platform refused the read; the saved cursor is kept.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/sync-platform-audit.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the project audit log into the scanner now.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/sync" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

2. Send `GET /audit/coverage?days=30` for the counts and per-day coverage of both sources. It syncs nothing.

`snippets/illustrative/get-audit-coverage.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Read the audit records and the daily coverage of both sources over the last 30 days.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const coverage = await scanner.auditRecords.coverage({ query: { days: 30 } });
  // sources.platform was recorded by the platform; sources.reported is tenant-asserted.
  console.log(coverage.sources.platform.total, coverage.sources.reported.total, coverage.sources.platform.gap_days, coverage.platform_sync.state);
} catch (error) {
  // INVALID_REQUEST_BODY: days is not a whole number from 1 to 400.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/get-audit-coverage.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the audit records and the daily coverage of both sources over the last 30 days.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/coverage?days=30" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
```

**Check**: the sync answers `status.state` `covered`, with `covered_from` and `covered_to`. Coverage lists, per source, `total`, `evidence`, first and last times and `gap_days`. Only events that touch a declared cardholder-data field or its collection are stored as rows; every other event is counted by day and not stored.

**When it goes wrong**: `502 PCI_DSS_SCANNER_AUDIT_SYNC_FAILED` (the platform refused the read; the error code is saved and the cursor kept). A `rate_limited` state is not an error: call again.

**Next**: task 4.

## 4. Report audit events from your application

**Goal**: store events from systems the project audit log does not see, labelled as yours.

**Before you start**: the events carry identifiers only. A field value that looks like a card number (13 to 19 digits) or a credential is refused.

1. Send `POST /audit/ingest` with up to 100 events. Each needs `actor_id`, `action` and `occurred_at`; `event_id`, `actor_type`, `resource_type`, `resource_id`, `outcome` (`success`, `failure` or `denied`) and `origin_ip` are optional. No other field is accepted.

`snippets/illustrative/report-audit-events.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Report audit events from your application. Identifiers only, never card data or credentials.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const result = await scanner.auditRecords.ingest({
    body: {
      events: [
        {
          event_id: "<event-id>",
          actor_id: "<actor-id>",
          action: "order.refund",
          resource_type: "order",
          resource_id: "<order-id>",
          occurred_at: new Date().toISOString(),
          outcome: "success",
        },
      ],
    },
  });
  // The records are stored as tenant-asserted. A repeated event_id counts in duplicates.
  console.log(result.accepted, result.duplicates);
} catch (error) {
  // PCI_DSS_SCANNER_AUDIT_INGEST_INVALID: one invalid event rejects the whole batch; the message names the event index, field and rule.
  // PCI_DSS_SCANNER_AUDIT_INGEST_TOO_LARGE: the body is over 128 KiB. PCI_DSS_SCANNER_AUDIT_INGEST_RATE_LIMITED: wait and send again.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/report-audit-events.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Report audit events from your application. Identifiers only, never card data or credentials.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/ingest" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "events": [
      {
        "event_id": "<event-id>",
        "actor_id": "<actor-id>",
        "action": "order.refund",
        "resource_type": "order",
        "resource_id": "<order-id>",
        "occurred_at": "<occurred-at-iso-8601>",
        "outcome": "success"
      }
    ]
  }'
```

**Check**: `200` with `accepted` (new records) and `duplicates` (already stored; the first record stands). The records show as `reported` in `GET /audit/coverage` and in a package, labelled tenant-asserted. They never change a score.

**When it goes wrong**: `400 PCI_DSS_SCANNER_AUDIT_INGEST_INVALID` (one invalid event refuses the whole batch and nothing is stored; the message names the event index, the field and the rule, never the value); `413 PCI_DSS_SCANNER_AUDIT_INGEST_TOO_LARGE`; `429 PCI_DSS_SCANNER_AUDIT_INGEST_RATE_LIMITED`; `403 FORBIDDEN` (the caller does not hold `PROJECT_ADMIN`).

**Next**: task 5.

## 5. Work the gaps

**Goal**: list the groups below the threshold and give each an owner and a date.

1. Send `GET /findings`, optionally with `severity` (`low`, `medium`, `high`, `critical`) and `requirement_id`.

`snippets/illustrative/list-findings.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// List the high-severity gaps of Requirement 10.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const { gaps } = await scanner.gaps.list({ query: { severity: "high", requirement_id: "10" } });
  for (const gap of gaps) console.log(gap.gap_id, gap.current_score, gap.threshold_score, gap.recommendation);
} catch (error) {
  // PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID: the severity is not low, medium, high or critical, or the requirement id is not 1 to 12.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/list-findings.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# List the high-severity gaps of Requirement 10.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/findings?severity=high&requirement_id=10" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
```

2. Send `POST /gaps/assign` with a `gap_id`, an `owner` and a `target_date`.

`snippets/illustrative/assign-gap.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Assign an owner and a target date to a gap.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const result = await scanner.gaps.assign({ body: { gap_id: "<gap-id>", owner: "<owner>", target_date: "2027-03-31", notes: "<notes>" } });
  console.log(result.assigned);
} catch (error) {
  // INVALID_REQUEST_BODY: gap_id, owner or target_date is missing or not a string.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/assign-gap.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Assign an owner and a target date to a gap.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/gaps/assign" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "gap_id": "<gap-id>",
    "owner": "<owner>",
    "target_date": "2027-03-31",
    "notes": "<notes>"
  }'
```

**Check**: `GET /findings` lists the gap rows with `severity`, scores and `recommendation`. The assignment answers `{ "assigned": true }` and is written to the remediation tracker with status `assigned`.

**When it goes wrong**: `400 PCI_DSS_SCANNER_INVALID_REQUIREMENT_ID` (an unknown severity or requirement id); `400 INVALID_REQUEST_BODY` (a field missing). The call does not check that `gap_id` exists.

**Next**: task 6.

## 6. Generate a QSA package

**Goal**: produce an evidence package for an assessor.

**Before you start**: `enable_qsa_package_generation` is `true` (task 1) and scans have run in the period.

1. Send `POST /qsa/package/generate` with `since` and `until`: dates (`YYYY-MM-DD`, where `until` runs to the end of that day) or ISO 8601 times. Add `delegateToken`, a compliance-export token, to also get the platform-signed bundle back; save it, only its digest, size and signer are stored.

`snippets/illustrative/generate-qsa-package.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Generate a QSA evidence package for a period. Needs enable_qsa_package_generation. Nothing waits for approval and the package is not stored.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const result = await scanner.qsaPackages.generate({ body: { since: "2026-01-01", until: "2026-12-31" } });
  // Save result.package yourself: the extension returns it and does not keep it.
  console.log(result.package.package_id, result.package.integrity_hash, result.platform_bundle_sealed);
} catch (error) {
  // PCI_DSS_SCANNER_INVALID_PERIOD: not a valid date, or since is after until.
  // PCI_DSS_SCANNER_QSA_PACKAGE_GENERATION_FAILED: the flag is off, the daily ceiling is reached, or serialisation failed; read message.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with curl:

`snippets/illustrative/generate-qsa-package.sh`

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Generate a QSA evidence package for a period. Needs enable_qsa_package_generation. Nothing waits for approval and the package is not stored.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/qsa/package/generate" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{ "since": "2026-01-01", "until": "2026-12-31" }'
```

**Check**: `200` with `package` (control results and gaps of the period, the Requirement 10 audit records each labelled `platform_recorded` or `customer_asserted`, and `integrity_hash`) `platform_bundle_sealed` and, when it is `true`, `platform_bundle`. The hash covers the package body and was computed by this extension; it shows the body was not edited after it was built, and is not a platform signature. The platform-signed bundle is the integrity evidence.

**When it goes wrong**: `500 PCI_DSS_SCANNER_QSA_PACKAGE_GENERATION_FAILED` (setting off, the daily ceiling of 3 reached, or the platform bundle could not be fetched; nothing is stored in that case); `400 PCI_DSS_SCANNER_INVALID_PERIOD`.

## More operations

| Operation | Route | Platform SDK | curl |
|---|---|---|---|
| `settings.get` | `GET /settings` | [SDK](snippets/illustrative/settings-get.ts) | see above |
