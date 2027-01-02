# @kabmo-labs/kabmo-omp

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.12.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.11.0...kabmo-omp/v1.12.0) — 2027-01-02

### Added

* **omp:** adopt omp 19.9.2 pause, plan review and full-quality tool images ([04bd577](https://github.com/kabmo-labs/kabmo/commit/04bd5774ba95f9a5173c7f4e29a3d28880b965eb)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.11.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.10.0...kabmo-omp/v1.11.0) — 2026-12-30

### Added

* **omp:** bump pinned omp to 19.9.0 and surface its context reads in the context popover ([b43c22e](https://github.com/kabmo-labs/kabmo/commit/b43c22e2f3d25adefc73c180c9ebb472dd6cd21b)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** attach a stored overlay to the turn it belongs to, not the first prefix match ([0d6af95](https://github.com/kabmo-labs/kabmo/commit/0d6af95ca248f1f5b060969610153eafd2939239)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.10.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.9.0...kabmo-omp/v1.10.0) — 2026-12-28

### Added

* **omp:** support new providers and per-credit saved resets ([b6008f8](https://github.com/kabmo-labs/kabmo/commit/b6008f810a653169cc359bf3a330ece6a8a5ab9e)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **omp:** preserve Kabmo flows and thinking semantics on 19.8.10 ([cd398ab](https://github.com/kabmo-labs/kabmo/commit/cd398ab78b80e688a962ce476b3c40a60ad05457)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.9.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.8.2...kabmo-omp/v1.9.0) — 2026-12-18

### Added

* **providers:** adopt omp 19.8.0 omp pass provider surfaces ([c37cd5b](https://github.com/kabmo-labs/kabmo/commit/c37cd5b234ad2b2a4674d55f454c17dc73c85f32)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.8.2](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.8.1...kabmo-omp/v1.8.2) — 2026-12-17

### Fixed

* **mcp:** deliver plugin MCP servers to omp and all harnesses ([1eeaed7](https://github.com/kabmo-labs/kabmo/commit/1eeaed7dbd3bb96d628f1575cf010fd9311da29b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.8.1](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.8.0...kabmo-omp/v1.8.1) — 2026-12-16

### Fixed

* **sidebar:** keep sessions whose first message sits past the scan prefix ([295ec12](https://github.com/kabmo-labs/kabmo/commit/295ec121ace7b45b4384ba865a4239a3272c15db)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.8.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.7.0...kabmo-omp/v1.8.0) — 2026-12-16

### Added

* **approval:** approve all permission requests for a session ([81013f0](https://github.com/kabmo-labs/kabmo/commit/81013f04db31f7e8c988cdcfe8c5aa28c2b7de29)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.7.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.6.0...kabmo-omp/v1.7.0) — 2026-12-13

### Added

* **usage:** surface omp OAuth logins and account identity ([596b805](https://github.com/kabmo-labs/kabmo/commit/596b805c17d9ea65e648729654693ea3dc965695)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.6.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.5.0...kabmo-omp/v1.6.0) — 2026-12-10

### Added

* **chat:** add omp TUI parity for sessions, context, and commands ([1914dab](https://github.com/kabmo-labs/kabmo/commit/1914dab5e7b6d52afaf800439bcf78bd0d8e47a3)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **sidebar,chat,fs,todos:** cut repeated reads on hot paths ([6ccc8fd](https://github.com/kabmo-labs/kabmo/commit/6ccc8fd83cf417c7a225c04851248f368c6dcdbf)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.5.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.4.0...kabmo-omp/v1.5.0) — 2026-12-06

### Added

* **auth:** add multi-account workspaces and per-account connect ([e1dd4c9](https://github.com/kabmo-labs/kabmo/commit/e1dd4c99bed005da6ab9415b2f81a426868cd96f)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.4.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.3.0...kabmo-omp/v1.4.0) — 2026-12-04

### Added

* **omp:** bump the pin to 19.4.2 and regenerate the settings schema ([dfd4f36](https://github.com/kabmo-labs/kabmo/commit/dfd4f3655c23deb53fcdc27618070f81a163a85d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.4.3 and regenerate the settings schema ([db91afc](https://github.com/kabmo-labs/kabmo/commit/db91afc229e2fb5186be961b6d686003bcb725ea)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.3.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.2.0...kabmo-omp/v1.3.0) — 2026-12-03

### Added

* **sidebar:** pin sessions to the top of their folder ([cc41759](https://github.com/kabmo-labs/kabmo/commit/cc417592fe2c9cf127a9fa69e576f559f8d06e76)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **sidebar:** keep a live ACP chat at the top of the session list ([7d6cfe1](https://github.com/kabmo-labs/kabmo/commit/7d6cfe19c65eb797ed10da6299f7ff666e10664a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.1.0...kabmo-omp/v1.2.0) — 2026-12-01

### Added

* **ask:** adopt omp 19.4.0 booldeck swipe cards in the timeline ([f7428f3](https://github.com/kabmo-labs/kabmo/commit/f7428f3407836b91c9a9b6841f411128b07bd72e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-omp/v1.0.0...kabmo-omp/v1.1.0) — 2026-11-30

### Added

* **omp:** bump the pin to 19.3.0 and adopt its activity, provider and guard changes ([355cb76](https://github.com/kabmo-labs/kabmo/commit/355cb76b53bae31704c4d1f379fc79b8f15f55db)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.0.0] — 2026-11-26

### Added

* **packages:** publish the 31-package prefix-family layout ([46234d8](https://github.com/kabmo-labs/kabmo/commit/46234d87b9f2d700abd9a83c7afe1651f82307ea)) (thanks [@rajebdev](https://github.com/rajebdev))
