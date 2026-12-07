// Report audit events from your application. Identifiers only, never card data or credentials.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const scanner = k9o.extensions.get("pci-dss-scanner");

try {
  const result = await scanner.auditRecords.ingest({
    body: {
      events: [
        {
          event_id: "<event-id>",
          actor_id: "<actor-id>",
          action: "order.refund",
          resource_type: "order",
          resource_id: "<order-id>",
          occurred_at: new Date().toISOString(),
          outcome: "success",
        },
      ],
    },
  });
  // The records are stored as tenant-asserted. A repeated event_id counts in duplicates.
  console.log(result.accepted, result.duplicates);
} catch (error) {
  // PCI_DSS_SCANNER_AUDIT_INGEST_INVALID: one invalid event rejects the whole batch; the message names the event index, field and rule.
  // PCI_DSS_SCANNER_AUDIT_INGEST_TOO_LARGE: the body is over 128 KiB. PCI_DSS_SCANNER_AUDIT_INGEST_RATE_LIMITED: wait and send again.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
