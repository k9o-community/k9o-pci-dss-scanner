# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Report audit events from your application. Identifiers only, never card data or credentials.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/ingest" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "events": [
      {
        "event_id": "<event-id>",
        "actor_id": "<actor-id>",
        "action": "order.refund",
        "resource_type": "order",
        "resource_id": "<order-id>",
        "occurred_at": "<occurred-at-iso-8601>",
        "outcome": "success"
      }
    ]
  }'
