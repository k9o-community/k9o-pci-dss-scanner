# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# List the high-severity gaps of Requirement 10.
# Needs a caller with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/findings?severity=high&requirement_id=10" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Accept: application/json"
