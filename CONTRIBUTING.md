# Contributing

Start with [local setup](docs/installation.md), [architecture](docs/architecture.md) and [current findings](docs/known-issues.md). Use an isolated database and synthetic data.

1. Branch from current main. Keep the change focused and reference an existing finding or phase where applicable.
2. Add a regression test that demonstrates the behavior. Use route middleware for request validation and permissions. Keep cross-record invariants and transaction ownership in services.
3. For API changes update schemas, examples, [route coverage](docs/stabilization/routes.md) and [compatibility guidance](docs/api-conventions.md). Record material decisions in [the decision log](docs/adr/README.md).
4. Run `npm ci` and `npm run verify`. For query or index changes also run `npm run test:performance`. For documentation edits check relative links, heading anchors, commands and examples. Report any checks you could not run.
5. In the pull request describe the outcome, evidence, compatibility impact and rollback considerations. Update the [changelog](CHANGELOG.md). Close findings with a resolving commit and test in the [register](docs/stabilization/defects.md).

Keep secrets, local mail, database files and customer data out of commits. Follow [private reporting guidance](SECURITY.md) for sensitive issues. Deployment requires [separate approval](docs/deployment.md).
