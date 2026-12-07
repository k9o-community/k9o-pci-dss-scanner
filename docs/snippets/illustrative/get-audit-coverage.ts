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
