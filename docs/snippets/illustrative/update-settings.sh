# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Replace the settings: declare the cardholder-data fields and turn on QSA package generation. The body replaces all settings, so send every setting you want to keep.
# Needs a caller with the PROJECT_ADMIN role.
curl -X PUT "<gateway-url>/@<project-slug>/extensions/pci-dss-scanner/api/settings" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "cardholder_data_fields": ["<collection>.<column>"],
    "enable_qsa_package_generation": true,
    "audit_window_days": 30,
    "score_gap_threshold_pct": 80,
    "max_scans_per_day": 48,
    "max_qsa_packages_per_day": 3
  }'
