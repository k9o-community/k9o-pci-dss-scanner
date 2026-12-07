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
