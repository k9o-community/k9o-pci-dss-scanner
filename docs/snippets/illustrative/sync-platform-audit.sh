# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the project audit log into the scanner now.
# Needs a caller with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/sync" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
