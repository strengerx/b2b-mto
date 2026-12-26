# Changelog

## Unreleased

### Documentation

- Shortened the setup guide and moved detailed examples and migration notes to the [API reference](docs/api-reference.md).
- Added a [database index inventory](docs/database-indexes.md), [audit findings](docs/known-issues.md) and [Phases 11–17](docs/roadmap.md). These changes describe the existing API and planned work. They introduce no runtime changes.

## Stabilization baseline through 2026-12-26

[Revision a6e046a](https://github.com/strengerx/b2b-mto/commit/a6e046a3b08a0305c2da600579f90213db180cf1) is the review baseline. See [Phases 0–10](docs/stabilization/README.md) for evidence and individual commits.

- Catalog writes maintain direct product counts in transactions. Category moves rebuild descendant paths. Admins can check and repair derived data.
- **Client migration** — Schema errors return 422. Branch deletion requires an explicit cascade strategy. Ranked brand endpoints reject custom ordering. See [API conventions](docs/api-conventions.md).
- New accounts require email verification. Browser clients must obtain a fresh CSRF token after login and serialize refresh requests. See [authentication](docs/authentication.md).
- Startup checks MongoDB transaction support and identifies the failing startup stage. CI runs verification separately from deployment. See [deployment](docs/deployment.md).
