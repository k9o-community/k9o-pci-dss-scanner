# PCI-DSS Scanner

PCI-DSS Scanner scores the PCI-DSS v4.0 requirement groups of a project when an operator asks, lists the groups below a threshold as gaps with an owner and a target date, and builds an evidence package for a Qualified Security Assessor (QSA). It reads only the project's own state and calls no outside host. It holds no credential and runs nothing on a schedule.

## Contents

1. [Quick start](#1-quick-start)
2. [What it does and does not do](#2-what-it-does-and-does-not-do)
3. [Requirements](#3-requirements)
4. [Install and configure](#4-install-and-configure)
5. [Troubleshooting](#5-troubleshooting)
6. [What it stores and where it sends data](#6-what-it-stores-and-where-it-sends-data)
7. [Limits](#7-limits)
8. [Placeholders](#8-placeholders)
9. [Where to go next](#9-where-to-go-next)

## 1. Quick start

1. Install the client: `npm install @k9o/core`.
2. Enable the extension in your project; every setting has a default ([section 4](#4-install-and-configure)).
3. Call it with an operator token that has the `PROJECT_ADMIN` role ([section 3](#3-requirements)).

This example runs a scan of the requirement groups in scope and prints each score and each gap.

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

The answer is `200` with `run.run_id`, `run.requirement_scores`, `run.control_results` and `run.gaps`. Read it again later, without a new scan, with `GET /scan/report`. A route answers `409 EXTENSION_NOT_ENABLED` until the extension is enabled in the project. The [usage guide](usage-guide.md#2-run-a-scan-and-read-the-report) covers the other calls. More files are in [snippets/](snippets/).

## 2. What it does and does not do

It does:

- Run a scan when you call `POST /scan/run` or press **Run scan** in the Console. Each run scores every requirement group in scope from 0 to 100 (`pass` counts 1, `partial` 0.5, `fail` 0) and stores the run, every sub-control result and the gaps.
- Check Requirement 3 (each declared cardholder-data field is on the project's protected-columns list, names only), Requirement 12 (at least one document tagged `pci_policy_tag` in the `pci_policy_documents` collection) and Requirement 10 (the audit trail).
- Read Requirement 10 from two labelled sources: `platform` (the project's own audit log, which the platform recorded) and `reported` (events your application posts; tenant-asserted, never verified, never raise a score).
- Return a QSA package for a period, with a SHA-256 hash of its own body, and with a compliance-export token also return the platform-signed bundle, of which only the digest, size and signer are stored.

It does not:

- Assess Requirements 4 (TLS), 7 (role grants) and 8 (multi-factor authentication). They always score `partial`: no extension-callable route exposes them. Requirements 1, 2, 5, 6, 9 and 11 also always score `partial`; the extension records no attestation.
- Assess tamper protection, log review, retention or time synchronisation of the audit log (10.3.2, 10.4, 10.5.1, 10.6). They always score `partial`.
- Read cardholder data values. Requirement 3 reads column names. A `reported` event with a card-number-shaped or credential-shaped value is refused.
- Run on a schedule or approve anything. A second approver is not involved: `PROJECT_ADMIN`, the `enable_qsa_package_generation` setting and a daily ceiling gate a package.
- Keep a QSA package. The call returns it; save it. When a bundle is requested, the platform-signed bundle is returned too and not kept: only its digest, size and signer are stored.
- Update a gap's status. A new scan adds new gap rows; `gaps.status` stays `open`, and an assignment is a separate row.

## 3. Requirements

- An operator token with `PROJECT_ADMIN` for every route.
- For Requirement 12: documents in the project collection `pci_policy_documents`, each tagged with `pci_policy_tag` set to `true`.
- For Requirement 10, the `platform` source: read access to the project audit log, which only first-party extensions hold. Without it the platform checks score `partial`.
- For the platform-signed bundle: a compliance-export token passed as `delegateToken`.
- `@k9o/core`, the client the Quick start example imports.

## 4. Install and configure

Enabling the extension validates and saves the settings. Change them on the Console **Settings** page or with `PUT /settings`; every setting has a default, so none is required. The settings that matter first:

| Setting | Default | Effect |
|---|---|---|
| `cardholder_data_fields` | none | Entries `<collection>.<column>` (up to 200). With none declared, Requirement 3 is `partial`. |
| `audit_window_days` | `30` | Days Requirement 10 looks back, 1 to 400. |
| `score_gap_threshold_pct` | `80` | A group scoring below it is a gap. |
| `enable_qsa_package_generation` | `false` | Must be `true` to generate a package. |

All eight settings are in the [API reference](api-reference.md#5-settings).

**Routes.** Routes are served at `<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api<path>`, all for `PROJECT_ADMIN`: `GET`, `PUT /settings`; `POST /scan/run`; `GET /scan/report`; `GET /findings`; `POST /gaps/assign`; `POST /qsa/package/generate`; `POST /audit/ingest`; `POST /audit/sync`; `GET /audit/coverage`. Every route is mounted at `/api` followed by its path under the extension's gateway path. See the [API reference](api-reference.md).

## 5. Troubleshooting

| You see | Cause | Fix |
|---|---|---|
| `409 EXTENSION_NOT_ENABLED` | The extension is not enabled in the project. | Enable it. |
| `429 ..._MAX_SCANS_EXCEEDED` | The daily scan ceiling is reached. | Wait for 00:00 UTC, or raise `max_scans_per_day`. |
| `400 ..._AUDIT_INGEST_INVALID` | One event is invalid, so the batch is refused whole. | Read the message for the event index, field and rule; fix it. |
| Requirement 10 `partial`, `platform-log-not-fully-read` | The audit log is not read to now: sync incomplete, rate limited, or no read grant. | Call `POST /audit/sync` again. |
| `500 ..._QSA_PACKAGE_GENERATION_FAILED` | The setting is off, the daily ceiling is reached, or the platform bundle could not be fetched. | Read `message`. |

## 6. What it stores and where it sends data

**Stores**, in eight tables of your project: scan runs and per-sub-control results, gaps, the remediation tracker, audit records of both sources (identifiers, actions, times, outcome, origin IP; never a value of a cardholder field), where the platform sync stopped, the digest, size and signer of platform-signed bundles, and the settings. Daily counters of scans and packages are kept in memory.

**Sends**: nothing outside the project. It reads the protected-column names, the tagged policy documents and the project audit log, and with a compliance-export token fetches the platform-signed bundle and returns it to you.

## 7. Limits

| Limit | Value |
|---|---|
| Scans a UTC day | 48 (`max_scans_per_day`) |
| QSA packages a UTC day | 3 (`max_qsa_packages_per_day`) |
| Reported events per request; body | 100; 128 KiB |
| Ingest rate | burst of 1,000 events, then 50 a second, per install |
| A reported event's `occurred_at` | at most 5 minutes ahead, not older than 400 days |
| Audit log pages per sync call | 15 pages of 200 events |
| Audit records in one QSA package | 2,000 (`records_truncated` says more exist) |

## 8. Placeholders

| Placeholder | Meaning | Where to find it |
|---|---|---|
| `<gateway-url>`, `<project-slug>` | The project's gateway URL and slug. | Given by the platform for your project. |
| `<org-slug>` | The slug of your organization. | The Console, in the project settings. |
| `K9O_API_KEY` | The environment variable that holds your project API key. | Created by a project administrator in the Console. |
| `<operator-token>` | An operator token with the `PROJECT_ADMIN` role. | Created for your project by an administrator. |

## 9. Where to go next

- [Usage guide](usage-guide.md): configure, scan, read the report, report events, assign gaps, generate a package.
- [API reference](api-reference.md): every route, table, setting and error.
- [Snippets](snippets/): the code files the pages quote.
