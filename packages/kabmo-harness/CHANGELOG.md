# @kabmo-labs/kabmo-harness

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.2.3...kabmo-harness/v1.3.0) — 2026-12-31

### Added

* **omp:** bump pinned omp to 19.9.1 and rename ACP sessions via session/set_title ([38d4b63](https://github.com/kabmo-labs/kabmo/commit/38d4b6347a72a48c7b18055229864097689deead)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.3](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.2.2...kabmo-harness/v1.2.3) — 2026-12-20

### Changed

* remove idle CPU work from stats and background clocks ([1050eaf](https://github.com/kabmo-labs/kabmo/commit/1050eaf7bfbc47c99946df6c9407ab884dbbbf17)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.2](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.2.1...kabmo-harness/v1.2.2) — 2026-12-17

### Fixed

* **harness:** report updates for self and vendor-managed harnesses ([fb5cac1](https://github.com/kabmo-labs/kabmo/commit/fb5cac145567c97a56bf832bc16f0e391d70d9d9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.1](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.2.0...kabmo-harness/v1.2.1) — 2026-12-14

### Fixed

* **harness:** drain the login PTY before freezing its output ([307a89c](https://github.com/kabmo-labs/kabmo/commit/307a89c5eac1d73d19a5743ea630054dd84fbad2)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.2.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.1.4...kabmo-harness/v1.2.0) — 2026-12-13

### Added

* **usage:** show every saved harness account ([4d803e3](https://github.com/kabmo-labs/kabmo/commit/4d803e37656b59136229a86144acd1d4a5182bf9)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **harness:** recover a chat whose saved account row was lost ([3cced46](https://github.com/kabmo-labs/kabmo/commit/3cced466f177bc1f7b45ea3745a0dffffcd1ee4e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.4](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.1.3...kabmo-harness/v1.1.4) — 2026-12-10

### Changed

* **sidebar,chat,fs,todos:** cut repeated reads on hot paths ([6ccc8fd](https://github.com/kabmo-labs/kabmo/commit/6ccc8fd83cf417c7a225c04851248f368c6dcdbf)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** keep a reloaded transcript when get_tree names no leaf ([259d043](https://github.com/kabmo-labs/kabmo/commit/259d04384a3373d69410922ae3cdb91c7b1dc2f0)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.3](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.1.2...kabmo-harness/v1.1.3) — 2026-12-06

### Fixed

* **providers:** keep hand-set models.yml fields when a provider is edited ([ca80993](https://github.com/kabmo-labs/kabmo/commit/ca809939d9fcba77c1449b438ef5d10f65e12895)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.2](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.1.1...kabmo-harness/v1.1.2) — 2026-12-03

### Fixed

* **chat:** render measured harness tools instead of raw JSON ([0e616b7](https://github.com/kabmo-labs/kabmo/commit/0e616b7647d9bc097f6a98cc1e8731386bf9ee2f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** keep a live ACP chat at the top of the session list ([7d6cfe1](https://github.com/kabmo-labs/kabmo/commit/7d6cfe19c65eb797ed10da6299f7ff666e10664a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.1](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.1.0...kabmo-harness/v1.1.1) — 2026-12-02

### Fixed

* **composer:** moved an ACP agent's permission ladder into Access Control ([71b7f77](https://github.com/kabmo-labs/kabmo/commit/71b7f779b6f6745ab266f576d56506d67aa5d030)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.1.0](https://github.com/kabmo-labs/kabmo/compare/kabmo-harness/v1.0.0...kabmo-harness/v1.1.0) — 2026-12-02

### Added

* **acp:** connect tool-only todos and markdown plans to panels ([ff6f155](https://github.com/kabmo-labs/kabmo/commit/ff6f155391caa2a8b0aa971effff17151977592e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** render and retain TODO plans across harnesses ([ae7a349](https://github.com/kabmo-labs/kabmo/commit/ae7a349e37e02dd05f34eec90bd180a034da0625)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **harness:** sign Antigravity accounts into their own HOME ([f7d5609](https://github.com/kabmo-labs/kabmo/commit/f7d5609004adad933cfed8eb06476f01393f2bd1)) (thanks [@rajebdev](https://github.com/rajebdev))

## [1.0.0] — 2026-11-26

### Added

* **packages:** publish the 31-package prefix-family layout ([46234d8](https://github.com/kabmo-labs/kabmo/commit/46234d87b9f2d700abd9a83c7afe1651f82307ea)) (thanks [@rajebdev](https://github.com/rajebdev))
