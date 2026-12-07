# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Run a scan of the requirement groups in scope.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/scan/run" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
