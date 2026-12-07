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
