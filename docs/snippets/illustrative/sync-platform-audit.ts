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
