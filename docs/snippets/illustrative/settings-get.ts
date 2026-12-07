// Illustrative: shows the shape of the call. Replace the placeholders for your project.
// Read current settings.

import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const pciDssScanner = k9o.extensions.get("pci-dss-scanner");

try {
  const result = await pciDssScanner.settings.get();
  console.log(result);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
}
