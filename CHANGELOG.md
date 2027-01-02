# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.1] - 2027-01-02

### Added

- Add a runnable PGlite example.

### Fixed

- Lower the Kysely peer dependency from `^0.29.7` to `^0.29.0`.

## [2.1.0] - 2027-01-02

### Added

- Add `declareRequestDb: true` so TypeScript resolves `request.db` to
  `Kysely<KyselyDatabase>` with `decorateRequest: true` on every route.

### Changed

- Document database and audit preloads, typed lifecycle options, and v1 migration.

## [2.0.0] - 2026-12-31

### Added

- Expose the shared database through `app.db` and `request.server.db`.
- Accept `createDb` and `destroyDb` callbacks as an alternative to a Kysely dialect.
- Add `decorateRequest: true` to enable the `request.db` compatibility decorator.

### Changed

- Accept Fastify 5.0.0 or later within the 5.x series.
- Default to the Fastify instance decorator. Handlers that use `request.db`
  can switch to `request.server.db` or register with `decorateRequest: true`.
  TypeScript declares `request.db` as optional.
- Model `FastifyKyselyOptions` as a union of the dialect and lifecycle options.
- Reject instance and enabled request decorator collisions before creating the database.

## [1.0.4] - 2026-12-31

### Security

- Update the development coverage tool's transitive `glob` dependency to
  `15.0.14` or later in the 15.x series.

## [1.0.3] - 2026-12-13

This release includes the changes originally prepared for the unpublished
`v2.0.0`.

### Security

- Require Fastify 5.12.9 or later within 5.x and Kysely 0.29.7 or later
  within 0.29.x. Applications pinned to earlier versions must upgrade
  those dependencies before installing this release.
- Use patched versions of `glob` and `minimatch` in the development
  coverage tool's dependency tree.

## [1.0.2] - 2026-09-22

### Added

- Added an npm version badge to the README.

### Changed

- Clarified the README title and described the package as a simple Kysely plugin.

## [1.0.1] - 2026-09-22

### Changed

- Bumped the package version to 1.0.1.

## [1.0.0] - 2026-09-21

### Added

- Added a Fastify plugin that exposes a shared Kysely instance as `request.db`.
- Added TypeScript declarations for plugin options and database schema augmentation.
- Added PGlite-based integration tests.

### Changed

- Updated the minimum runtime requirements to Node.js 22.18.0 and npm 10.9.3.
