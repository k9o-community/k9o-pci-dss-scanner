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
