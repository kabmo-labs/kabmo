# @kabmo-labs/kabmo-app-contracts

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.6.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.5.0...kabmo-app-contracts/v1.6.0) — 2026-12-31

### Added

* **omp:** bump pinned omp to 19.9.1 and rename ACP sessions via session/set_title ([38d4b63](https://github.com/kabmo-labs/kabmo/commit/38d4b6347a72a48c7b18055229864097689deead)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.5.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.4.0...kabmo-app-contracts/v1.5.0) — 2026-12-30

### Added

* **omp:** bump pinned omp to 19.9.0 and surface its context reads in the context popover ([b43c22e](https://github.com/kabmo-labs/kabmo/commit/b43c22e2f3d25adefc73c180c9ebb472dd6cd21b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.4.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.3.1...kabmo-app-contracts/v1.4.0) — 2026-12-17

### Added

* **git:** filter commit history and graph by branch ([4b1a81d](https://github.com/kabmo-labs/kabmo/commit/4b1a81d564ed448d7223349a9da4a8bb728a22d0)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.3.1](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.3.0...kabmo-app-contracts/v1.3.1) — 2026-12-10

### Changed

* **sidebar,chat,fs,todos:** cut repeated reads on hot paths ([6ccc8fd](https://github.com/kabmo-labs/kabmo/commit/6ccc8fd83cf417c7a225c04851248f368c6dcdbf)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.3.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.2.0...kabmo-app-contracts/v1.3.0) — 2026-12-06

### Added

* **auth:** add multi-account workspaces and per-account connect ([e1dd4c9](https://github.com/kabmo-labs/kabmo/commit/e1dd4c99bed005da6ab9415b2f81a426868cd96f)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.1.0...kabmo-app-contracts/v1.2.0) — 2026-12-03

### Added

* **sidebar:** pin sessions to the top of their folder ([cc41759](https://github.com/kabmo-labs/kabmo/commit/cc417592fe2c9cf127a9fa69e576f559f8d06e76)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-app-contracts/v1.0.0...kabmo-app-contracts/v1.1.0) — 2026-12-02

### Added

* **acp:** connect tool-only todos and markdown plans to panels ([ff6f155](https://github.com/kabmo-labs/kabmo/commit/ff6f155391caa2a8b0aa971effff17151977592e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** render and retain TODO plans across harnesses ([ae7a349](https://github.com/kabmo-labs/kabmo/commit/ae7a349e37e02dd05f34eec90bd180a034da0625)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **theme:** make signal and muted text pass WCAG AA in every palette ([53f5a33](https://github.com/kabmo-labs/kabmo/commit/53f5a33f2b67d780a4419602c77e4e83065e0da3)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.0.0] — 2026-11-26

### Added

* **packages:** publish the 31-package prefix-family layout ([46234d8](https://github.com/kabmo-labs/kabmo/commit/46234d87b9f2d700abd9a83c7afe1651f82307ea)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **acp:** move the goal, outcome, frames and telemetry into the packages ([aae9ae7](https://github.com/kabmo-labs/kabmo/commit/aae9ae75bb7b0182cd2559f11b6ee4b0e7ec7bc2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** move the whole session cluster into the core package ([6ce08be](https://github.com/kabmo-labs/kabmo/commit/6ce08be5370e615434593dfdbfc74459585bd03c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **types:** package the app contracts ([37088c8](https://github.com/kabmo-labs/kabmo/commit/37088c84c7e18f1c4209cf07abf52246f77c930a)) (thanks [@rajebdev](https://github.com/rajebdev))
