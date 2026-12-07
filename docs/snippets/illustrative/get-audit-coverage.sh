# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the audit records and the daily coverage of both sources over the last 30 days.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/audit/coverage?days=30" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
