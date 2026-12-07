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
