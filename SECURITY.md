# Reporting and maintenance

## Report privately

Use the repository's Security tab to submit a private vulnerability report if enabled. Otherwise contact the repository owner through an established private channel. Keep sensitive reports out of public issues, pull requests and CI logs.

Include the affected revision, component, expected behavior, observed impact and a redacted request ID if available. Use synthetic data. Omit passwords, tokens, cookies, action links, connection strings, personal records and raw database exports.

## Maintainer response

Acknowledge the report privately, identify affected revisions, assess impact and coordinate remediation with the deployment owner. Validate fixes in isolation, add regression coverage and agree on disclosure timing before publishing details. If secrets may have been exposed, coordinate rotation and session review with the operator.

## Routine maintenance

Review dependency changes and [CI verification](.github/workflows/ci.yml). The production audit gate uses the high severity threshold. Review lower-severity and development advisories separately. Keep environment settings and local mail private. Follow [deployment acceptance](docs/deployment.md#release-acceptance) for index checks, backups and approval.
