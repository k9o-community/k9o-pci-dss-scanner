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
