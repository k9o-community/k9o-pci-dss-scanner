# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the stored report of the latest scan run. Reads only; runs no scan.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/scan/report" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
