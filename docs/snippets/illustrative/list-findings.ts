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
