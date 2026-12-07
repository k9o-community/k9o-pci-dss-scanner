# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Generate a QSA evidence package for a period. Needs enable_qsa_package_generation. Nothing waits for approval and the package is not stored.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/qsa/package/generate" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{ "since": "2026-01-01", "until": "2026-12-31" }'
