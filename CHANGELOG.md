# Changelog

All notable changes to Kabmo.

Kabmo starts at `0.0.1`. The pre-rename history (OMPChamber 0.x-4.x) is kept in [CHANGELOG-legacy.md](./CHANGELOG-legacy.md).

## [0.82.0](https://github.com/kabmo-labs/kabmo/compare/v0.81.0...v0.82.0) — 2027-01-02

### Added

* **omp:** adopt omp 19.9.2 pause, plan review and full-quality tool images ([04bd577](https://github.com/kabmo-labs/kabmo/commit/04bd5774ba95f9a5173c7f4e29a3d28880b965eb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sshfs:** migrate terminal panel to ghostty-web ([6cc5abc](https://github.com/kabmo-labs/kabmo/commit/6cc5abc7b5770228d04757bc922ba6d44e61f9fa)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* replace stale xterm renderer references ([b032833](https://github.com/kabmo-labs/kabmo/commit/b03283399f955d060b9df3ea05c02231e3a34e39)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **test:** remove wall-clock and mtime flakiness from CI-failing suites ([2bb532f](https://github.com/kabmo-labs/kabmo/commit/2bb532fcfcc06850ed0f5004769850da23a7090e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.81.0](https://github.com/kabmo-labs/kabmo/compare/v0.80.0...v0.81.0) — 2026-12-31

### Added

* **omp:** bump pinned omp to 19.9.1 and rename ACP sessions via session/set_title ([38d4b63](https://github.com/kabmo-labs/kabmo/commit/38d4b6347a72a48c7b18055229864097689deead)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** merge ACP recorder transcript so finished answers replace mid-stream snapshots ([8bb0c35](https://github.com/kabmo-labs/kabmo/commit/8bb0c3569a6906bdf75383a2f1c2422472f25472)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** stop fetch and queue-timer leaks between test files ([4ab9f02](https://github.com/kabmo-labs/kabmo/commit/4ab9f02be309b13333defc4e1dc4ae3f7e69a252)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.80.0](https://github.com/kabmo-labs/kabmo/compare/v0.79.0...v0.80.0) — 2026-12-30

### Added

* **omp:** bump pinned omp to 19.9.0 and surface its context reads in the context popover ([b43c22e](https://github.com/kabmo-labs/kabmo/commit/b43c22e2f3d25adefc73c180c9ebb472dd6cd21b)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** attach a stored overlay to the turn it belongs to, not the first prefix match ([0d6af95](https://github.com/kabmo-labs/kabmo/commit/0d6af95ca248f1f5b060969610153eafd2939239)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** release the paging guard when a rail jump fails, so older messages can still load ([fb6ca6c](https://github.com/kabmo-labs/kabmo/commit/fb6ca6c915a91381052e012e71c71e33bbb293b3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** pass git operands as argv so file names cannot run as shell commands ([3e82fbf](https://github.com/kabmo-labs/kabmo/commit/3e82fbfc4b376c1510670f5644378eb21cc98790)) (thanks [@rajebdev](https://github.com/rajebdev))
* **security:** refuse private addresses by their bytes in webhook URLs and honour a repo-scoped approval rule ([0977ea6](https://github.com/kabmo-labs/kabmo/commit/0977ea6543f5331dfd462b5315e45d880ec018fd)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.79.0](https://github.com/kabmo-labs/kabmo/compare/v0.78.0...v0.79.0) — 2026-12-29

### Added

* **git:** choose stash scope in a dialog, including staged-only ([16979e9](https://github.com/kabmo-labs/kabmo/commit/16979e9ade1e1905b46669147d45950d16889f1b)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **ci:** pin the settings schema generator clock so scheduled disables are date-independent ([a1868d9](https://github.com/kabmo-labs/kabmo/commit/a1868d9aa07aaff243f8ea19e3ba9a76a22c6b98)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.78.0](https://github.com/kabmo-labs/kabmo/compare/v0.77.3...v0.78.0) — 2026-12-28

### Added

* **omp:** bump pinned omp to 19.8.15 and render text-tool-call consent ([9ad4cf3](https://github.com/kabmo-labs/kabmo/commit/9ad4cf357e8cc4708864bf33b35fb4de1341b4eb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** support new providers and per-credit saved resets ([b6008f8](https://github.com/kabmo-labs/kabmo/commit/b6008f810a653169cc359bf3a330ece6a8a5ab9e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** add global custom quick commands with manage modal ([4e1a65c](https://github.com/kabmo-labs/kabmo/commit/4e1a65ce2d54740508586171911589b1949f2f05)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **omp:** preserve Kabmo flows and thinking semantics on 19.8.10 ([cd398ab](https://github.com/kabmo-labs/kabmo/commit/cd398ab78b80e688a962ce476b3c40a60ad05457)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.77.3](https://github.com/kabmo-labs/kabmo/compare/v0.77.2...v0.77.3) — 2026-12-21

### Fixed

* **android:** render PDFs with pdf.js when WebView has no PDF viewer ([5843a39](https://github.com/kabmo-labs/kabmo/commit/5843a397000b2bedea2308ba9371882bdf775538)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.77.2](https://github.com/kabmo-labs/kabmo/compare/v0.77.1...v0.77.2) — 2026-12-21

### Changed

* **composer:** window the model picker list to visible rows ([9ad44c2](https://github.com/kabmo-labs/kabmo/commit/9ad44c2e4088c0169faf3c78f6300c8aac6e296f)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** force the goal tool into the next request with modeSwitch ([599ceaf](https://github.com/kabmo-labs/kabmo/commit/599ceaff9a112378ff61ab6c33041c117688baef)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** settle the launch splash on load generation instead of URL ([281e951](https://github.com/kabmo-labs/kabmo/commit/281e951d904f128a9db65806308ff2769508a46d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.77.1](https://github.com/kabmo-labs/kabmo/compare/v0.77.0...v0.77.1) — 2026-12-20

### Changed

* remove idle CPU work from stats and background clocks ([1050eaf](https://github.com/kabmo-labs/kabmo/commit/1050eaf7bfbc47c99946df6c9407ab884dbbbf17)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **editor:** download unsupported files from their raw URL ([8e42747](https://github.com/kabmo-labs/kabmo/commit/8e42747a41ada55da3401635b7f1045714efe31a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.77.0](https://github.com/kabmo-labs/kabmo/compare/v0.76.1...v0.77.0) — 2026-12-18

### Added

* **providers:** adopt omp 19.8.0 omp pass provider surfaces ([c37cd5b](https://github.com/kabmo-labs/kabmo/commit/c37cd5b234ad2b2a4674d55f454c17dc73c85f32)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.76.1](https://github.com/kabmo-labs/kabmo/compare/v0.76.0...v0.76.1) — 2026-12-17

### Fixed

* **harness:** report updates for self and vendor-managed harnesses ([fb5cac1](https://github.com/kabmo-labs/kabmo/commit/fb5cac145567c97a56bf832bc16f0e391d70d9d9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.76.0](https://github.com/kabmo-labs/kabmo/compare/v0.75.0...v0.76.0) — 2026-12-17

### Added

* **console:** expand operations, terminal tabs, prompt history and localization ([b432e51](https://github.com/kabmo-labs/kabmo/commit/b432e517c4a19a84f54fbd675288c39a0ac96d71)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** filter commit history and graph by branch ([4b1a81d](https://github.com/kabmo-labs/kabmo/commit/4b1a81d564ed448d7223349a9da4a8bb728a22d0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** show all branches and tags in the commit graph ([d3e813e](https://github.com/kabmo-labs/kabmo/commit/d3e813ebb37023c051efb8a2b7aee34b17a97d43)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **changes:** write restore journal paths in host-native form ([dff4957](https://github.com/kabmo-labs/kabmo/commit/dff4957487dd28586dc9a6c2330929219876ffc3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** recover inline file chips after late workspace or file creation ([dbd5a12](https://github.com/kabmo-labs/kabmo/commit/dbd5a12b8e6473e29e2d4caadebd8075bacf9689)) (thanks [@rajebdev](https://github.com/rajebdev))
* **connect:** surface Tailscale state and legacy paired devices ([3b190c8](https://github.com/kabmo-labs/kabmo/commit/3b190c80a39618be61b5ebb5f483d83727548a31)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** deliver plugin MCP servers to omp and all harnesses ([1eeaed7](https://github.com/kabmo-labs/kabmo/commit/1eeaed7dbd3bb96d628f1575cf010fd9311da29b)) (thanks [@rajebdev](https://github.com/rajebdev))
* report permission-denied workspace folders and declare macOS folder usage ([8059b40](https://github.com/kabmo-labs/kabmo/commit/8059b40f50a70ce8975f79d38e39b6a5a39e7731)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** keep todo panel header and refresh control in tab strip ([e857f52](https://github.com/kabmo-labs/kabmo/commit/e857f52bc6e1c3f53264dda25c15de9b7596390a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.75.0](https://github.com/kabmo-labs/kabmo/compare/v0.74.1...v0.75.0) — 2026-12-16

### Added

* **chat:** recognize every editor viewer in inline file chips ([ca04d42](https://github.com/kabmo-labs/kabmo/commit/ca04d429770c56dc71ab044a23c149325c71bcb1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** open audio files in a native audio viewer ([f6197c4](https://github.com/kabmo-labs/kabmo/commit/f6197c4d83767cb2cb3e9773bb3bc162a622827c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** open MP4 files in a native video viewer ([dbae14b](https://github.com/kabmo-labs/kabmo/commit/dbae14bb8837b3e095ef2847947e50c5157f4eb1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** close a drawer by swiping it back out ([529cadb](https://github.com/kabmo-labs/kabmo/commit/529cadb841d1b2e4a1d63f01a41a64bdb7f92c0b)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **icons:** regenerate hue table for audio file icons ([bce631d](https://github.com/kabmo-labs/kabmo/commit/bce631d51c0ff16eacdeff5bc91935831b9f84d5)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.74.1](https://github.com/kabmo-labs/kabmo/compare/v0.74.0...v0.74.1) — 2026-12-16

### Fixed

* **sidebar:** keep sessions whose first message sits past the scan prefix ([295ec12](https://github.com/kabmo-labs/kabmo/commit/295ec121ace7b45b4384ba865a4239a3272c15db)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.74.0](https://github.com/kabmo-labs/kabmo/compare/v0.73.0...v0.74.0) — 2026-12-16

### Added

* **approval:** approve all permission requests for a session ([81013f0](https://github.com/kabmo-labs/kabmo/commit/81013f04db31f7e8c988cdcfe8c5aa28c2b7de29)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **acp:** link omp 19.7 permission patches to their published call ([e9567da](https://github.com/kabmo-labs/kabmo/commit/e9567dac1a305255caf5443fc86690f255d8c153)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.73.0](https://github.com/kabmo-labs/kabmo/compare/v0.72.1...v0.73.0) — 2026-12-15

### Added

* **notifications:** loudness-normalize sounds before volume control ([26932d5](https://github.com/kabmo-labs/kabmo/commit/26932d56bdab6a78035684bdb271f655f9de9233)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** keep native notification sounds in sync with selection ([d72771e](https://github.com/kabmo-labs/kabmo/commit/d72771e23fb8d880e799410961fb318c3e97860c)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.72.1](https://github.com/kabmo-labs/kabmo/compare/v0.72.0...v0.72.1) — 2026-12-15

### Changed

* **fs:** move the capped file walk into its own route module ([955bc00](https://github.com/kabmo-labs/kabmo/commit/955bc00634ab168c428dfe71008cb56479b7f78c)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** drop the tui outcome connector when nothing precedes it ([cf90fa5](https://github.com/kabmo-labs/kabmo/commit/cf90fa5833f1118b49cb32837fc4e1c308ae4453)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** retheme default drawio paint in dark mode ([4362045](https://github.com/kabmo-labs/kabmo/commit/43620452c223dd6840e792e26ade7f909d859fd1)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#000000](https://github.com/kabmo-labs/kabmo/issues/000000)
* **linux:** destructure the preset sound as bytes and name ([6a3c7bb](https://github.com/kabmo-labs/kabmo/commit/6a3c7bbcb2c2de2adee7e37412d75137440cefc8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** play selected sounds in native shell banners ([cac1a6c](https://github.com/kabmo-labs/kabmo/commit/cac1a6ce7e842d3e8d3d28562ab34153d1aa644c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** show dot folders in the repo folder picker ([4d231e4](https://github.com/kabmo-labs/kabmo/commit/4d231e41a44206eaba390fd2255016a8d4e7c88d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.72.0](https://github.com/kabmo-labs/kabmo/compare/v0.71.0...v0.72.0) — 2026-12-14

### Added

* **chat:** render pending steering rows below the live assistant stream ([2188e56](https://github.com/kabmo-labs/kabmo/commit/2188e566009a19bf695ed206d0faab4820df5c44)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** middle-ellipsis long filenames to show both ends ([5520178](https://github.com/kabmo-labs/kabmo/commit/55201780620b453ac2d6a63db757ec30aced61e3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** add tabs to the full-screen editor and diff ([567f346](https://github.com/kabmo-labs/kabmo/commit/567f346dcd400881d8b3acb76d5ad7143980e331)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** stack folder name above session title in header ([ec65d5b](https://github.com/kabmo-labs/kabmo/commit/ec65d5bb11fec45d83e49ad92ed4c87729d09add)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** add console notification sound volume control ([76542a5](https://github.com/kabmo-labs/kabmo/commit/76542a5cafec5519909dc91a02aae783566a4150)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** add done and wait-answer sound pickers with 10 presets and saved uploads ([81fdc57](https://github.com/kabmo-labs/kabmo/commit/81fdc5739c0efa22ba9cfa3e72f5e6fd234df28e)) (thanks [@rajebdev](https://github.com/rajebdev))
* swap mobile Send and Stop while a run is in flight ([1685834](https://github.com/kabmo-labs/kabmo/commit/168583443fac0bb3497927f27acf865c1ceb123a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **download:** serve every native shell download as an HTTP attachment ([bfb2481](https://github.com/kabmo-labs/kabmo/commit/bfb2481b58aeff99c65842acbacdf0198599aa1f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** keep filename full and middle-ellipsis the path in flat list ([14dd5b4](https://github.com/kabmo-labs/kabmo/commit/14dd5b4b7a5a276fc748d3f60c5f09398d0bd091)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** match editor and diff tabs to the desktop pane ([d1d9f5a](https://github.com/kabmo-labs/kabmo/commit/d1d9f5a945c01712e9882bf152a7ab1701adedc5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** show active server label on the drawer server button ([21b1ad6](https://github.com/kabmo-labs/kabmo/commit/21b1ad6af6ecff12d51c5ebc2fa8197546bc89ed)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** keep provider model names and prices visible ([1697106](https://github.com/kabmo-labs/kabmo/commit/1697106575429692d5e51f98f3f59caee89da8d1)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.71.0](https://github.com/kabmo-labs/kabmo/compare/v0.70.1...v0.71.0) — 2026-12-14

### Added

* **markdown:** add GFM footnotes, blockquotes and settled mermaid rendering ([81f21f5](https://github.com/kabmo-labs/kabmo/commit/81f21f5df36712213d610f89907e699eba13f6a3)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** lead the tui outcome with a dot and show the facts dot only on a cut subject ([89fbe35](https://github.com/kabmo-labs/kabmo/commit/89fbe35c9c6fb58e4ead22ac639a8d85e5144d7d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** drain the login PTY before freezing its output ([307a89c](https://github.com/kabmo-labs/kabmo/commit/307a89c5eac1d73d19a5743ea630054dd84fbad2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tool-render:** start every tool card header title with a capital ([3fab50c](https://github.com/kabmo-labs/kabmo/commit/3fab50c5f01c5d1ee5854fbd53e2b2a38a863fb3)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.70.1](https://github.com/kabmo-labs/kabmo/compare/v0.70.0...v0.70.1) — 2026-12-14

### Fixed

* **ci:** wait for npm's review instead of reporting a release that is not on the registry ([052e37c](https://github.com/kabmo-labs/kabmo/commit/052e37c011eca2c0d907c8226c38645556b807eb)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [npm/cli#9889](https://github.com/npm/cli/issues/9889)

## [0.70.0](https://github.com/kabmo-labs/kabmo/compare/v0.69.0...v0.70.0) — 2026-12-14

### Added

* **workspace:** add custom folder selection to the repo picker ([c69662c](https://github.com/kabmo-labs/kabmo/commit/c69662cac7ce53e4d36bc998a836fa339e2b5141)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **diff-panel:** stopped a spread-out edit from reporting the whole span ([e3e6b8b](https://github.com/kabmo-labs/kabmo/commit/e3e6b8b22687f1774527b7bf0c6c0196a9b5ac0a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.69.0](https://github.com/kabmo-labs/kabmo/compare/v0.68.0...v0.69.0) — 2026-12-13

### Added

* **mobile:** animate drawer swipes and win the Android edge-back gesture ([661c8bb](https://github.com/kabmo-labs/kabmo/commit/661c8bb8ee43d007ded6902fbd916e6d6af31ab9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.68.0](https://github.com/kabmo-labs/kabmo/compare/v0.67.0...v0.68.0) — 2026-12-13

### Added

* **chat:** label the video_read tool activity ([8999a8e](https://github.com/kabmo-labs/kabmo/commit/8999a8efe1a042613509c8759f31386c1ed7f337)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** open sidebars with horizontal swipes on the main screen ([0207f12](https://github.com/kabmo-labs/kabmo/commit/0207f123dc4561eedf794870411feb4483449fb1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** show each model's share of a shared allowance ([d9b137a](https://github.com/kabmo-labs/kabmo/commit/d9b137ada799d771b56c0f155b374bee1b0b98d0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** show every saved harness account ([4d803e3](https://github.com/kabmo-labs/kabmo/commit/4d803e37656b59136229a86144acd1d4a5182bf9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** surface omp OAuth logins and account identity ([596b805](https://github.com/kabmo-labs/kabmo/commit/596b805c17d9ea65e648729654693ea3dc965695)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **connect:** advertise the Tailscale port that Serve actually published ([9764b52](https://github.com/kabmo-labs/kabmo/commit/9764b52c35d44cd83436ee9d58bbb3962177fecb)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#4](https://github.com/kabmo-labs/kabmo/issues/4)
* **harness:** recover a chat whose saved account row was lost ([3cced46](https://github.com/kabmo-labs/kabmo/commit/3cced466f177bc1f7b45ea3745a0dffffcd1ee4e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.67.0](https://github.com/kabmo-labs/kabmo/compare/v0.66.0...v0.67.0) — 2026-12-11

### Added

* **composer:** shrink the docked composer while reading back on desktop ([6202670](https://github.com/kabmo-labs/kabmo/commit/6202670e84e0e2ae95e6ea51bf6c1612b02a05fe)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.66.0](https://github.com/kabmo-labs/kabmo/compare/v0.65.0...v0.66.0) — 2026-12-10

### Added

* **chat:** add omp TUI parity for sessions, context, and commands ([1914dab](https://github.com/kabmo-labs/kabmo/commit/1914dab5e7b6d52afaf800439bcf78bd0d8e47a3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** complete words with omp's ghost suffix ([b066559](https://github.com/kabmo-labs/kabmo/commit/b0665597d7e3bdfbcff61e9a0d4a34dd15d25634)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** add the SSH FS plugin ([af13a9f](https://github.com/kabmo-labs/kabmo/commit/af13a9fdad4606009da67be742b4b7d92d77289f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugin-platform:** publish the http capability and the MenuItem type ([f82c284](https://github.com/kabmo-labs/kabmo/commit/f82c2848b3fb246a3dcb6611339c3cda6831a354)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **sidebar,chat,fs,todos:** cut repeated reads on hot paths ([6ccc8fd](https://github.com/kabmo-labs/kabmo/commit/6ccc8fd83cf417c7a225c04851248f368c6dcdbf)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** keep a reloaded transcript when get_tree names no leaf ([259d043](https://github.com/kabmo-labs/kabmo/commit/259d04384a3373d69410922ae3cdb91c7b1dc2f0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** make the tui outcome label toggle the tool row ([8e86367](https://github.com/kabmo-labs/kabmo/commit/8e8636760b7c7c1cb439bad6fec34f3545c6118c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **desktop:** align the macOS traffic lights with the app name row ([e24343f](https://github.com/kabmo-labs/kabmo/commit/e24343f70aedae04443ad48ea977544e1b113ff4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** restore the tab close control to the trailing edge ([2a2ac3c](https://github.com/kabmo-labs/kabmo/commit/2a2ac3c9a0d9e1f0da21975594e292eea6fd4dc6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** keep Tailwind's properties layer from overriding utilities ([93dad11](https://github.com/kabmo-labs/kabmo/commit/93dad112c2951f9ca8b425edd984f32e7a312078)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.65.0](https://github.com/kabmo-labs/kabmo/compare/v0.64.0...v0.65.0) — 2026-12-09

### Added

* **composer:** put Stop beside the phone draft and the mic in the toolbar ([256114e](https://github.com/kabmo-labs/kabmo/commit/256114e4b9fa3117421f897fa9408534075d3ac2)) (thanks [@rajebdev](https://github.com/rajebdev))
* confirm bulk replaces in the search panel and editor ([9805da9](https://github.com/kabmo-labs/kabmo/commit/9805da9d61cc7098cf4afafd6f85e9b1f647d751)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** navigate symbols with a ⌘/Ctrl-click menu ([40ccc88](https://github.com/kabmo-labs/kabmo/commit/40ccc88c45431ea458fbbd1c4345681f806b6f59)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** show the active branch beside the repo picker ([6558504](https://github.com/kabmo-labs/kabmo/commit/655850490eb59bc87f99611d38d145427499dc4f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** reveal hidden side columns on edge hover ([ad0c11f](https://github.com/kabmo-labs/kabmo/commit/ad0c11f6490547d971e218ba8f4ac995b6c74cf0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** hide account badge when the owner is the only account ([6986f99](https://github.com/kabmo-labs/kabmo/commit/6986f9926bdae0dd9f4868bae4f0d8598325c5e0)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **desktop:** centre the macOS traffic lights in the page header ([8a88832](https://github.com/kabmo-labs/kabmo/commit/8a8883296a143eca766f322597e6dba2e8133c52)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** move the tab close button before the icon and reveal the active tab ([7d23129](https://github.com/kabmo-labs/kabmo/commit/7d2312990f04a518bd0030747bdfa4a2c42235bf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** center the collapsed outline header ([1854d14](https://github.com/kabmo-labs/kabmo/commit/1854d1453656a30973cd20e389b4e4fc147d4dee)) (thanks [@rajebdev](https://github.com/rajebdev))
* **outline:** keep members whose brace opens on the next line ([d8b3a73](https://github.com/kabmo-labs/kabmo/commit/d8b3a73fd0b8375e9311a275c3f04f408b9cee12)) (thanks [@rajebdev](https://github.com/rajebdev))
* **search:** size the streaming notice and result list at 11px ([212f949](https://github.com/kabmo-labs/kabmo/commit/212f94966074a2b1ee008335a725927341fffbfa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **search:** stop the search panel freezing while results stream ([891af82](https://github.com/kabmo-labs/kabmo/commit/891af821b64f9725a888fd486a407281441e979e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** aligned sidebar footer sign out with the header control ([f9612c8](https://github.com/kabmo-labs/kabmo/commit/f9612c80caca85c6f7b2e9f42ea8cd709ead7f69)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.64.0](https://github.com/kabmo-labs/kabmo/compare/v0.63.1...v0.64.0) — 2026-12-08

### Added

* **search:** include ignored and hidden paths ([1f5e2b4](https://github.com/kabmo-labs/kabmo/commit/1f5e2b44fc5dc0d6da851a1f7fab088c3ff53544)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** render MCP tools invoked through bash as MCP cards ([8efdeee](https://github.com/kabmo-labs/kabmo/commit/8efdeee66a6ccdfc45e4f73029473639b70d5958)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** end the navbar row on the right-side toggle, after context ([531bf54](https://github.com/kabmo-labs/kabmo/commit/531bf54c3ffb784f73ea2baa6c3763195ba23b7f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **search:** keep the package launcher out of the native rg slot ([be236ed](https://github.com/kabmo-labs/kabmo/commit/be236ed60702ebf5204ea07c56d23ba849210657)) (thanks [@rajebdev](https://github.com/rajebdev))
* **search:** match whole-word queries whose edges are quotes ([7b67860](https://github.com/kabmo-labs/kabmo/commit/7b678608bec73b0e31d432f9f3fe52d4796d5909)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.63.1](https://github.com/kabmo-labs/kabmo/compare/v0.63.0...v0.63.1) — 2026-12-07

### Fixed

* **layout:** sit the sidebar footer version stamp on the footer text line ([1465e16](https://github.com/kabmo-labs/kabmo/commit/1465e16bc5dbd6b58e7d73587258d80f780943b1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** put the floating phone cards inside the safe area ([7817aed](https://github.com/kabmo-labs/kabmo/commit/7817aed6de8f7f068d25c83a2772e33ad23ed3c0)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.63.0](https://github.com/kabmo-labs/kabmo/compare/v0.62.1...v0.63.0) — 2026-12-07

### Added

* **auth:** switch accounts from the sidebar footer ([c5aea7d](https://github.com/kabmo-labs/kabmo/commit/c5aea7d3d6e3499e06a50afb64c381037ef8cc37)) (thanks [@rajebdev](https://github.com/rajebdev))
* **kit:** give plugin panels the host's chrome row and refresh control ([2478017](https://github.com/kabmo-labs/kabmo/commit/24780173b8e0e2cbe7d88f33953090004475e2a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** align floating chrome controls and make the turn jump movable ([a6e1cb3](https://github.com/kabmo-labs/kabmo/commit/a6e1cb324401588d120231cb38640433a1650f81)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** add card descriptions to tabs home ([f9f38b6](https://github.com/kabmo-labs/kabmo/commit/f9f38b6e826971a2e557e4f82fe02145cbdf28ea)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** tint marketplace plugin glyphs and match built-in control frames ([8bcc550](https://github.com/kabmo-labs/kabmo/commit/8bcc550b4e6d9ea804ae92fde9b9b522a62f7eaa)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **layout:** remove redundant refresh button from left tabs strip ([5d99587](https://github.com/kabmo-labs/kabmo/commit/5d9958751ae7d67fe28ce29d1686498cfc50147e)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **about:** fade the harness list under the jump control ([ba36f00](https://github.com/kabmo-labs/kabmo/commit/ba36f00a61b8932d7c3bafecef9cc485d1cbdd09)) (thanks [@rajebdev](https://github.com/rajebdev))
* **about:** scroll only the harness list and keep the card header fixed ([75e536f](https://github.com/kabmo-labs/kabmo/commit/75e536f1c547b391f6167eed8735a059c2cfee6d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** align the tui tool outcome beside the toggle ([d0ee90f](https://github.com/kabmo-labs/kabmo/commit/d0ee90f8f7a6352b60ed2ddd89c574a325d09744)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** match the tui outcome font to the status line ([6e1ce32](https://github.com/kabmo-labs/kabmo/commit/6e1ce3208edf99265b88f59a35cfae6a89454fa3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** repair the release gate's ceiling, footer text and relay wait ([2a976a9](https://github.com/kabmo-labs/kabmo/commit/2a976a9e1a73536336ab5150b11959b735646bc0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** stop test suites leaking a stubbed fetch, and split the panel-width ceiling ([12a7b8a](https://github.com/kabmo-labs/kabmo/commit/12a7b8a798e40d24daf634f46321fd8b1446b852)) (thanks [@rajebdev](https://github.com/rajebdev))
* **client:** stop a plugin panel repeating its own title under the tab strip ([c266cfc](https://github.com/kabmo-labs/kabmo/commit/c266cfcec09cbc701a74739631b554aac9c7432a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diff:** keep collapsed unchanged gaps when a unified pair is re-stated ([383aacf](https://github.com/kabmo-labs/kabmo/commit/383aacfdc909e46f29dc17fd0c41161abd91e56f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **history:** draw the selected mode as a pill around its glyph ([474f14b](https://github.com/kabmo-labs/kabmo/commit/474f14bc195c09814f8880c0732a9bc9ff280fda)) (thanks [@rajebdev](https://github.com/rajebdev))
* **kit:** make the plugin components safe for the states a panel reaches ([97a16dc](https://github.com/kabmo-labs/kabmo/commit/97a16dc9dee9ff09e6b5daadbe353da5095f376f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** make the session drawer footer card mirror its title card ([a1ed4ae](https://github.com/kabmo-labs/kabmo/commit/a1ed4aeb8b1a42250b2065dda4176d53b9305963)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** align the marketplace panels with the built-in views ([d0ef41d](https://github.com/kabmo-labs/kabmo/commit/d0ef41d7362705914c138b84215e6122775134c4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** open plugin panels at the right panel share and floor every right view at 240 ([a84b200](https://github.com/kabmo-labs/kabmo/commit/a84b200f8423c07a23a72745af62e376851757ae)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.62.1](https://github.com/kabmo-labs/kabmo/compare/v0.62.0...v0.62.1) — 2026-12-06

### Fixed

* **build:** keep the Tailwind native stack external in the server bundle ([48c7a2b](https://github.com/kabmo-labs/kabmo/commit/48c7a2b78032bb55906f4aa9310f6b295e34dfb2)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.62.0](https://github.com/kabmo-labs/kabmo/compare/v0.61.0...v0.62.0) — 2026-12-06

### Added

* **acp:** show omp's tool intent from _meta ([5c65b66](https://github.com/kabmo-labs/kabmo/commit/5c65b66c4ab1f7e5cee5ca838f2aee55a82c5bb0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **auth:** add multi-account workspaces and per-account connect ([e1dd4c9](https://github.com/kabmo-labs/kabmo/commit/e1dd4c99bed005da6ab9415b2f81a426868cd96f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** default the transcript to the tui tool style ([4da5b7e](https://github.com/kabmo-labs/kabmo/commit/4da5b7eaa0184eb978a2832000c837c7a91e5efa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** move the closed rail's expand toggle out from under native window controls ([6903dc7](https://github.com/kabmo-labs/kabmo/commit/6903dc7cffa536ed3286b84c1dd8a45b2e701409)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** connect only the left drawer tabs ([44fc44e](https://github.com/kabmo-labs/kabmo/commit/44fc44ea47a80ad56a45280b696a3cbf377bfc7f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** connect the right drawer tab on floating chrome ([73f8457](https://github.com/kabmo-labs/kabmo/commit/73f84572386ddc9b397e53fd7019403d0e6da14f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugin-ui:** add the shared component kit ([f8154af](https://github.com/kabmo-labs/kabmo/commit/f8154afdb53f714b724225a3186ee280b6e92f41)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugin-ui:** migrate bundled plugins to the shared kit ([91c4ab2](https://github.com/kabmo-labs/kabmo/commit/91c4ab2eb15a0ae8a8670b9b6251624b9a3c81d0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugin-ui:** render plugin panels through the host chrome ([dda5c03](https://github.com/kabmo-labs/kabmo/commit/dda5c036a48a13d9711ae01d61f125d8018002b8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **providers:** render provider icons assigned in models.yml ([55e73fd](https://github.com/kabmo-labs/kabmo/commit/55e73fd65107dbbc3ebed8501835ddf903362c86)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** float the phone chrome and group its chrome cards ([2c63d5c](https://github.com/kabmo-labs/kabmo/commit/2c63d5c9053f2fafd298d512db7ead2ca31f1fc1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** float the phone commit history and graph ([b697257](https://github.com/kabmo-labs/kabmo/commit/b697257e99e3ac2b8e61b3889fdb2f293e027905)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** float the phone settings sheet and editor ([50ef36c](https://github.com/kabmo-labs/kabmo/commit/50ef36c05113d6a18dd879c15392c9b6f3a5cb5c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **viewer:** pinch to zoom the editor and chat image previews ([8473b81](https://github.com/kabmo-labs/kabmo/commit/8473b81576f95355f6523bcc19a6f1b327743186)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** connect desktop tabs and keep mobile chips ([9c8a99f](https://github.com/kabmo-labs/kabmo/commit/9c8a99fa45c6e2f2150d39bef5394dafa6c0bda7)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **plugin:** document the shared kit and host chrome ([a3008bd](https://github.com/kabmo-labs/kabmo/commit/a3008bdc9538d431de857ee12a3ee748497f0669)) (thanks [@rajebdev](https://github.com/rajebdev))
* **readme:** lead with install and recapture the media ([c2add53](https://github.com/kabmo-labs/kabmo/commit/c2add539d30b7db9bd8c1e17c79b636e8b19d5c7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **readme:** recapture the screenshots and recordings ([c340338](https://github.com/kabmo-labs/kabmo/commit/c340338683a65a0252333c49392b89626f7bf86a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **appearance:** restore hairline as the default border style ([1f23c47](https://github.com/kabmo-labs/kabmo/commit/1f23c479beedcf5bac4b948b9963c98db0b187a5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep prompt delivery in the session it was typed in ([d9b1a3e](https://github.com/kabmo-labs/kabmo/commit/d9b1a3ebd9cac68c01d009cbc0e453691e289456)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep the first transcript row clear of the session title ([2c4980e](https://github.com/kabmo-labs/kabmo/commit/2c4980e2a54f1f2e2c4637d2eab7bfcbf8db9996)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep the wide column width through the CSS bundle ([353a5d9](https://github.com/kabmo-labs/kabmo/commit/353a5d9f848ac543605862cb79c2ca59f63699e9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** reload a re-opened image instead of reusing the decoded frame ([774d5b0](https://github.com/kabmo-labs/kabmo/commit/774d5b0b82b29d5ec95669bdb74872029902df5e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **glass:** blend the session title into the frosted plane ([ced86f6](https://github.com/kabmo-labs/kabmo/commit/ced86f6c39fddff1fe807278e307f550cfc5b1a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** spawn the update worker with the toolchain PATH ([d8ca003](https://github.com/kabmo-labs/kabmo/commit/d8ca0030fcea963c4c1abc9ee3c2353156b7bfa1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** keep the sidebar footer on one icon-first row ([127b499](https://github.com/kabmo-labs/kabmo/commit/127b499e518c0aed7bbc493174a8131f8dab6e3b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** show the footer update offer as an icon when narrow ([c220aa3](https://github.com/kabmo-labs/kabmo/commit/c220aa309ca054de4ac4e8529cc4bdec9483f6a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** keep bottom surfaces above the Android navigation bar ([88ba6ab](https://github.com/kabmo-labs/kabmo/commit/88ba6ab2bda43bc5007d4af3935386c3a8633c46)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** let the stretched composer's draft fill the card ([e253caf](https://github.com/kabmo-labs/kabmo/commit/e253caf0c59c75b2debbd78e4167ba563e6e0735)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** match the drawer header and footer cards to the session list ([de56703](https://github.com/kabmo-labs/kabmo/commit/de56703a8b63996541111a52f2933316e9f33fe6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** read spilled tool output from the session local root ([e6accf7](https://github.com/kabmo-labs/kabmo/commit/e6accf7dff54890c5416a3599a671196ad57115b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **providers:** keep hand-set models.yml fields when a provider is edited ([ca80993](https://github.com/kabmo-labs/kabmo/commit/ca809939d9fcba77c1449b438ef5d10f65e12895)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** align workspace folder accent and sticky surface ([bd1f6f0](https://github.com/kabmo-labs/kabmo/commit/bd1f6f056150a8235b34d3b4f73ffc3ac9f8f080)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.61.0](https://github.com/kabmo-labs/kabmo/compare/v0.60.0...v0.61.0) — 2026-12-04

### Added

* **mobile:** connect the drawer tabs to their panel ([583840a](https://github.com/kabmo-labs/kabmo/commit/583840a83a3aaeaecaf9546be622448c41842651)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.60.0](https://github.com/kabmo-labs/kabmo/compare/v0.59.1...v0.60.0) — 2026-12-04

### Added

* **files:** resizable outline section in the Files panel ([4bf0e4f](https://github.com/kabmo-labs/kabmo/commit/4bf0e4fb662aa95bd3d014b767892df728f72380)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** floating desktop chrome with dock rails and connected tabs ([bd7cbe7](https://github.com/kabmo-labs/kabmo/commit/bd7cbe771e5cf9baed27b35d73c1b22b78165780)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.4.2 and regenerate the settings schema ([dfd4f36](https://github.com/kabmo-labs/kabmo/commit/dfd4f3655c23deb53fcdc27618070f81a163a85d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.4.3 and regenerate the settings schema ([db91afc](https://github.com/kabmo-labs/kabmo/commit/db91afc229e2fb5186be961b6d686003bcb725ea)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** ship the floating chrome and preview dock panels ([d338859](https://github.com/kabmo-labs/kabmo/commit/d3388593536342afea272cb26cdc9d1b885f04c1)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **ci:** stabilise the relay, pagination and panel-toggle gates ([790cdba](https://github.com/kabmo-labs/kabmo/commit/790cdbad308ee147e62174e303e06e07f34efbe6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** restore the chrome controls and the full-view exit ([7263557](https://github.com/kabmo-labs/kabmo/commit/726355728141914aaad9e894443366125156b95f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** bound the tabbed left drawer body and compact its strip ([96a8e4e](https://github.com/kabmo-labs/kabmo/commit/96a8e4ed4f88afa9ecd1f87ef0d423abf315a2b2)) (thanks [@rajebdev](https://github.com/rajebdev))
* reduce search panel empty-state text size ([0e941ff](https://github.com/kabmo-labs/kabmo/commit/0e941ff6988dd3119a5f8229fd662b7f839cb9ad)) (thanks [@rajebdev](https://github.com/rajebdev))
* **updates:** give omp update a PATH that resolves its own binary ([2a436ca](https://github.com/kabmo-labs/kabmo/commit/2a436caacce9b6967b0c9affbf8bc1e96edd3014)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.59.1](https://github.com/kabmo-labs/kabmo/compare/v0.59.0...v0.59.1) — 2026-12-03

### Fixed

* **composer:** put the picker close control on the Add provider row ([e73dde5](https://github.com/kabmo-labs/kabmo/commit/e73dde5fc1a0c058973689a832999473cf4855d0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** stop the harness strip scrolling vertically on a phone ([a026c64](https://github.com/kabmo-labs/kabmo/commit/a026c6439590d86ec38eae864fe069f7c185eed4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** align session timestamps with workspace plus button ([f3c01c8](https://github.com/kabmo-labs/kabmo/commit/f3c01c8e279a7da3aeff9a361510963b3d65946b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** align the reveal chevron with the harness mark ([9c42b57](https://github.com/kabmo-labs/kabmo/commit/9c42b5721102fd281f94332503a90d1b7d7d6b96)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** restore the desktop timestamp and actions shared column ([9603ae4](https://github.com/kabmo-labs/kabmo/commit/9603ae4a11796ab98b8e333e38da1e7f80fe455f)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.59.0](https://github.com/kabmo-labs/kabmo/compare/v0.58.1...v0.59.0) — 2026-12-03

### Added

* **ask:** expand clipped answer options with a chevron ([552c9c7](https://github.com/kabmo-labs/kabmo/commit/552c9c7d42c254ad30c3c241ac6e8e41c07ef2fc)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** cap each attachment at 10 MB at attach and send time ([4fe3efb](https://github.com/kabmo-labs/kabmo/commit/4fe3efbab02d13ff1274c4d62ce9e7139ab84f13)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** icon the access mode in the narrow composer ([95f85fb](https://github.com/kabmo-labs/kabmo/commit/95f85fbd4c5096593bec44915a6cd8edf441cad3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** merge thinking level into the model picker ([f97bded](https://github.com/kabmo-labs/kabmo/commit/f97bdeddefc9530133c50cd740b4978d374df1e1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** place the phone mic at the right of the draft ([f519198](https://github.com/kabmo-labs/kabmo/commit/f51919841241e534bc7711a94d144dd559520d06)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** add a configurable session page size ([804344a](https://github.com/kabmo-labs/kabmo/commit/804344a25948e4c9d5a1e31f9449abc96ca051b5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** pin sessions to the top of their folder ([cc41759](https://github.com/kabmo-labs/kabmo/commit/cc417592fe2c9cf127a9fa69e576f559f8d06e76)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** add per-folder workspace panel sessions ([f5008dc](https://github.com/kabmo-labs/kabmo/commit/f5008dc8e35521dcadaad4fae9917bfa5574fc1a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **composer:** remove dividers flanking Access Control in the toolbar ([06b3867](https://github.com/kabmo-labs/kabmo/commit/06b38670c496e602005b5be421d71cb811c6e0e4)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **appearance:** keep the chat transcript rules in borderless ([fb92257](https://github.com/kabmo-labs/kabmo/commit/fb922576bdf7ded0a9214d81c67c88d7586108d9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** link inline code only when its file exists ([5eb4b01](https://github.com/kabmo-labs/kabmo/commit/5eb4b01d926625a751618147076acc47f929cd2e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** render measured harness tools instead of raw JSON ([0e616b7](https://github.com/kabmo-labs/kabmo/commit/0e616b7647d9bc097f6a98cc1e8731386bf9ee2f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** start the tui answer on the tool row's edge ([0476fb7](https://github.com/kabmo-labs/kabmo/commit/0476fb767fd6d64c4157e093064d611fe766e278)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** align the phone mode chips and place the wait pick before them ([038306b](https://github.com/kabmo-labs/kabmo/commit/038306bd3a4fd5ceccff08c593b2a9490fd4802d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** align the trailing actions and the draft on one column ([d588c8f](https://github.com/kabmo-labs/kabmo/commit/d588c8f60b256a463e0f13a822b69abba68fcdd9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** give the model picker one chrome rhythm ([361ece7](https://github.com/kabmo-labs/kabmo/commit/361ece7b49b363b99cbcc7c3692e31ab49019992)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#0000](https://github.com/kabmo-labs/kabmo/issues/0000)
* **composer:** hide placeholder while the textarea has focus ([5c10708](https://github.com/kabmo-labs/kabmo/commit/5c107081a590d110572ea9b427c41ed02e7e859e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** keep the card radius when the desktop composer expands ([c213f48](https://github.com/kabmo-labs/kabmo/commit/c213f488c0f2290360429a4c2e9587b6aa6c90b1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** keep the model wider than the provider in the trigger label ([7abeca6](https://github.com/kabmo-labs/kabmo/commit/7abeca6e8b809dbb9de9bad55d7c02eb6fcb20b7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** show the goal strip's live phase instead of omp's durable status ([fd4005d](https://github.com/kabmo-labs/kabmo/commit/fd4005db68119ac63b295caee2cea05fc067f4ab)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** shrink-wrap active Plan/Goal fill inside the 44px touch target ([2626a10](https://github.com/kabmo-labs/kabmo/commit/2626a10564ca40923e66d15f3c514e6d7b64fecd)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** stop capping the provider name in the model trigger ([3e0409b](https://github.com/kabmo-labs/kabmo/commit/3e0409bf17455403d93d96f6c89f0a0fb0ce4f6e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **e2e:** stop the review spec from toggling a restored review mode off ([b91e5fd](https://github.com/kabmo-labs/kabmo/commit/b91e5fddf854dccb8a3ae57d2e5ac4e89470fd95)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** stretch the editor and right panel in one pass on compact/full ([a80a34c](https://github.com/kabmo-labs/kabmo/commit/a80a34cbb7ce3971ca6515b7572c0cc7e53505f1)) (thanks [@rajebdev](https://github.com/rajebdev))
* render per-word ** decoration as text, not asterisks ([01ce0ad](https://github.com/kabmo-labs/kabmo/commit/01ce0ad9722916c160447cd073690a0d578a8c0c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** keep a live ACP chat at the top of the session list ([7d6cfe1](https://github.com/kabmo-labs/kabmo/commit/7d6cfe19c65eb797ed10da6299f7ff666e10664a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** stop the cloudflared argv wait from missing its own file ([bea63b9](https://github.com/kabmo-labs/kabmo/commit/bea63b97999bf6be833ba4517dbc02aca654566e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.58.1](https://github.com/kabmo-labs/kabmo/compare/v0.58.0...v0.58.1) — 2026-12-02

### Fixed

* **acp:** restore todos and plans from pre-snapshot sessions ([ad05c4c](https://github.com/kabmo-labs/kabmo/commit/ad05c4c8afac3fac805e44c234395ca4f20ce0a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** clamp the composer's mobile dropdowns inside the viewport ([48294d0](https://github.com/kabmo-labs/kabmo/commit/48294d039d98056251aec3e45c5b5dd92525a11e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** draw thinking's toggle as the TUI navigator glyph ([0642eab](https://github.com/kabmo-labs/kabmo/commit/0642eab4c4015e5b5325617d8434e99de0f665f9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** hid orchestration contract body and rendered delegate outcomes as system notices ([71746ab](https://github.com/kabmo-labs/kabmo/commit/71746ab46e6415f4d93fb61a7a10ae71f4f1d7d4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep the full-output chip left of the row toggle ([a7eface](https://github.com/kabmo-labs/kabmo/commit/a7eface68f6b89b696fd5b9106a2c0fd2c71b06c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** show the full-output chip as an icon on the phone ([8e99834](https://github.com/kabmo-labs/kabmo/commit/8e99834c859203de3f48fa85b286ad6c50e168b3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** moved an ACP agent's permission ladder into Access Control ([71b7f77](https://github.com/kabmo-labs/kabmo/commit/71b7f779b6f6745ab266f576d56506d67aa5d030)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** align the touch session rail with the workspace header ([96ca676](https://github.com/kabmo-labs/kabmo/commit/96ca676750f04d91adf7fdd34c14df9d9cc301e7)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.58.0](https://github.com/kabmo-labs/kabmo/compare/v0.57.1...v0.58.0) — 2026-12-02

### Added

* **acp:** connect tool-only todos and markdown plans to panels ([ff6f155](https://github.com/kabmo-labs/kabmo/commit/ff6f155391caa2a8b0aa971effff17151977592e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** render and retain TODO plans across harnesses ([ae7a349](https://github.com/kabmo-labs/kabmo/commit/ae7a349e37e02dd05f34eec90bd180a034da0625)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.4.1 and regenerate the settings schema ([ebab94a](https://github.com/kabmo-labs/kabmo/commit/ebab94a0365e26a148355c7f72cbdbbd579c907b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** show the mobile branch chevron on the trailing rail ([6658446](https://github.com/kabmo-labs/kabmo/commit/6658446349e84cca4af7205d6226566dc47c5a11)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** let users save their own palettes ([d81c7f2](https://github.com/kabmo-labs/kabmo/commit/d81c7f2693269c9192cc8b80aae66dbeb0b98784)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** preview a custom palette live while editing ([798bf75](https://github.com/kabmo-labs/kabmo/commit/798bf7543b0f61b37ea642310fddadb69c461da5)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **accounts:** move the accounts panel state into a hook ([837168e](https://github.com/kabmo-labs/kabmo/commit/837168e35abd1a78c3e55018fc6595a0e539c102)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** hide harness tabs once a chat owns its harness ([1c6e181](https://github.com/kabmo-labs/kabmo/commit/1c6e181bb8b6a02a0fbaf970f30e9379121218b3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** sign Antigravity accounts into their own HOME ([f7d5609](https://github.com/kabmo-labs/kabmo/commit/f7d5609004adad933cfed8eb06476f01393f2bd1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** make signal and muted text pass WCAG AA in every palette ([53f5a33](https://github.com/kabmo-labs/kabmo/commit/53f5a33f2b67d780a4419602c77e4e83065e0da3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** keep a subject-less tui row's outcome at the right edge ([05f4379](https://github.com/kabmo-labs/kabmo/commit/05f4379a035099495cf523ec93db679bd46433ef)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.57.1](https://github.com/kabmo-labs/kabmo/compare/v0.57.0...v0.57.1) — 2026-12-01

### Fixed

* **dictation:** stop a Windows pipe race from failing the gates ([68ad199](https://github.com/kabmo-labs/kabmo/commit/68ad199d132e2b7ccbeb074dc7408f7a018f8d9f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** right-align the tui status line's trailing labels ([2512996](https://github.com/kabmo-labs/kabmo/commit/25129961c89604783c1a6a1fb476a1f89ccdc9ec)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.57.0](https://github.com/kabmo-labs/kabmo/compare/v0.56.0...v0.57.0) — 2026-12-01

### Added

* **ask:** adopt omp 19.4.0 booldeck swipe cards in the timeline ([f7428f3](https://github.com/kabmo-labs/kabmo/commit/f7428f3407836b91c9a9b6841f411128b07bd72e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.56.0](https://github.com/kabmo-labs/kabmo/compare/v0.55.0...v0.56.0) — 2026-11-30

### Added

* **acp:** answer ACP asks from the chat card ([2199b24](https://github.com/kabmo-labs/kabmo/commit/2199b247e6220d39136588fbab1dbc54a9d7230a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **acp:** render codex MCP, web-search and git-patch tool calls ([cbad3a2](https://github.com/kabmo-labs/kabmo/commit/cbad3a252b3ed084d7285bb5068ca3eb3de163ec)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** skip a last session another instance is writing ([4c0d8b7](https://github.com/kabmo-labs/kabmo/commit/4c0d8b78c57a2fe7d767f2c70f0b2e2d91511e12)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** render the tui status line in the transcript font and pack it ([985eb68](https://github.com/kabmo-labs/kabmo/commit/985eb68f3f8ec62ec13246707052d4b12ac60abb)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.55.0](https://github.com/kabmo-labs/kabmo/compare/v0.54.0...v0.55.0) — 2026-11-30

### Added

* **omp:** bump the pin to 19.3.0 and adopt its activity, provider and guard changes ([355cb76](https://github.com/kabmo-labs/kabmo/commit/355cb76b53bae31704c4d1f379fc79b8f15f55db)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** render the agent-control tools with their own panel ([33298ad](https://github.com/kabmo-labs/kabmo/commit/33298ad3e7ba8b62802d3c8f733f97b2bde16e39)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** render ACP terminal output and subagent messages ([ec01418](https://github.com/kabmo-labs/kabmo/commit/ec01418d0531424292dd00466fc298f03a482865)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tool-render:** render opencode MCP tools, question and shell headers ([df22b20](https://github.com/kabmo-labs/kabmo/commit/df22b200d04e62b8ea59311859dd8ec4e54b898e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.54.0](https://github.com/kabmo-labs/kabmo/compare/v0.53.2...v0.54.0) — 2026-11-28

### Added

* **omp:** bump the pin to 19.2.1 and adopt its background-reaping row ([cf55e3b](https://github.com/kabmo-labs/kabmo/commit/cf55e3be375ea997552d7d4eed9cc58094a32806)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** resume the last opened session on native cold start ([c7a0dbf](https://github.com/kabmo-labs/kabmo/commit/c7a0dbf86b4bd16a97d42be87d8809a1169c5d9e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.53.2](https://github.com/kabmo-labs/kabmo/compare/v0.53.1...v0.53.2) — 2026-11-27

### Fixed

* **workspace:** keep the selected repo in the picker while discovery runs ([b122216](https://github.com/kabmo-labs/kabmo/commit/b1222160320f31e1f5877c4978e91c890c5d447d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.53.1](https://github.com/kabmo-labs/kabmo/compare/v0.53.0...v0.53.1) — 2026-11-27

### Fixed

* **chat:** spawn a new chat in the workspace it was started from ([44d6491](https://github.com/kabmo-labs/kabmo/commit/44d6491ddc3b2ed0fc097f022b39061e294b8394)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** stop dimming a root with rules from the repository above it ([dfdbfe4](https://github.com/kabmo-labs/kabmo/commit/dfdbfe44d1eb81428ca7afd0ffeaeb3bb917ae5a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tts:** play speech chunks without a boundary gap ([656d85d](https://github.com/kabmo-labs/kabmo/commit/656d85da9ca2f34d6ff07a7a5072dbe81aab8f2d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.53.0](https://github.com/kabmo-labs/kabmo/compare/v0.52.0...v0.53.0) — 2026-11-26

### Added

* **packages:** publish the 31-package prefix-family layout ([46234d8](https://github.com/kabmo-labs/kabmo/commit/46234d87b9f2d700abd9a83c7afe1651f82307ea)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **acp:** drop the unused effects argument from setAcpMode ([3c8beca](https://github.com/kabmo-labs/kabmo/commit/3c8becab16c52a868b66d4675c20422808c2fc0f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract ACP protocol and frame-mapping packages ([891be99](https://github.com/kabmo-labs/kabmo/commit/891be9922943778f80749bc3e7028a106f355fce)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract ACP session views and prompt formatting ([eafb1b4](https://github.com/kabmo-labs/kabmo/commit/eafb1b440110fca2a1fa433c7bd3fa92f6566a48)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract ACP turn handling into a package ([0b8429e](https://github.com/kabmo-labs/kabmo/commit/0b8429ee55fe7fe174648c346ef5bf5cddbaaba2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract session config and prompt intake into a package ([cd507e7](https://github.com/kabmo-labs/kabmo/commit/cd507e75b9475f46ed71c909cec671ac56b30055)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract the ACP client and transport dependencies ([a3dc95b](https://github.com/kabmo-labs/kabmo/commit/a3dc95b4c2d21827b4897e3a13248deed83914a7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract the command router into a control package ([804a7f2](https://github.com/kabmo-labs/kabmo/commit/804a7f2d3db4cbecad7af59b7ef261d9314ec3e1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** extract the session core into a package ([77022fc](https://github.com/kabmo-labs/kabmo/commit/77022fc8fc885ec0f481ac024c948ace88425a07)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** move the goal, outcome, frames and telemetry into the packages ([aae9ae7](https://github.com/kabmo-labs/kabmo/commit/aae9ae75bb7b0182cd2559f11b6ee4b0e7ec7bc2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** move the whole session cluster into the core package ([6ce08be](https://github.com/kabmo-labs/kabmo/commit/6ce08be5370e615434593dfdbfc74459585bd03c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** package the tool rows so the ACP transcript reader can move ([4fd27e2](https://github.com/kabmo-labs/kabmo/commit/4fd27e26ed25fd2a624a5fc000f557e689c8f8ee)) (thanks [@rajebdev](https://github.com/rajebdev))
* **db:** split the handle from the app's bootstrap ([59e6c0c](https://github.com/kabmo-labs/kabmo/commit/59e6c0ce5e67805fe74a395cc6768587b01749a8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** extract root resolution into a workspace package ([f0c7e89](https://github.com/kabmo-labs/kabmo/commit/f0c7e89edac88a216628242b053a2d5dddcccab7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** package the git runner, the worktree topology, and the session relations ([c289646](https://github.com/kabmo-labs/kabmo/commit/c2896469afaacbc9fdbb7797ad9f67e28b70989c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract launch plans, capabilities, and omp extension lookup ([674ddc7](https://github.com/kabmo-labs/kabmo/commit/674ddc716c83ffd462a5f64b115225b67ff037c5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract leases and the update job contract ([d5ce495](https://github.com/kabmo-labs/kabmo/commit/d5ce4953b8e2c993e9fcda5508f8de3652ed7a5b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract the config store, session rows, and local transcripts ([879af7e](https://github.com/kabmo-labs/kabmo/commit/879af7e2a8604d38d0b2e0586235ab0a984182a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract the harness settings schema ([56ddac6](https://github.com/kabmo-labs/kabmo/commit/56ddac6e6d92ec408d5649b95902d1b36e292fd2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract the provider registry read/write runtime ([c334d23](https://github.com/kabmo-labs/kabmo/commit/c334d23ca4c68d73638693a111a8ac69372ac6b2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** extract the session contract and live registry ([9681aa1](https://github.com/kabmo-labs/kabmo/commit/9681aa151da2f9591d3c5b725162b194e2495b47)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** package the account login, auto-probe, and session delete ([1d7a237](https://github.com/kabmo-labs/kabmo/commit/1d7a2371985a1cf6cd5dbaea797e041b65138ced)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** package the account registry and the session titles ([65c4f8f](https://github.com/kabmo-labs/kabmo/commit/65c4f8ff0d5940329f53f41be88337f41beb3900)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** package the session import and the auto import ([c820b78](https://github.com/kabmo-labs/kabmo/commit/c820b780b87d6371b37a32504976c08878d2e74e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** move the native shells to apps/ and their inputs to assets/ ([727d3f0](https://github.com/kabmo-labs/kabmo/commit/727d3f0c945f0edb96fb1c4e6ef7624047764b82)) (thanks [@rajebdev](https://github.com/rajebdev))
* **lifecycle:** extract process probes and identity into a package ([1bb8f98](https://github.com/kabmo-labs/kabmo/commit/1bb8f983585bcd3acd6d52e59cd56f7b13eeb694)) (thanks [@rajebdev](https://github.com/rajebdev))
* **milestones:** point the tool-render audit at the messages package ([5829ffc](https://github.com/kabmo-labs/kabmo/commit/5829ffc22793f48e3d9be9f0c90a59cef33a760c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** extract CLI lookup, install diagnostics, worktree, and runtime flags ([1f9df35](https://github.com/kabmo-labs/kabmo/commit/1f9df3535eaaf093c2f965f9a2591c3f554de3db)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** extract provider, file, and MCP config into packages ([07688f4](https://github.com/kabmo-labs/kabmo/commit/07688f4b1c40b26c2a0b66a1e733454eb36a5dbe)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** extract the session reader and refresh cadence ([528a985](https://github.com/kabmo-labs/kabmo/commit/528a985eb4c03f8ab5e414e628d369c776184ee6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** import the spawn cwd helper from its own module ([d217d74](https://github.com/kabmo-labs/kabmo/commit/d217d74407a4c91648259691ece6a57d7cc5e48d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** keep the session registry inside the file ceiling ([288c7ef](https://github.com/kabmo-labs/kabmo/commit/288c7ef08222c25a32c107672547d998e1ed1606)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** move the subagent history readers into the subagent package ([3e86706](https://github.com/kabmo-labs/kabmo/commit/3e8670602b93776932a4f96e0a2b674828506e0b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** move the title slot into the session scan package ([b55dd18](https://github.com/kabmo-labs/kabmo/commit/b55dd1836ec3153f868a1d74b26afd184a42fa71)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the deleted-session tombstones, subagent presence, and worktree shapes ([a4a25f6](https://github.com/kabmo-labs/kabmo/commit/a4a25f6bd863f8ed13338ae84ab505a2a815a138)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the goal driver ([128f6f2](https://github.com/kabmo-labs/kabmo/commit/128f6f2b0bc8a35372604b5fa765a701ae38fdd8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the http helper, the session locator, and the mode request ([c06fc76](https://github.com/kabmo-labs/kabmo/commit/c06fc76a05ec36d3186aa34e523bcd24fe41c8f0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the rpc command layer ([e088d44](https://github.com/kabmo-labs/kabmo/commit/e088d44274989b4683b25f2675676ee18382f43c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the rpc process and event layers ([c261769](https://github.com/kabmo-labs/kabmo/commit/c26176911a5575d37c4f1a8c1bf6f53d749d32e0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the session runtime ([6f42ae7](https://github.com/kabmo-labs/kabmo/commit/6f42ae75e8d1b8b64d572e77bed00f29734f2400)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the sidebar labels and the session changes ([c5d083e](https://github.com/kabmo-labs/kabmo/commit/c5d083eae0a3feadcdecb022cf797d183718d109)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** package the sidebar payload behind a live-session port ([829bb5f](https://github.com/kabmo-labs/kabmo/commit/829bb5faad0e1e4924da3e6c50817c481623d371)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** split the rpc command contract out of the app ([138b3e9](https://github.com/kabmo-labs/kabmo/commit/138b3e9161edfd0155246755b2845c248fdbc478)) (thanks [@rajebdev](https://github.com/rajebdev))
* **packages:** extract 38 workspace packages from src ([aa050e7](https://github.com/kabmo-labs/kabmo/commit/aa050e7a765bbc0cb460953bab3733294b5b01e3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **packages:** mark the pure leaf packages side-effect free ([249c79a](https://github.com/kabmo-labs/kabmo/commit/249c79a18bb2825d5ac5f1ffcdfbf3c8f992a877)) (thanks [@rajebdev](https://github.com/rajebdev))
* **paths:** extract Kabmo data directories and path segments ([6025c6d](https://github.com/kabmo-labs/kabmo/commit/6025c6ddeca787b1be0273fd06651516c7ccc20a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **server:** extract the db client, settings store, and omp subagent helpers ([868a8cf](https://github.com/kabmo-labs/kabmo/commit/868a8cf2cb63736dc2b81658649fc0a516984323)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** package the session lifecycle ([8cddbd3](https://github.com/kabmo-labs/kabmo/commit/8cddbd338aaab04311f1b6d6cb25916c6b6aacd1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **state:** extract the realtime signal bus and the session stream state ([8254f6b](https://github.com/kabmo-labs/kabmo/commit/8254f6bf811f720d72c8a641f1527a1c7d8ee69e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **types:** package the app contracts ([37088c8](https://github.com/kabmo-labs/kabmo/commit/37088c84c7e18f1c4209cf07abf52246f77c930a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **build:** read the shells' shared assets from assets/ ([885f9a6](https://github.com/kabmo-labs/kabmo/commit/885f9a6c50b71b8ceb7f5e1f834bed0e3db7e5e9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **release:** point the shell tests and gates at apps/ ([d3163e0](https://github.com/kabmo-labs/kabmo/commit/d3163e0f4b5644f8d43fc56e2c1c3c50cdacb65b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **types:** spell the acp session core paths correctly ([273a09f](https://github.com/kabmo-labs/kabmo/commit/273a09f8dc14bedc80b2e158ba2687a0125bbb55)) (thanks [@rajebdev](https://github.com/rajebdev))
* **voice:** read only the run's final answer aloud ([173c5c8](https://github.com/kabmo-labs/kabmo/commit/173c5c8b8da9d28be5b2896e9d8a0ed843ff3862)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.52.0](https://github.com/kabmo-labs/kabmo/compare/v0.51.0...v0.52.0) — 2026-11-25

### Added

* **omp:** bump the pin to 19.2.0 and relax the ask form's field rules ([f653ea4](https://github.com/kabmo-labs/kabmo/commit/f653ea40208d3ba022507be421cc114d77414629)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.51.0](https://github.com/kabmo-labs/kabmo/compare/v0.50.0...v0.51.0) — 2026-11-25

### Added

* **chat:** open files from inline path chips in the timeline ([af37226](https://github.com/kabmo-labs/kabmo/commit/af37226cd5dd62c64b626425a73b19b0503a011c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tts:** add a local ONNX speech engine with a pickable, downloadable model ([429d732](https://github.com/kabmo-labs/kabmo/commit/429d732f6fe8e6ad57df16a512f6d6b2f891502a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tts:** read answers paragraph by paragraph and pause mid-sentence ([d64a743](https://github.com/kabmo-labs/kabmo/commit/d64a743778c2d536b3a7aed5ddee1c57549c74b2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** replace every native select with one searchable picker ([e31d5cb](https://github.com/kabmo-labs/kabmo/commit/e31d5cbe686344063cde19d2f3817eea61441b0e)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **editor:** keep the font subscription inert when the window is gone ([29fe6d8](https://github.com/kabmo-labs/kabmo/commit/29fe6d8be59e87cf6611f2650abcce9aa5ba0ae3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** normalize a tool call once on the server so every harness renders the same panel ([76c8b94](https://github.com/kabmo-labs/kabmo/commit/76c8b94859e9fb9ac28343d4a14a5f04ca6d1419)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** read the tool name where each ACP adapter puts it ([e67dc45](https://github.com/kabmo-labs/kabmo/commit/e67dc454525494dc80f482a2a2e216d97aeef84c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tts:** repaired Deepgram speech and added its 41-language Flux voices ([7828c25](https://github.com/kabmo-labs/kabmo/commit/7828c2562a412240691350ffd7cd39ffe05b5eda)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.50.0](https://github.com/kabmo-labs/kabmo/compare/v0.49.0...v0.50.0) — 2026-11-25

### Added

* **acp:** continue a chat whose background subagent went silent ([5086e1c](https://github.com/kabmo-labs/kabmo/commit/5086e1c7f27d8cfc9c141e986f09098895966129)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** save and switch Codex, Claude and Antigravity accounts ([df262e0](https://github.com/kabmo-labs/kabmo/commit/df262e07848b5b5fcbc028b715ac6c89a7d3acbf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** make the right-side toggle scope a setting ([36b889d](https://github.com/kabmo-labs/kabmo/commit/36b889d5e266739fd2cb186de6cdb0134e14b4af)) (thanks [@rajebdev](https://github.com/rajebdev))
* **markdown:** straighten ragged ASCII box frames in text code blocks ([bf1f66a](https://github.com/kabmo-labs/kabmo/commit/bf1f66a4912def514c2637ba9dee3ce7617a90ff)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** hide providers without quota by default ([5f84ac6](https://github.com/kabmo-labs/kabmo/commit/5f84ac605f16105634098cb4466a3465fecb9df7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** read Antigravity quota from the local sign-in ([39343a1](https://github.com/kabmo-labs/kabmo/commit/39343a1dabfaa2978df61be1c4ebfaabf26e7134)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** read every harness that records token usage ([9da3e9b](https://github.com/kabmo-labs/kabmo/commit/9da3e9b72b2df0f1b5a4beec0eb0786abfc595a9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **voice:** add Google Gemini TTS engine ([f18b747](https://github.com/kabmo-labs/kabmo/commit/f18b7476e856800c6c65f42fa28260ec535be1a7)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** pause stream auto-scroll while the reader's pointer is active ([cbc978e](https://github.com/kabmo-labs/kabmo/commit/cbc978e8e6c586cdb7d5135f1eb9fef7f491a43e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** keep the right side closed across sessions ([b150c8b](https://github.com/kabmo-labs/kabmo/commit/b150c8b8c06426adaf3df4e764fb8bb51c121ca2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **providers:** make fetched SVG icons decodable ([7845b3d](https://github.com/kabmo-labs/kabmo/commit/7845b3d9a61859101089e6822b7f90bb408786be)) (thanks [@rajebdev](https://github.com/rajebdev))
* **voice:** support Indonesian language and keyless local speech ([9019835](https://github.com/kabmo-labs/kabmo/commit/90198359e43c5d0bb715023ee65a238c47c2314e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.49.0](https://github.com/kabmo-labs/kabmo/compare/v0.48.0...v0.49.0) — 2026-11-24

### Added

* **acp:** track subagent sessions and gate frames by session id ([4405fe6](https://github.com/kabmo-labs/kabmo/commit/4405fe6ff0161e98d224b124cbb8b2c394349b20)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** attach pasted files and write their filenames into the draft ([058d623](https://github.com/kabmo-labs/kabmo/commit/058d6234b67e0614b7657f8702a700ea61cbaf49)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** preview locally referenced images in the transcript ([3c0eff2](https://github.com/kabmo-labs/kabmo/commit/3c0eff2fcd38ab3a190a6ef7c40845419f53d395)) (thanks [@rajebdev](https://github.com/rajebdev))
* **dictation:** made the composer mic transcribe Indonesian and run on external engines ([175f10e](https://github.com/kabmo-labs/kabmo/commit/175f10e20ab78d8df4d400cad0bca18c9af048a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** require the kabmo-plugins- repository prefix and register repositories in marketplace.json ([070ace4](https://github.com/kabmo-labs/kabmo/commit/070ace41a97408378797be066244dd2ba98645ab)) (thanks [@rajebdev](https://github.com/rajebdev))
* **voice:** add spoken answers with footer speaker and autoplay ([1cb4725](https://github.com/kabmo-labs/kabmo/commit/1cb47251e2784894f91f9488ad7e837a42974469)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **acp:** draw a tool card before the prose the agent wrote after it ([be9681c](https://github.com/kabmo-labs/kabmo/commit/be9681c035c4c28d0fcde3d1fdfa753c448b9bba)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** drew the panel for the tool each adapter actually named ([09ba934](https://github.com/kabmo-labs/kabmo/commit/09ba934885c39835a11cc555bde5309c40b76d09)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** store a subagent's standing approval on the parent chat ([711c092](https://github.com/kabmo-labs/kabmo/commit/711c0927e028d0b81d70dcc3eafaf1e392c3eace)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** read omp 19's hunk journal and name why a side is unknown ([0a81d12](https://github.com/kabmo-labs/kabmo/commit/0a81d12e30e477c37e3466a9ecc6fc0d5f673cfa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep the stream following the tail while a run streams ([d7d47e2](https://github.com/kabmo-labs/kabmo/commit/d7d47e27ef31a6586bd476b830d65f02367418ac)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** use the phone layout when a desktop composer is too narrow ([4e7dd89](https://github.com/kabmo-labs/kabmo/commit/4e7dd890c157441be6c8f99a1c6a529040a9c017)) (thanks [@rajebdev](https://github.com/rajebdev))
* **dictation:** named a speech worker that cannot talk to this omp build ([f5b232c](https://github.com/kabmo-labs/kabmo/commit/f5b232cb2b09c243c2af1771ba657c01bd8b389a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **dictation:** recorded from the microphone inside the macOS shell ([7a7ef64](https://github.com/kabmo-labs/kabmo/commit/7a7ef649f763cd05aa1f88709abb3590b312bc99)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** named the plugin install field so a spec stops pinning its hint ([8b70551](https://github.com/kabmo-labs/kabmo/commit/8b705513be5ecbe511c95fcb640c338560c4d1e2)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.48.0](https://github.com/kabmo-labs/kabmo/compare/v0.47.0...v0.48.0) — 2026-11-23

### Added

* **omp:** bump the pin to 19.1.1 and adopt its takeover and todo-backend rows ([6899a2a](https://github.com/kabmo-labs/kabmo/commit/6899a2a482f3ebc56fbfa805aba49a710756f88e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** add Token Harbor allowance card ([0300aaa](https://github.com/kabmo-labs/kabmo/commit/0300aaab959d9578db13d1ffa50a81d1879e2eba)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** read TokenPortal's Rupiah wallet and name Command Code's missing key ([7241984](https://github.com/kabmo-labs/kabmo/commit/7241984e7f2b07e5c1f3e5c5dd08af4a8a00c579)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **client:** keep CodeMirror out of the boot chunk ([e472c47](https://github.com/kabmo-labs/kabmo/commit/e472c470388158b941a53a63493cb7cae562d52b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.47.0](https://github.com/kabmo-labs/kabmo/compare/v0.46.1...v0.47.0) — 2026-11-23

### Added

* **editor:** preview HTML files in a sandboxed frame ([c9ddaf7](https://github.com/kabmo-labs/kabmo/commit/c9ddaf70c3f40d81be1565b8aa7b7a134dec9c6c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **kanban:** a board that drives work, with MCP tools an agent can move cards with ([ccc2108](https://github.com/kabmo-labs/kabmo/commit/ccc210841179aa69e5a4deb7ab1dc93cad07f822)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** fold the composer's selector labels on the composer width ([884fad4](https://github.com/kabmo-labs/kabmo/commit/884fad44609ba2b6a65a67a0721f84f2bd439164)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** align the editor chrome rows with the right panel header ([7908da9](https://github.com/kabmo-labs/kabmo/commit/7908da90f00812ceeb0c4466119dccbe79841cdf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **kanban:** name a broken card's path in board form on every platform ([76770c2](https://github.com/kabmo-labs/kabmo/commit/76770c2ddba734a8f87a13ccbe732232e175511e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** cap the session sidebar at a share of the window ([cff59a8](https://github.com/kabmo-labs/kabmo/commit/cff59a8dd4661c6e7b838df345328c023adfc962)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** drop a workspace panel that cannot fit instead of clipping it ([c91bdcf](https://github.com/kabmo-labs/kabmo/commit/c91bdcf198c0b4099ae18796262c7038d01b2c53)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** keep the right rail while its panel is only closed ([d66ff8a](https://github.com/kabmo-labs/kabmo/commit/d66ff8a73a3c182855d0d47e9c55667e7f4709c3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **router:** read a window without a location as no query string ([f17808c](https://github.com/kabmo-labs/kabmo/commit/f17808ca23f900a61c8a5706b2923b320051589f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** size the theme grid from its pane, not the window ([7d65b32](https://github.com/kabmo-labs/kabmo/commit/7d65b324da141f260f37bb9399a37063058eeda2)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.46.1](https://github.com/kabmo-labs/kabmo/compare/v0.46.0...v0.46.1) — 2026-11-23

### Fixed

* **chat:** stop the timeline flickering when a stream settles ([1a14823](https://github.com/kabmo-labs/kabmo/commit/1a1482331f0694d341e9b466d5c64043aed7f6b4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** keep a fresh session on its catalog ([fa184cf](https://github.com/kabmo-labs/kabmo/commit/fa184cf808b1f408566e1c7572f7a2107c44143e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** keep an explicit open request ahead of the strip ([1623835](https://github.com/kabmo-labs/kabmo/commit/1623835ce32b4cd2018b4b768e169d51e248e7e4)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.46.0](https://github.com/kabmo-labs/kabmo/compare/v0.45.1...v0.46.0) — 2026-11-22

### Added

* **mobile:** gave the phone left drawer its own rail-or-tabs setting ([95f7536](https://github.com/kabmo-labs/kabmo/commit/95f7536a3be36e030c80d38e579482d45c204123)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** one phone chrome row for every surface, and one chrome band per screen ([ee1cabd](https://github.com/kabmo-labs/kabmo/commit/ee1cabd85f98c36d573cda32cb7bb5431d6a300e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.1.0 and adopt its tool commands and ask form ([7da70e1](https://github.com/kabmo-labs/kabmo/commit/7da70e1f80dfa01d89b7ccd0becb569fb20d6f14)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** one header band per phone screen instead of three stacked bars ([f150a32](https://github.com/kabmo-labs/kabmo/commit/f150a32c784a879e013933dd1610da5ecd873ea8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** give every button the same soft press state ([38d2864](https://github.com/kabmo-labs/kabmo/commit/38d2864f8c29ee59bdfc0037d6ec60416eeca30a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **mobile:** leave the right drawer's chrome to the one module that owns it ([0f5c1ba](https://github.com/kabmo-labs/kabmo/commit/0f5c1ba6b872781a3a79cad53a424f1e61eb6d37)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** register the drilled pane's label instead of drawing a second bar ([fdeaa0d](https://github.com/kabmo-labs/kabmo/commit/fdeaa0dbb386e8e8da1bed5e6bc1bbbe705b8922)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** align the attach button with the harness mark ([25fd3e9](https://github.com/kabmo-labs/kabmo/commit/25fd3e97c29b431955075fcfd8c6d9a5aefe5448)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** reveal a view when the header opens a drawer ([67ffcdc](https://github.com/kabmo-labs/kabmo/commit/67ffcdce6829c695ef92d41fbe707eb9134062fa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** keep a closed tab closed when the panel is toggled back ([78274f6](https://github.com/kabmo-labs/kabmo/commit/78274f6d0b5f6f194b7ef573713be90eb32bd67d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** reveal a tab-style column on its view, not its catalog ([f20c5f1](https://github.com/kabmo-labs/kabmo/commit/f20c5f125a2f2cf3d0b657ab6c44345248c82cf4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** close the drill provider around the sheet's panes ([640bf00](https://github.com/kabmo-labs/kabmo/commit/640bf005beec5ef77f55a50eae48e1177907ec9e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** give every centred dialog the same safe-area gutter ([127184e](https://github.com/kabmo-labs/kabmo/commit/127184e7b1905b7709ce39ad5eb66d7dd8605527)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** let a link styled as a control answer a press ([3a4b914](https://github.com/kabmo-labs/kabmo/commit/3a4b9140281b62537b5409d071cff0df2c89d5f6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** make the press state cover every control, not only buttons ([96144f5](https://github.com/kabmo-labs/kabmo/commit/96144f59f5b156dc7d4e74276ed52b890eb607d2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **update:** keep one dismissal in the shell update dialog ([8b60c2e](https://github.com/kabmo-labs/kabmo/commit/8b60c2eb2e4ba1759b2e06e20cab1eabe51e9ead)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.45.1](https://github.com/kabmo-labs/kabmo/compare/v0.45.0...v0.45.1) — 2026-11-21

### Fixed

* **ci:** move every workflow action pin onto a Node 24 runtime ([d3bd956](https://github.com/kabmo-labs/kabmo/commit/d3bd956b8b4dd0095628918b74dbfbd49dadb394)) (thanks [@rajebdev](https://github.com/rajebdev))
* **e2e:** gate the find reload spec on the write that carries the query ([6ad402d](https://github.com/kabmo-labs/kabmo/commit/6ad402d805785c5360e46573286924493a6f26eb)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.45.0](https://github.com/kabmo-labs/kabmo/compare/v0.44.0...v0.45.0) — 2026-11-21

### Added

* **actions:** add the GitHub Actions panel plugin ([ad30a9d](https://github.com/kabmo-labs/kabmo/commit/ad30a9d6cc9444ffba3af0cab12ca5eff3b43e6f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **actions:** drop the navbar readout and the poller that fed it ([9aa28a4](https://github.com/kabmo-labs/kabmo/commit/9aa28a4a46c3f6852cd42cbd4f6a00c1908a2c1e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** dropped the tabs drawer header and aligned the strip with the top navbar ([94c8887](https://github.com/kabmo-labs/kabmo/commit/94c888753904fafa5d68dff9f9bbeee37b1ab190)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** let the phone's right drawer hold only the views you opened ([3ea27dd](https://github.com/kabmo-labs/kabmo/commit/3ea27ddb8eb40b80ba2b7d9e613c0e0453dddabf)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **milestones:** recorded M24, the GitHub Actions viewer ([d5bcd40](https://github.com/kabmo-labs/kabmo/commit/d5bcd40827f12cc9058dcabcaf489cf80ee4f1eb)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **mobile:** hold the classic chip strip to the touch floor ([df9a098](https://github.com/kabmo-labs/kabmo/commit/df9a0980da81a558b2f7fc460166a25754f3bf4b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** stopped the right drawer reopening a tab the user closed ([9f28456](https://github.com/kabmo-labs/kabmo/commit/9f284561679b1838a814d3bf2ff68b149aa3079e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** give a touch device a reachable tab close control ([7b3dd97](https://github.com/kabmo-labs/kabmo/commit/7b3dd97baccba962136dddf2170553fd078ef9c9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.44.0](https://github.com/kabmo-labs/kabmo/compare/v0.43.1...v0.44.0) — 2026-11-20

### Added

* **appearance:** added a borderless rule set behind a presentation setting ([eda7901](https://github.com/kabmo-labs/kabmo/commit/eda7901865fcac95d48ce8364990ee1718192a18)) (thanks [@rajebdev](https://github.com/rajebdev))
* **browser:** gave the user's browser tabs and a two-row toolbar ([11e0edf](https://github.com/kabmo-labs/kabmo/commit/11e0edf0ac82461fa5a5536edab2b49331a03fc1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** made the chat column width draggable and globally stored ([989c041](https://github.com/kabmo-labs/kabmo/commit/989c041429c680447bd4a0aef0cc657239894f26)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** hide the whole right side with one toggle and move the editor switch onto the panel ([7dc31d3](https://github.com/kabmo-labs/kabmo/commit/7dc31d331562b8bbaa25afdb8bba51d8971bd3bc)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-tabs:** let each desktop panel column be navigated by a browser-style tab strip ([4c5bd18](https://github.com/kabmo-labs/kabmo/commit/4c5bd18c007b72d0320ede979604c3e418385cb5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** grouped Appearance into palette, shell and editor panes ([f835e40](https://github.com/kabmo-labs/kabmo/commit/f835e4013521f6e9ec194d6238aafae37d338cde)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** moved the mobile-view switch into the session sidebar footer ([1985905](https://github.com/kabmo-labs/kabmo/commit/19859058cddee5b6adaceb5452363a1491bfed80)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **acp:** deliver the background notice intact, and only for NEW work ([e1d76b0](https://github.com/kabmo-labs/kabmo/commit/e1d76b0c1dbbb79a40f9a3fb206ff25706a1b201)) (thanks [@rajebdev](https://github.com/rajebdev))
* **context-ring:** draw the dial on lucide's grid so it matches the row's icons ([5bf6367](https://github.com/kabmo-labs/kabmo/commit/5bf63672587af623a031088cd2f4d983de4a8f2c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **context-ring:** fill the 24-unit grid at a 2.5-unit stroke so it matches the row ([7f56bbd](https://github.com/kabmo-labs/kabmo/commit/7f56bbd819b77e62e43f59852f91dd82f52ba288)) (thanks [@rajebdev](https://github.com/rajebdev))
* **file-explorer:** painted the folder dot in the same tone as the folder name ([c541713](https://github.com/kabmo-labs/kabmo/commit/c541713ecd73dd3ca3769a93a2d89aa798a55a79)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** open the commit history collapsed and let a row toggle itself ([85c35ce](https://github.com/kabmo-labs/kabmo/commit/85c35ceda6369897e2b0eb85b653d066376bd16d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **header:** let the navbar switch a plugin's entry off ([d5a69ff](https://github.com/kabmo-labs/kabmo/commit/d5a69ffc3c00a189fda479cdc5a30fb2420a3f70)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** use plain panel glyph for both sidebar toggles ([ea9b2c5](https://github.com/kabmo-labs/kabmo/commit/ea9b2c57508c2cedbe5d3348251c2b4f1770c1cf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bumped the pin to 19.0.1 and made the session lease probe platform-correct ([66b20f2](https://github.com/kabmo-labs/kabmo/commit/66b20f2802594926383244153e7f811a7fa979a5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** aligned every pane band to one 4rem rule line ([c410b6c](https://github.com/kabmo-labs/kabmo/commit/c410b6c2e1f8f18a6840892399f5a7c04224b820)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** keep the repo picker label and list readable ([77c9109](https://github.com/kabmo-labs/kabmo/commit/77c910911b1a692c58dd6c07793d4ed24d8d43ba)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.43.1](https://github.com/kabmo-labs/kabmo/compare/v0.43.0...v0.43.1) — 2026-11-20

### Fixed

* **acp:** answer approvals correctly, keep the session, and stop losing context ([48f809a](https://github.com/kabmo-labs/kabmo/commit/48f809ac44911ad17dc0b7da7c0501678567259b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **acp:** recognise a subagent delegation and never miss its work ([d3a5feb](https://github.com/kabmo-labs/kabmo/commit/d3a5febacb42a813a0913e7f2e3023c85c46908b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.43.0](https://github.com/kabmo-labs/kabmo/compare/v0.42.2...v0.43.0) — 2026-11-19

### Added

* **git:** choose the commit identity ([7fe40a8](https://github.com/kabmo-labs/kabmo/commit/7fe40a84e75df33fd266521f0d5357ba986d5e21)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** generate a commit message from the staged change set ([423ffe3](https://github.com/kabmo-labs/kabmo/commit/423ffe3770bec9a8ea4cd5b8c74ec686f81f9335)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** add OmO over the pi-acp bridge ([5de29c2](https://github.com/kabmo-labs/kabmo/commit/5de29c2eaace91a2bb00ab8fd697c309f296c814)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 19.0.0 and adopt its spill, proc and wait shapes ([2f6d6e8](https://github.com/kabmo-labs/kabmo/commit/2f6d6e8546ca77b34c4d1652b4cdc9995ac2c2e4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** add "Add new workspace" to the composer workspace picker ([1491744](https://github.com/kabmo-labs/kabmo/commit/14917445276b8fa76eafd6038feb6997d7c7fefa)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **git:** keep the commit identity in global git config ([9bca535](https://github.com/kabmo-labs/kabmo/commit/9bca5356ce8e31c473ba69f771d74cb8db81012d)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **acp:** read the raw session/update frames in the context panel ([0aab6c5](https://github.com/kabmo-labs/kabmo/commit/0aab6c5f7ad50fa3dcfd69267f607d4ea7ce6f73)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** open a thinking block for the whole live run ([8085e1d](https://github.com/kabmo-labs/kabmo/commit/8085e1d3b516acb6204c12d1d9e96aa152d6279c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** stop the timeline bouncing while a thinking block streams ([37efa9b](https://github.com/kabmo-labs/kabmo/commit/37efa9b7dd1eace059631a60ac56c375371aef60)) (thanks [@rajebdev](https://github.com/rajebdev))
* **command-runner:** kept the panel from re-rendering forever, and made Rescan re-read its runs ([5776e1a](https://github.com/kabmo-labs/kabmo/commit/5776e1a3da1b7fd8bf8a5cfa47a894d05a87a382)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** let Reset to default discard an unsaved prompt ([6119fbf](https://github.com/kabmo-labs/kabmo/commit/6119fbfdb0a3590f48f2ec13b87528d2e36530d3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** show an ACP agent's own servers and resolve its secrets ([b0f411f](https://github.com/kabmo-labs/kabmo/commit/b0f411f82c9428f7b7bede4d285a1461019b5267)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** a panel's refresh re-reads every page it shows ([2273f99](https://github.com/kabmo-labs/kabmo/commit/2273f9997fbf70075b203976755c0f0f22b5aae7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** matched the refresh glyph to the host's RefreshCw ([48fa718](https://github.com/kabmo-labs/kabmo/commit/48fa718665c95d326c0c9af5e3f0697a18e39a6f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **server-control:** offer one local server and let a dead row be removed ([6693f73](https://github.com/kabmo-labs/kabmo/commit/6693f73eb28d492beabe261a8c27a16e62b09305)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** allow one local server per desktop shell ([59c016a](https://github.com/kabmo-labs/kabmo/commit/59c016aa1666bc4d6b106f8021f514dbba91fe6f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** drop the server-control tree through preact, not the DOM ([dff680e](https://github.com/kabmo-labs/kabmo/commit/dff680ef0f4681b8b83e54abc9d05dafd6109824)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** resolve a menu's document from its own panel, not the globals ([dde3e19](https://github.com/kabmo-labs/kabmo/commit/dde3e1976ebfa569a93f863f7d57539722418b14)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** keep the workspace root selectable in the repo picker ([d5ba460](https://github.com/kabmo-labs/kabmo/commit/d5ba460934ab9fd2c63457c73018a2b1ccbed3b9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.42.2](https://github.com/kabmo-labs/kabmo/compare/v0.42.1...v0.42.2) — 2026-11-18

### Fixed

* **sidebar:** keep /skill:-opened chats in the session list ([dd2cf39](https://github.com/kabmo-labs/kabmo/commit/dd2cf3904ea57dc93f830607b2a39879371d3f6a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** give every render style the card's facts and a body for panel-less tools ([829ecda](https://github.com/kabmo-labs/kabmo/commit/829ecda4ac90ed3ed33b5396ac37ea3cae0c1b16)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.42.1](https://github.com/kabmo-labs/kabmo/compare/v0.42.0...v0.42.1) — 2026-11-18

### Fixed

* **chat:** stop a finished session re-arming its run on open ([80a6bcb](https://github.com/kabmo-labs/kabmo/commit/80a6bcbd472bcb323ea313f7b4699b1abda530f9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **orchestration:** report a worker's real failure once, and draw Kabmo's prompts as cards ([a5f6290](https://github.com/kabmo-labs/kabmo/commit/a5f62903c29fc4accb0a5636222599199a51b838)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.42.0](https://github.com/kabmo-labs/kabmo/compare/v0.41.0...v0.42.0) — 2026-11-18

### Added

* **chat:** open read images at full size, including svg and webp ([fa60d8d](https://github.com/kabmo-labs/kabmo/commit/fa60d8d761b9d50edfa56afb14ad2b3a1fb6b090)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.22.2's live-endpoint rows and mask credentials ([423311a](https://github.com/kabmo-labs/kabmo/commit/423311afa3e23293257112bb8f604782b2d2d494)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** filter sessions by harness ([7fc7663](https://github.com/kabmo-labs/kabmo/commit/7fc7663b46156c0f0857d67193ba39eda1013121)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **git-panel:** drive commit detail from selection ([99fb26b](https://github.com/kabmo-labs/kabmo/commit/99fb26b0371f9e754269991a1f37aaa011f024dc)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** read the change list on mount, not only after a run settles ([5f3425a](https://github.com/kabmo-labs/kabmo/commit/5f3425ae5b806c6fb41e92fea6cf862f577a2f4f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** stop the first prompt of a new session rendering twice ([1c1728c](https://github.com/kabmo-labs/kabmo/commit/1c1728c74312f8f22816b19ecf3aa02352a784a0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** record a server-spawned ACP child's transcript ([048d3ff](https://github.com/kabmo-labs/kabmo/commit/048d3fff9c1be1b5f80f2d19aa0374e42380475e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **server-control:** dismiss a failed start and spin the refresh button ([13194bc](https://github.com/kabmo-labs/kabmo/commit/13194bcddb7bd8176f81bafd6dc7d35523ac593d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** start a local server with the PATH the lookup used ([6344b5e](https://github.com/kabmo-labs/kabmo/commit/6344b5ea0849ae93c899b8f61250c1360822ee8e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** align the ⋯ and timestamp with the sort icon ([eb3bb2a](https://github.com/kabmo-labs/kabmo/commit/eb3bb2af65e505f2b81f8b0d0629d94a21eb632e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** page session roots so child sessions do not eat the window ([70244b1](https://github.com/kabmo-labs/kabmo/commit/70244b13f2f862bf46c07727dd81efd494d20f56)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** put the harness filter beside Archived ([67d7a3b](https://github.com/kabmo-labs/kabmo/commit/67d7a3b04792db9c0bd2dc3070a5013f67c0af7c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** stop the search field drawing two clear controls ([992fe4e](https://github.com/kabmo-labs/kabmo/commit/992fe4ee2e8c0cc3bed5471971f0ce8334bf7166)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** copy the canvas selection on every platform's copy path ([20a8c9d](https://github.com/kabmo-labs/kabmo/commit/20a8c9d9bd1a1a21eba13476aed1d06b17280e08)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.41.0](https://github.com/kabmo-labs/kabmo/compare/v0.40.0...v0.41.0) — 2026-11-18

### Added

* **changes:** name an apply_patch payload's paths ([aa7f1b6](https://github.com/kabmo-labs/kabmo/commit/aa7f1b651c6309dc232953608c75e6d18fefb16d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** carry the Kabmo chime on Windows and Linux ([5a556d3](https://github.com/kabmo-labs/kabmo/commit/5a556d33d8b69df9b0a5a94d9d6801386fab409a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** complete the macOS menu bar and give it a page-command bridge ([5708b27](https://github.com/kabmo-labs/kabmo/commit/5708b27f7d5d2bc1bd208e602e3e432bb09e674a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **changes:** split the capture path targets and the shell half of its suite ([b86b290](https://github.com/kabmo-labs/kabmo/commit/b86b2907443cff77cb45ebe9fd1ffc24d79c5dbb)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **changes:** capture an ACP agent's shell tools and arg spellings ([c966cc9](https://github.com/kabmo-labs/kabmo/commit/c966cc9589cfb183b05544b70a34bb3cfbb591be)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** heal a stale macOS notification record on update ([13ef9ca](https://github.com/kabmo-labs/kabmo/commit/13ef9ca383d14ec83beb64471328f602e8e0347b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.40.0](https://github.com/kabmo-labs/kabmo/compare/v0.39.1...v0.40.0) — 2026-11-17

### Added

* **connect:** record and show when a paired device last connected ([eb205dc](https://github.com/kabmo-labs/kabmo/commit/eb205dc67a953e3d9da54cd6339741de1d783cd7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** open the panel and navbar switches on long press ([ea8b760](https://github.com/kabmo-labs/kabmo/commit/ea8b76092b2ab50881f3436f13fd17c09e5376a2)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **command-runner:** hide command files that declare nothing to run ([0836f77](https://github.com/kabmo-labs/kabmo/commit/0836f77538e9ee714bfbd17066c984096b69a2af)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-panel:** drop mobile rects from history modal header controls ([8b84417](https://github.com/kabmo-labs/kabmo/commit/8b84417b4ce772ab5c421de185a537aa1bafcbb2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** keep the active panel chip label on one line ([271d0ef](https://github.com/kabmo-labs/kabmo/commit/271d0efcec2ebc8c0759ff0c4f9f25deec4cbf0d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** version the Apple notification chime names ([44a89ee](https://github.com/kabmo-labs/kabmo/commit/44a89eea3a8ad2e5f240d9c55b8c2e69a27bb279)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** focus the phone's textarea and open its keyboard on panel open ([f7625f1](https://github.com/kabmo-labs/kabmo/commit/f7625f113d7c3ef89e651a262931c207041123ff)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.39.1](https://github.com/kabmo-labs/kabmo/compare/v0.39.0...v0.39.1) — 2026-11-17

### Fixed

* **shells:** keep the splash up when the console never starts ([370cb40](https://github.com/kabmo-labs/kabmo/commit/370cb40854a87ad7a37017d7aa1721e44c885b42)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.39.0](https://github.com/kabmo-labs/kabmo/compare/v0.38.2...v0.39.0) — 2026-11-17

### Added

* **command-runner:** follow a live run's log tail until the reader scrolls up ([f9b3e3d](https://github.com/kabmo-labs/kabmo/commit/f9b3e3d394ac01b37fb3e00094eaec3b604a2faf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **context-usage:** show session token totals in the context popover ([e6276c0](https://github.com/kabmo-labs/kabmo/commit/e6276c001b283d9ec516a50cf529a296d204799c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** guard zcode and antigravity sessions by their transcript ([48bc6e1](https://github.com/kabmo-labs/kabmo/commit/48bc6e1d51ecbb9042c6e48cb1f9e1754a4ef326)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** imported and reopened agent-owned terminal sessions ([e79f870](https://github.com/kabmo-labs/kabmo/commit/e79f87054031df975c15ed81d56f5090bd197996)) (thanks [@rajebdev](https://github.com/rajebdev))
* **navbar:** hide controls from a right-click menu ([71fae44](https://github.com/kabmo-labs/kabmo/commit/71fae44db0317209d488c913f6833dfe576e2b25)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** place built-in panels on the left dock and move any panel by drag ([9abd9fc](https://github.com/kabmo-labs/kabmo/commit/9abd9fc120168314f996bff3745bf98a7d24118b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **session-sidebar:** copy a session id and find it in search ([df3d821](https://github.com/kabmo-labs/kabmo/commit/df3d8215e7fc21ecd96e813a072d85e4519a5c8b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **session-sidebar:** mark the row whose action menu is open ([1207684](https://github.com/kabmo-labs/kabmo/commit/12076842d384bd45ff55e3c38f72c9e21e927846)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** export a session transcript as markdown ([9ed83a4](https://github.com/kabmo-labs/kabmo/commit/9ed83a48e7bf16cc0edd6a57336fa1da3039f304)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** tombstone a deleted session so an import cannot restore it ([d81aeea](https://github.com/kabmo-labs/kabmo/commit/d81aeea636fadbd9f9808e3dff7cad279c96f901)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.21.0's embed row and Phonon TTS ladder ([e8a2220](https://github.com/kabmo-labs/kabmo/commit/e8a2220e8ecdfb301560cdc236c655b739ee9983)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.22.0's disassembler rows ([e0e368b](https://github.com/kabmo-labs/kabmo/commit/e0e368b8e3729115e8cc6a2a88d926e245bf5195)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** show batch delete progress ([5686534](https://github.com/kabmo-labs/kabmo/commit/56865347e36a73593292934f4cf86f06e1c5aef2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** show the build version in the desktop footer ([8ed45bd](https://github.com/kabmo-labs/kabmo/commit/8ed45bdfa59360cad09b68546f0b3694b74a1e5e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tool-renderers:** open eval screenshots in the shared fullscreen viewer ([4eb4fa5](https://github.com/kabmo-labs/kabmo/commit/4eb4fa581e213be83577230d5318f7268c089df9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tray:** added a colour or monochrome tray icon choice ([33d3d15](https://github.com/kabmo-labs/kabmo/commit/33d3d15e05e1b6aee76692051fc91270b56dfd2b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** show every provider as a card in the right panel ([d5ff9fb](https://github.com/kabmo-labs/kabmo/commit/d5ff9fb5a44e87e0349aa9c05cc83dc06831dcaa)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **git-panel:** tidy commit history and graph modals ([80d493d](https://github.com/kabmo-labs/kabmo/commit/80d493d587dfba18f8cbf78c692682a66b01f92f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** share the dsh store lookup with the transcript guard ([c83edf9](https://github.com/kabmo-labs/kabmo/commit/c83edf983baf14d2a4c5b458bcb3b043bb3263a9)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** made background notifications an opt-in switch ([9fcc5ef](https://github.com/kabmo-labs/kabmo/commit/9fcc5efe9d8ff2868e9a2e5d9464ccf2da935fad)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** drop a create-then-delete path from the list ([4a5b105](https://github.com/kabmo-labs/kabmo/commit/4a5b105b9e298918b18e6d54a5f890838ed18806)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** exclude temp paths outside the session cwd ([d8b1cd5](https://github.com/kabmo-labs/kabmo/commit/d8b1cd572495ac3bcfc55002d6587f3cc30412e0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** scan nested repos and drop build artifacts ([e4d1514](https://github.com/kabmo-labs/kabmo/commit/e4d151436153264baa3d436b84348553e8fa0710)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** open the timeline at the tail without animating, and pin it as the composer grows ([8663d23](https://github.com/kabmo-labs/kabmo/commit/8663d23b3d5450d45a1f82730e53401fee0bc9d7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** make the release gates green again ([250c502](https://github.com/kabmo-labs/kabmo/commit/250c502866d7dfd26a2149e37224e6579d152881)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** keep the @ picker above the generating indicator ([374ad15](https://github.com/kabmo-labs/kabmo/commit/374ad15cdd41986fbc839edec57cbc01b9a3fd6f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** treat a dsh header-only session as empty ([8d37129](https://github.com/kabmo-labs/kabmo/commit/8d371296badf9a6384e1a20e307d9461a4b2fbf3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** keep the panel-edge hover from sticking ([b4ceeb2](https://github.com/kabmo-labs/kabmo/commit/b4ceeb2687f7867f447d78e2d7f083eca6ba346f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** state a blocked OS grant instead of failing silently ([1a960ba](https://github.com/kabmo-labs/kabmo/commit/1a960ba3834fff4563c713e03d977a4133d0ed65)) (thanks [@rajebdev](https://github.com/rajebdev))
* **session-sidebar:** brightened the live run clock in session rows ([47f250a](https://github.com/kabmo-labs/kabmo/commit/47f250acb338fce56bd46ce1cf6645db625ca811)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** delete the agent's own copy and split oversized batches ([18c0d13](https://github.com/kabmo-labs/kabmo/commit/18c0d13ccc2398c6e575f62d7642a43932e4e879)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** keep the reveal control while a search owns the list ([8f31ce6](https://github.com/kabmo-labs/kabmo/commit/8f31ce602fbca7c097b5ed3e3710df26bcb20255)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** list only sessions that have a transcript ([bc96dcc](https://github.com/kabmo-labs/kabmo/commit/bc96dcc21a31789b502f3150c65076eb28ba6443)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** keep the selection when a late font re-measures the grid ([b19ba35](https://github.com/kabmo-labs/kabmo/commit/b19ba35565c069bb856545b633358e01205ef4d9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** stop suites leaking prototype patches and mounted trees ([6075ae5](https://github.com/kabmo-labs/kabmo/commit/6075ae50e27326bb7262e23e1de4ca0d5dd44dae)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tray:** made the monochrome icon a greyscale conversion ([99ab006](https://github.com/kabmo-labs/kabmo/commit/99ab00651f382369999e0896f0605c9e81a9564f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** align panel headers and unify the reload button ([2ae5c4c](https://github.com/kabmo-labs/kabmo/commit/2ae5c4c194c4b4d3df1543ebcefd393c7285e1a3)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.38.2](https://github.com/kabmo-labs/kabmo/compare/v0.38.1...v0.38.2) — 2026-11-16

### Fixed

* **changes:** split a multi-line script and scan a nested cwd ([9ca3866](https://github.com/kabmo-labs/kabmo/commit/9ca38667b6bf9ef9ff76094147f77f331fb3a5d1)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.38.1](https://github.com/kabmo-labs/kabmo/compare/v0.38.0...v0.38.1) — 2026-11-16

### Fixed

* **changes:** catch and dedupe scan creates that race the start snapshot ([e7e88dc](https://github.com/kabmo-labs/kabmo/commit/e7e88dce75c22d4fb0a326e65349f7b0a8cb0be4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** keep a concurrent session's scan out of another session's journal ([c1c9654](https://github.com/kabmo-labs/kabmo/commit/c1c9654371c7830c61cdf363e1d25371a487d06d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** make flush wait for the start snapshot ([7d6cf06](https://github.com/kabmo-labs/kabmo/commit/7d6cf065410b2bf8246d2501b06999199a9daf8b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **changes:** record writes and bash creates that race the snapshot ([5f6ca1d](https://github.com/kabmo-labs/kabmo/commit/5f6ca1de99be4027d6685115ca5569c7e2f6f755)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.38.0](https://github.com/kabmo-labs/kabmo/compare/v0.37.0...v0.38.0) — 2026-11-16

### Added

* **changes:** journal every file mutation, including bash writes omp never records ([8412717](https://github.com/kabmo-labs/kabmo/commit/8412717203315e6a61f32a2e59040dcde04b3cb9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.20.3's three settings rows and bump the pin ([94f8ca2](https://github.com/kabmo-labs/kabmo/commit/94f8ca2b7c0fb7806b249b740f35ec0fcd29e1e0)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **auth:** scope agent tokens to the session tree ([c089150](https://github.com/kabmo-labs/kabmo/commit/c089150b6965ba55569654af6283a8d49c389cd2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** answer a multi-question ask form in one grouped submit ([d967d4a](https://github.com/kabmo-labs/kabmo/commit/d967d4a14daf3bc7f24310a6948ff765e4bedd99)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** restored the model list after [@harness](https://github.com/harness):<id>: ([e9b0dd5](https://github.com/kabmo-labs/kabmo/commit/e9b0dd5d0ec8e35a494d1d69907023ec8c09f871)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.37.0](https://github.com/kabmo-labs/kabmo/compare/v0.36.0...v0.37.0) — 2026-11-16

### Added

* **appearance:** default new installs to modern sidebar, glass surfaces and full-colour icons ([7aedb14](https://github.com/kabmo-labs/kabmo/commit/7aedb14c0f334b6f977c52e6d9a5856b45401058)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.36.0](https://github.com/kabmo-labs/kabmo/compare/v0.35.0...v0.36.0) — 2026-11-16

### Added

* **connect:** run the cloudflared tunnel from a config copy pointed at this port ([9284b3b](https://github.com/kabmo-labs/kabmo/commit/9284b3bde50f2bdd6327db0c7f00d89a3f8b3b28)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** kept the background watcher alive and stopped it posting twice ([edd6260](https://github.com/kabmo-labs/kabmo/commit/edd62609ac709507c6de4afbd2e336cbf80ebe0e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **connect:** made the pairing QR download a real PNG on every shell ([547c90f](https://github.com/kabmo-labs/kabmo/commit/547c90f6389dab7cfc07e0809b36f42dda838f46)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.35.0](https://github.com/kabmo-labs/kabmo/compare/v0.34.0...v0.35.0) — 2026-11-15

### Added

* **connect:** added a Download QR button to the pairing dialog ([2772314](https://github.com/kabmo-labs/kabmo/commit/277231485b675dabad25c117e7c0897cb1d31393)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** declare MODIFY_AUDIO_SETTINGS so WebView capture opens ([f913635](https://github.com/kabmo-labs/kabmo/commit/f913635e52320456d9dc9bf3c9ecc138efc8bda8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **connect:** copy the pairing link on insecure origins and report the outcome ([c698ff4](https://github.com/kabmo-labs/kabmo/commit/c698ff4de018d817f910f5810efc3fac46196bd2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **dictation:** name why the microphone did not open ([ea2bc20](https://github.com/kabmo-labs/kabmo/commit/ea2bc20627436bd049c59b73f8014d10b3ecea11)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** read a pairing QR from the camera or an image on every shell ([351b338](https://github.com/kabmo-labs/kabmo/commit/351b33871300ea1c769e3c6b99185237831b5ae4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** wire microphone capture on macOS and Linux ([0921be2](https://github.com/kabmo-labs/kabmo/commit/0921be235becba703b496be4761d7891dac95509)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.34.0](https://github.com/kabmo-labs/kabmo/compare/v0.33.0...v0.34.0) — 2026-11-15

### Added

* **chat:** show +/− stats in changed-files summary and align it with tool blocks ([63faba5](https://github.com/kabmo-labs/kabmo/commit/63faba5b4d6b06997cd2af12ec45c916235714e1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **connect:** pair a device by QR and reach the server over a tunnel ([3451a54](https://github.com/kabmo-labs/kabmo/commit/3451a54318b769ff68a1fe56a2a3abeeab8ec094)) (thanks [@rajebdev](https://github.com/rajebdev))
* **markdown:** added a refresh button to mermaid blocks ([a0e44d7](https://github.com/kabmo-labs/kabmo/commit/a0e44d7a7582d576d21ac7096d8014c6f56137e1)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** drop a run's created file that no longer exists from the changes list ([2877242](https://github.com/kabmo-labs/kabmo/commit/287724215debe88389cfdac59225a1cc7ec1f8f6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** made the pairing QR scanner compile against GTK 3 and WebKitGTK 4.1 ([931a0cd](https://github.com/kabmo-labs/kabmo/commit/931a0cdbd5162d410c0413845ddce74342167d44)) (thanks [@rajebdev](https://github.com/rajebdev))
* **markdown:** kept ASCII box art on the mono grid by bundling the box-drawing subset ([685d063](https://github.com/kabmo-labs/kabmo/commit/685d063a0d9d9c4220d068239f84fd729555d433)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.33.0](https://github.com/kabmo-labs/kabmo/compare/v0.32.1...v0.33.0) — 2026-11-14

### Added

* **chat:** list a run's changed files above its footer, from the agent journal ([e7f443f](https://github.com/kabmo-labs/kabmo/commit/e7f443f6c1cfe9ddf221987580e8954a2fba50d9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** show run timing in the context popover ([af1cee3](https://github.com/kabmo-labs/kabmo/commit/af1cee316df8733331795448fa220a22070d282a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** add Hermes Agent over its own ACP server ([8ecbe3f](https://github.com/kabmo-labs/kabmo/commit/8ecbe3fe751250b321943714c0a9b4ec44b02736)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** play the Kabmo chime from the native notification ([33f566d](https://github.com/kabmo-labs/kabmo/commit/33f566dbe79785cbc75846c75d2ebb8acfbe55f2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.20.2's four settings rows and bump the pin ([06993fc](https://github.com/kabmo-labs/kabmo/commit/06993fc6563ca9651d24551cac1f43bf7a65efb2)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** show a run's changed files with forward-slash display paths ([aee778d](https://github.com/kabmo-labs/kabmo/commit/aee778dc31268ed2e0621704ec8c37b37255fb00)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** paint the session MCP status glyph with the readable signal tokens ([cf4bb29](https://github.com/kabmo-labs/kabmo/commit/cf4bb29d1b031521083c8bb17723ae6a98367cac)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** stop counting changes.jsonl as a subagent transcript ([087b720](https://github.com/kabmo-labs/kabmo/commit/087b72004da46bd68f5255b2f5e4bac063a35b8b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.32.1](https://github.com/kabmo-labs/kabmo/compare/v0.32.0...v0.32.1) — 2026-11-14

### Fixed

* **chat:** stop a cancelled fork leaking into the next chat, dock its picker ([2b2234d](https://github.com/kabmo-labs/kabmo/commit/2b2234dea7b86fd4527a06d4103e42facffa0417)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** open the empty workspace from New Session ([132debc](https://github.com/kabmo-labs/kabmo/commit/132debccf4b997996f8c5d68925976231490806d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ssr:** paint the stored theme on the login screen ([9876f33](https://github.com/kabmo-labs/kabmo/commit/9876f33c7260a6395f1b5ac21eca1d12e0e8fe13)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.32.0](https://github.com/kabmo-labs/kabmo/compare/v0.31.0...v0.32.0) — 2026-11-14

### Added

* **chat:** paint the pictures an eval script captured ([d0722bb](https://github.com/kabmo-labs/kabmo/commit/d0722bba3ddc279fa10f9376fa9a516f7a9a3756)) (thanks [@rajebdev](https://github.com/rajebdev))
* **commands:** one command catalog, keymap and global palette ([582a6a7](https://github.com/kabmo-labs/kabmo/commit/582a6a761a5f084736c6c5358b0561a89e2d319b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** draw Stop and Send as icon-only glyphs ([dd96eca](https://github.com/kabmo-labs/kabmo/commit/dd96eca189d586c498a019884873ee0e869a486a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** move the wait-for-session pick into the composer header ([a7ad4c3](https://github.com/kabmo-labs/kabmo/commit/a7ad4c390c5f2a41c0d071ec5e343170fbae2ed7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** deliver banners while the Android app is closed ([859e2ff](https://github.com/kabmo-labs/kabmo/commit/859e2ff5a13fb171e0a05f2e94493d0a24105314)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** name when a run ended, how long it took, and draw the title ([5f614c8](https://github.com/kabmo-labs/kabmo/commit/5f614c875e3180f64ef16837c009d0248ceae618)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** theme the failure splash's actions and add server settings ([5ed5e73](https://github.com/kabmo-labs/kabmo/commit/5ed5e73582ee02a1ac17bab0fa336aacbf9d1960)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** count elapsed time on running session rows ([33e1dda](https://github.com/kabmo-labs/kabmo/commit/33e1dda7b275bad21bee0be0c9b1c0d8556457e7)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **build:** code-split the client and read the built shell in production ([01838fc](https://github.com/kabmo-labs/kabmo/commit/01838fcec99d8c16cbe48aee6b25feefbfb06476)) (thanks [@rajebdev](https://github.com/rajebdev))
* **db:** pair WAL with synchronous=NORMAL and batch bulk writes ([1a9f16c](https://github.com/kabmo-labs/kabmo/commit/1a9f16cd973221bec913614fb0bf1f7c0a62e96a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **health:** reuse the descriptor sweep for a second ([0e2eafc](https://github.com/kabmo-labs/kabmo/commit/0e2eafcdded19b8f538acf409540ddd8c31af8a2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **realtime:** encode a fan-out frame once for every subscriber ([c4a7859](https://github.com/kabmo-labs/kabmo/commit/c4a7859cdd2fdb0e4a728d233f17aa8f270784e2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** serve the generated stylesheets as one immutable asset ([8325807](https://github.com/kabmo-labs/kabmo/commit/8325807dfd3927a8176189a2c5ed2fd729d97085)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** keep the wait-for-session panel inside the viewport ([e784c24](https://github.com/kabmo-labs/kabmo/commit/e784c249337dd7afef04f3ccc603f5f6b5bb8be8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** register editor.run once, through the focused pane ([c128d2a](https://github.com/kabmo-labs/kabmo/commit/c128d2a43b7654a6a61fa5f8cde6eb6a215fc5cb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **icons:** keep the solved -text token on an authored glyph ([2b8cb3f](https://github.com/kabmo-labs/kabmo/commit/2b8cb3ff0c0b23d8df32a1e5068bb4bdc42cbbed)) (thanks [@rajebdev](https://github.com/rajebdev))
* **menu:** hang anchored menus below their trigger on mobile too ([f7d92bf](https://github.com/kabmo-labs/kabmo/commit/f7d92bf24abf4ee7df2516d7ed07dc6754d9b830)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** use omp's Skillshare registry for the skills catalog ([5aac54c](https://github.com/kabmo-labs/kabmo/commit/5aac54ca4dc89096437c5cb4cfef56bd86fc787c)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.31.0](https://github.com/kabmo-labs/kabmo/compare/v0.30.1...v0.31.0) — 2026-11-13

### Added

* **browser-panel:** explain WebKit sessions and offer a Chromium switch ([46f1839](https://github.com/kabmo-labs/kabmo/commit/46f1839a89c75d61bf84d81bb5b558d9ed1682fb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** cover every mcp.json transport and field in the settings pane ([4501eb1](https://github.com/kabmo-labs/kabmo/commit/4501eb1cbb4cb214176b4083f403d6e8f3faae7f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** switch a session's MCP servers per session, from the navbar ([322bf5e](https://github.com/kabmo-labs/kabmo/commit/322bf5ec3ab32f4ba85e97b4e855656d6471e6b7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** adopt omp 18.20.0's two settings rows and bump the pin ([3edf4c6](https://github.com/kabmo-labs/kabmo/commit/3edf4c6b90c1de0e839363015ba88b3a048f5b75)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **readme:** refresh the media and describe the multi-harness console ([6d070dc](https://github.com/kabmo-labs/kabmo/commit/6d070dc6ca1800050d58971dda96f641b5ff63df)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** remember the access tier per harness and word it for the transport ([6b9ee3f](https://github.com/kabmo-labs/kabmo/commit/6b9ee3f4511a3789dd676d6a3d7130f2c07ff718)) (thanks [@rajebdev](https://github.com/rajebdev))
* **context-ring:** lighten the filled track so the green arc reads in light mode ([fed07d9](https://github.com/kabmo-labs/kabmo/commit/fed07d9d2d219292c1d2820e96743d97e2b06395)) (thanks [@rajebdev](https://github.com/rajebdev))
* **context-usage:** portal the popover so the phone's jump button cannot cover it ([1f3b2ec](https://github.com/kabmo-labs/kabmo/commit/1f3b2ec69a575996c2fd86880b7dd6c0c53524d7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** resolve launch binaries on the toolchain PATH at login ([54ea802](https://github.com/kabmo-labs/kabmo/commit/54ea802c3af5236cf64048ee0d4d84ea6695fe95)) (thanks [@rajebdev](https://github.com/rajebdev))
* **highlight:** store block and per-line markup separately, so a 7-line block stays 7 rows ([0734155](https://github.com/kabmo-labs/kabmo/commit/0734155ca5d95a3a01cfcc1116a23d2aa5fce8de)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** open a new session on Files, not a stale global panel pick ([cdc15c9](https://github.com/kabmo-labs/kabmo/commit/cdc15c9380197b141895aff947d7883810b1f86d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** keep the session age on one line in the modern row ([442db21](https://github.com/kabmo-labs/kabmo/commit/442db2198352bc3daeb40f09397444b7a4504778)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tests:** restore the DOM globals a suite installs, and retire a stale catalog read ([a067f0f](https://github.com/kabmo-labs/kabmo/commit/a067f0f977aa70b5248ff185cae79c01be7c492a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** read the mock default root on every workspace read path ([97077e4](https://github.com/kabmo-labs/kabmo/commit/97077e40989395128f91f4ccb9d53609e3e2728e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.30.1](https://github.com/kabmo-labs/kabmo/compare/v0.30.0...v0.30.1) — 2026-11-12

### Fixed

* **terminal:** fill the cell with the bundled powerline separators ([ef69694](https://github.com/kabmo-labs/kabmo/commit/ef69694382307818891a0fe86014dcc67a6aff43)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.30.0](https://github.com/kabmo-labs/kabmo/compare/v0.29.0...v0.30.0) — 2026-11-12

No code changed in this release. `0.29.0` was already on npm when the release
pipeline re-cut it, so the same tree is published as `0.30.0` — the version the
registry will accept.

## [0.29.0](https://github.com/kabmo-labs/kabmo/compare/v0.28.0...v0.29.0) — 2026-11-12

### Added

* **composer:** recall previous prompts with ArrowUp/ArrowDown ([0f8bb69](https://github.com/kabmo-labs/kabmo/commit/0f8bb69a782130e6957d1557cd6d26a0fd1b615d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** searchable workspace, fork and wait-for-session pickers ([67205fb](https://github.com/kabmo-labs/kabmo/commit/67205fb10e045ebdee1f2646d7c6c083aeb7f8ce)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** edit spreadsheet cells and save workbooks ([5a9d426](https://github.com/kabmo-labs/kabmo/commit/5a9d42677e4bc57bfc501644c40bb6ff5e18a4a9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** render .drawio files as diagrams ([1c3f4f3](https://github.com/kabmo-labs/kabmo/commit/1c3f4f32a99bdad2fe742cf91b485119e3ed5665)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** add multi-select and archive extract/compress ([a9eb7da](https://github.com/kabmo-labs/kabmo/commit/a9eb7da88d67736df593e2337ca604799bc5c61d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** add the jcode and grok ACP agents ([91c724e](https://github.com/kabmo-labs/kabmo/commit/91c724ebaafdf8679b1a19191db2de420b866ea0))
* **harness:** dismiss a settled update result from the About row ([e4da754](https://github.com/kabmo-labs/kabmo/commit/e4da754439d19e9cc5c8e8ec5026958c2c9996cb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.18.9 and deliver peer messages as turns ([b1085e0](https://github.com/kabmo-labs/kabmo/commit/b1085e04623d7aee72a7272f708df34f746c7b45)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.19.0 and keep the blocked todo status readable ([191ab5b](https://github.com/kabmo-labs/kabmo/commit/191ab5b39160bec5840897207bf9fe87ae265745)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **editor:** move the dirty set into its own hook ([ba5f4ad](https://github.com/kabmo-labs/kabmo/commit/ba5f4ad191cf8c5631dbef7e43ac3a7544640985)) (thanks [@rajebdev](https://github.com/rajebdev))
* **glass:** drop the window-sized backdrop roots ([2c74273](https://github.com/kabmo-labs/kabmo/commit/2c74273da54cc289737332f18702cf519efe0824)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** file plugins and skills under the OMP group ([e6e0b83](https://github.com/kabmo-labs/kabmo/commit/e6e0b8358104d64182082889462e2ed2dbb6726d)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** jump to a just-sent turn before omp echoes it ([81c3935](https://github.com/kabmo-labs/kabmo/commit/81c39355d73639813012d3f2535a74bd47a8ba02)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep an ask dialog on its card when the form parser drifts ([090ce99](https://github.com/kabmo-labs/kabmo/commit/090ce992958270eff6083121da90f4b01dd95535)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** paint the action pair in ink under monochrome ([b38ebdc](https://github.com/kabmo-labs/kabmo/commit/b38ebdcec56f26b907a7d97116e4445e92328a73)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diagram-viewer:** measure a mermaid diagram from its viewBox, not parseFloat(width) ([48ea7a0](https://github.com/kabmo-labs/kabmo/commit/48ea7a0e1a69eb075a8bf5585890b81a00a4340e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** drop a closed tab's baseline with the rest of its cache ([f64c68e](https://github.com/kabmo-labs/kabmo/commit/f64c68e86cda5a0d26c977ebcde184d1a3c123a0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** feed tar the archive on stdin so a Windows path is not a host ([f767e1d](https://github.com/kabmo-labs/kabmo/commit/f767e1da14bf35de47ca363f9f427e0835a7974c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** name the tarball's decompressor, because a stream is not sniffed ([82380a0](https://github.com/kabmo-labs/kabmo/commit/82380a004a8d42b9db2ac428757720a7a426277c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** refuse an invalid compress request before looking for the tool ([26fa294](https://github.com/kabmo-labs/kabmo/commit/26fa294aa91652950e1b1eaaa55cfeb13e171a06)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** show the staged and unstaged diff of one file separately ([9496d36](https://github.com/kabmo-labs/kabmo/commit/9496d363835c7651bfbca2ca30abde8a5c39e1c2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** name each agent's own launch line in the config form ([cd49638](https://github.com/kabmo-labs/kabmo/commit/cd496380a5f67388cdd831c90b2db2d0ef9e57a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **icons:** regenerate the hue table for the icon the archive feature imports ([ea675b7](https://github.com/kabmo-labs/kabmo/commit/ea675b7c3086c3eee8ebf4ba3989e3b6154c1474)) (thanks [@rajebdev](https://github.com/rajebdev))
* **scrollbars:** paint the bar on the input, not on the scroll it causes ([62e7ca2](https://github.com/kabmo-labs/kabmo/commit/62e7ca212511a4ab5fa7950d92e0562281fa707e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** stop `bun test` from opening the developer's real database ([1ee9bf6](https://github.com/kabmo-labs/kabmo/commit/1ee9bf64a553892d0e30ce055c5f1a63c58bbb7e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** spin every refresh icon while its refresh is in flight ([ae2cf71](https://github.com/kabmo-labs/kabmo/commit/ae2cf7157262da3bc243680c596c325e8dafe61d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.28.0](https://github.com/kabmo-labs/kabmo/compare/v0.27.0...v0.28.0) — 2026-11-11

### Added

* **editor:** follow disk changes by content hash and turn Revert into Reload ([985aed4](https://github.com/kabmo-labs/kabmo/commit/985aed4126e97e07feb0fc3bf8ddb74fa767b657)) (thanks [@rajebdev](https://github.com/rajebdev))
* **forge:** give the forge panel a searchable toolbar and fix its dead controls ([88e789e](https://github.com/kabmo-labs/kabmo/commit/88e789ed5f8cfeb9649e0ddb4deeee64f0d0a879)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fork:** fork at a message on claude and codex, and draw the button only where it works ([8fba680](https://github.com/kabmo-labs/kabmo/commit/8fba68071b4ec6f731b50de2d58765bb75b2fbf9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fork:** offer a whole-chat fork on every harness that can fork ([8e27c07](https://github.com/kabmo-labs/kabmo/commit/8e27c078411bc0b7c9ad8b7e3d42eb712a72f1c9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** let users add their own ACP harness ([0e0ef34](https://github.com/kabmo-labs/kabmo/commit/0e0ef34e779f37a61da0fbf37579096200c9094a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** prewarm ACP agents and move the composer's modes with the pick ([4f6d7b7](https://github.com/kabmo-labs/kabmo/commit/4f6d7b7b5b17da5eb1a0f2380c0e03d3f24f931e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** add desktop and mobile delivery switches and always send banners ([a1a9a44](https://github.com/kabmo-labs/kabmo/commit/a1a9a445d23980b5acd81141980c96e10ea7fa88)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** run background schedules and deliver MCP to every harness ([f8ede4d](https://github.com/kabmo-labs/kabmo/commit/f8ede4d21e4842ca90dc91743ba4a2d0f820bc74)) (thanks [@rajebdev](https://github.com/rajebdev))
* render panel plugin settings from settings-schema.json ([e8ac946](https://github.com/kabmo-labs/kabmo/commit/e8ac946e968c62773e6178b2222ded1d26898631)) (thanks [@rajebdev](https://github.com/rajebdev))
* **schedule:** timezone-aware tasks with per-task harness and model ([43c154d](https://github.com/kabmo-labs/kabmo/commit/43c154d7327453acf6414d89726f5c0da5f4bf18)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** show a full-date tooltip on a session row's age ([56880af](https://github.com/kabmo-labs/kabmo/commit/56880af476c2319ad3a7914d50fcda7887fae2d1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **stats:** name every ACP harness session from a per-pid lease ([7bfa770](https://github.com/kabmo-labs/kabmo/commit/7bfa770e1878e96ad4bd5929170a243fdd3da41d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **waiting:** hold any chat's next prompt and restore drafts on cancel ([061c03d](https://github.com/kabmo-labs/kabmo/commit/061c03d570fccae70673b120eb9c5b2c29a669a5)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** name the provider and model while a run streams, not "Loading" ([12ef78f](https://github.com/kabmo-labs/kabmo/commit/12ef78f9bb9cd533d3f4069cbf23bdae9f651bd3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** draw the parent-session picker as a fork, not a branch ([93b9b80](https://github.com/kabmo-labs/kabmo/commit/93b9b80a62b61386e0c7dd246bbae897becbfc08)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** persist schedule fire times and stop services on dispose ([3a1228c](https://github.com/kabmo-labs/kabmo/commit/3a1228cc343805748d3f9591cd0a5001da4c42ca)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** focus the shell when the panel opens ([abd822e](https://github.com/kabmo-labs/kabmo/commit/abd822edbef28c21f65b3f08cd22cdd48ccf0318)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** hold the viewport so a stream can be read and copied from ([9072433](https://github.com/kabmo-labs/kabmo/commit/9072433e16ee5e34ecb8c6252e12a9c10da47517)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.27.0](https://github.com/kabmo-labs/kabmo/compare/v0.26.0...v0.27.0) — 2026-11-11

### Added

* **sidebar:** re-read every sidebar topic every 15 seconds ([bfc735f](https://github.com/kabmo-labs/kabmo/commit/bfc735fb1247eb9a2c67f8b5786fc92fbffe81a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** give every toast a tone-specific icon and add a warning tone ([ff80d55](https://github.com/kabmo-labs/kabmo/commit/ff80d550d8c2f39e00ffc36a1769bef31f19827c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** split Claude balance and Antigravity families into sections ([f07f06b](https://github.com/kabmo-labs/kabmo/commit/f07f06b610a3c08e435e721950de64c8f63e551f)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **sidebar:** give the modern reveal row its own module ([50c8ab0](https://github.com/kabmo-labs/kabmo/commit/50c8ab02d3d3fe04827ab6208011f0d02f4cdceb)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** render the source history while composing and continuing a fork ([8abc10b](https://github.com/kabmo-labs/kabmo/commit/8abc10b5489897dfd7aca30eef4872aac5719828)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** pad the panel gutter without narrowing the fitted grid ([abc866d](https://github.com/kabmo-labs/kabmo/commit/abc866d63dc3bb33dcbc7dbb82b48eb7c5ca65fc)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** start a PTY when the panel opens, not when it mounts ([c118a86](https://github.com/kabmo-labs/kabmo/commit/c118a86ca2148e5fd43751dd5ea335ff88233ea1)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.26.0](https://github.com/kabmo-labs/kabmo/compare/v0.25.0...v0.26.0) — 2026-11-10

### Added

* **chat:** add fork action to assistant run footer ([0f5717f](https://github.com/kabmo-labs/kabmo/commit/0f5717f04e8ea53e2c43f01015caeda727f5c111)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** offer the ACP agent's own session modes ([f4d93a8](https://github.com/kabmo-labs/kabmo/commit/f4d93a8f99ad386f385a24ecee596b70910826a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** queue a second update and probe the new version after it ([ae4c900](https://github.com/kabmo-labs/kabmo/commit/ae4c900e818a55f22269fbba1918fab5856c3375)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** support ACP v1 and v2 side by side ([e81ec32](https://github.com/kabmo-labs/kabmo/commit/e81ec32c1f7562669746b4a1c098d57bc6aeec87)) (thanks [@rajebdev](https://github.com/rajebdev))
* **notifications:** notify finished, waiting-for-input and failed runs ([ecdc241](https://github.com/kabmo-labs/kabmo/commit/ecdc2419128356b3dd9e0c5249c9ae805545daa1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** start child and fork chats from the pending composer ([169a037](https://github.com/kabmo-labs/kabmo/commit/169a03784127671f3645aa4a88064425b5332d0d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** draw child sessions and subagents as one tree branch ([95ed6dc](https://github.com/kabmo-labs/kabmo/commit/95ed6dc9581a6d9c9bf62c172fa220d6c5b39980)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** show the ACP mode selector after a cold chat spawns ([3bc1dc8](https://github.com/kabmo-labs/kabmo/commit/3bc1dc8b1cf667ec6434f4e875f701892b81c31a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness/acp:** stamp message timing for the assistant footer ([065e164](https://github.com/kabmo-labs/kabmo/commit/065e1645456110af6be0467b72b8b4faa4f09fc2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** let WinForms own the DPI declaration ([b172b85](https://github.com/kabmo-labs/kabmo/commit/b172b85952f6efaa5890df8e74eaec58f3961800)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** name the WPF types the WinForms globals shadow ([3d288ed](https://github.com/kabmo-labs/kabmo/commit/3d288ed9a7a0dd38b001659d5636d19a3bc71220)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** stop WinForms' implicit usings colliding with WPF's ([a25fc9d](https://github.com/kabmo-labs/kabmo/commit/a25fc9d4938a9499449058850db0d4523a0d3759)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.25.0](https://github.com/kabmo-labs/kabmo/compare/v0.24.0...v0.25.0) — 2026-11-10

### Added

* **chat:** orchestrate workers from [@harness](https://github.com/harness) mentions ([2305bbc](https://github.com/kabmo-labs/kabmo/commit/2305bbc23feb66edfcaf31923ba4ceb190be5c0a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** run harness updates as a background job with a readable log ([505bcdf](https://github.com/kabmo-labs/kabmo/commit/505bcdfcdecc52a751f406116d82f25947cb3b80)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.18.6 and read its wait sentence ([acd3822](https://github.com/kabmo-labs/kabmo/commit/acd3822c8c2fd978e34541fa203bfcd1650e0aa6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sessions:** add child sessions, forks and agent orchestration ([8dc7e44](https://github.com/kabmo-labs/kabmo/commit/8dc7e4409e1d7cb2cf46fa6ab8bb5eaa96411b12)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** render the panel with ghostty-web instead of xterm ([9b678a5](https://github.com/kabmo-labs/kabmo/commit/9b678a5a7ad7905ec5a46cfaa43f0351e3023a2d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** read New API gateway spend from the provider's own base URL ([5d416ff](https://github.com/kabmo-labs/kabmo/commit/5d416fff55e5b75d4eca5553c30a9354c302cd88)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **chat:** keep the mock-mode branch inside the send file's ceiling ([d4dc790](https://github.com/kabmo-labs/kabmo/commit/d4dc790ce22545078e4d2fb03e72d70eccae3040)) (thanks [@rajebdev](https://github.com/rajebdev))
* **milestones:** add M21, the ghostty-web migration record ([d8f5158](https://github.com/kabmo-labs/kabmo/commit/d8f51580631fb364aa6099215d9f21ab9f591a84)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** answer the demo shell from the simulated stream, not a failed spawn ([814fa38](https://github.com/kabmo-labs/kabmo/commit/814fa38ebd964fdf513abd9cc4ceb57a5a498729)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** stop the generating indicator jumping when a pending chat is adopted ([4517837](https://github.com/kabmo-labs/kabmo/commit/45178370d815b0ff42944c1477338695617b18d3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diff:** open markdown diffs without multi-second stalls ([7c0b315](https://github.com/kabmo-labs/kabmo/commit/7c0b315a23b65b95c9e13c4d1413256ee25d4774)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness/acp:** deliver subagent notices that arrive after end_turn ([fb092a1](https://github.com/kabmo-labs/kabmo/commit/fb092a18f32ba94ff47d20579b99570b46ff8a77)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [google-antigravity/antigravity-cli#1461](https://github.com/google-antigravity/antigravity-cli/issues/1461)
* **harness:** stop Claude gateway 400s and surface ACP failures ([d27b9f8](https://github.com/kabmo-labs/kabmo/commit/d27b9f8509ead4ce6398d0c9ce067fda7c9893de)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** pad the cell 2.5px above and 1px below the glyph ink ([2a3ce2b](https://github.com/kabmo-labs/kabmo/commit/2a3ce2bf43c51839e5a230d5f7dd1eff954fad6c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** replay the scrollback at the PTY's current grid ([a855e03](https://github.com/kabmo-labs/kabmo/commit/a855e0310fe45d905e8ede0bfb1a0ecbfe2d486a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.24.0](https://github.com/kabmo-labs/kabmo/compare/v0.23.0...v0.24.0) — 2026-11-09

### Added

* **chat:** list a running harness's own models ahead of its probe ([f2a669b](https://github.com/kabmo-labs/kabmo/commit/f2a669beef2dc88b80b4a4f4caf61c9512a76bbd)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** let zcode carry a custom provider and require its runtime ([887a9e3](https://github.com/kabmo-labs/kabmo/commit/887a9e38369f113497a4b3d1bd0f54e113207584)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** pin Claude picker aliases to the gateway's model ids ([ea42553](https://github.com/kabmo-labs/kabmo/commit/ea4255353032c5226f1f957684ba370f1f5aefe7)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** probe enabled harnesses on server boot ([e6ed343](https://github.com/kabmo-labs/kabmo/commit/e6ed3439698472cbda9f7abae9f3e912aa48238f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **models:** refresh the agent registry and every reader after a provider write ([c887e3a](https://github.com/kabmo-labs/kabmo/commit/c887e3a33ab78ee7fa9463fff3dc29f92e0c271a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.18.3 and adopt the ask form shape ([1d30e79](https://github.com/kabmo-labs/kabmo/commit/1d30e7918533e2493021aea9043b990201279434)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **about:** export the shared card width the About dialog imports ([dcaf475](https://github.com/kabmo-labs/kabmo/commit/dcaf4751b7060e117db66e6312bda585b1f5197c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **about:** keep the About dialog clear of the phone's chrome and give it one scroller ([883f97c](https://github.com/kabmo-labs/kabmo/commit/883f97cbf9974d3b0662084c4e7de86f38ee3dc5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** rewind omp-acp sessions and keep the source harness on New Chat ([6184f9b](https://github.com/kabmo-labs/kabmo/commit/6184f9b18143b56e7d4d02486226655502258e1c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness/acp:** keep id-less chunks in one message row ([13544f6](https://github.com/kabmo-labs/kabmo/commit/13544f6d282233ee1bcf26d3c64e11ea3ba73432)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness/acp:** keep the footer on the model the agent actually serves ([c62845c](https://github.com/kabmo-labs/kabmo/commit/c62845c98db2a6593e7ceb0831f6bc7cc4bd7220)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness/acp:** render a silent turn as an error, never as an empty bubble ([4607529](https://github.com/kabmo-labs/kabmo/commit/4607529e87d90fc8693605bb39fd0f77ef584dd9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** make adapter and CLI updates land where the harness launches ([24f7cda](https://github.com/kabmo-labs/kabmo/commit/24f7cda51ca415b5e3db313598fc2177ac688a24)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** reclaim an idle ACP child on the omp window ([2f00517](https://github.com/kabmo-labs/kabmo/commit/2f005172b8cf1481f9a27fd1284445d8589abc4b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** show the adapter version when the CLI version is unreadable ([b37ac1e](https://github.com/kabmo-labs/kabmo/commit/b37ac1e017af630ff2e40d4fd0a639e1ffadf011)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** wait out opencode's plugin activation before reading it as blocked ([7a4f281](https://github.com/kabmo-labs/kabmo/commit/7a4f281e21d85508f87465d731738dbcb2809367)) (thanks [@rajebdev](https://github.com/rajebdev))
* **markdown:** give the inline-code chip its own opaque fill ([711c089](https://github.com/kabmo-labs/kabmo/commit/711c089a45770158cbc6780403a81cf528c5764d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** delete an ACP harness session instead of refusing or re-listing it ([c15bd08](https://github.com/kabmo-labs/kabmo/commit/c15bd086cc0bd94d84182b87412275fe2975bf69)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** reload the Files panel whenever it is shown again ([e73e877](https://github.com/kabmo-labs/kabmo/commit/e73e877db5d365c2233c8d2f1adf994ae188a8a7)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.23.0](https://github.com/kabmo-labs/kabmo/compare/v0.22.0...v0.23.0) — 2026-11-08

### Added

* **browser:** move overflowing toolbar controls into a ⋯ menu and keep the address bar ([dd9575a](https://github.com/kabmo-labs/kabmo/commit/dd9575a39cc94c962acf3c87d74e01980513e1ee)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** paint Stop red and Send blue, both on the solved signal token ([c2b7602](https://github.com/kabmo-labs/kabmo/commit/c2b76022909bce4f6a8623d56e41387529aac7eb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** add and import custom providers into each agent's own registry ([bccb002](https://github.com/kabmo-labs/kabmo/commit/bccb002b7d402a057e1a7edd072e9d49a7711c7d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** add zcode over its ACP bridge ([3e80b38](https://github.com/kabmo-labs/kabmo/commit/3e80b384c9b3f848cde841ccb8f756ff9d29a661)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** answer the slash picker with the agent's own commands ([e77ffb7](https://github.com/kabmo-labs/kabmo/commit/e77ffb725bb089fa60556928d5a071d7e060e31b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** bring ACP composer and tool surfaces to omp RPC parity ([c76247f](https://github.com/kabmo-labs/kabmo/commit/c76247fc14ea3c645f73202bbc8b20792077784d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** draw only the configuration fields an agent actually reads ([8cdc1ef](https://github.com/kabmo-labs/kabmo/commit/8cdc1ef8dcd2080cf6f028f1a8c0de24dcd70192)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** make the roster switchable and the agent's mark the tab ([575f0d5](https://github.com/kabmo-labs/kabmo/commit/575f0d5c210dc53c043b995c8438c78610a0bdd1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** name a chat that has no session file, and let it resume ([a506e4f](https://github.com/kabmo-labs/kabmo/commit/a506e4f1f6a1b154d94a69690dfaba54c5064679)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** run ACP goals on their own harness and bridge panel data ([795d7aa](https://github.com/kabmo-labs/kabmo/commit/795d7aaf00f0593924c2fe7ed33ae18695f78b3b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** run chats on any ACP agent, with per-harness settings ([687c5ad](https://github.com/kabmo-labs/kabmo/commit/687c5adf1f471e8ce5a4b7f17acbdad883376437)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** filter long model lists with a searchable select ([c2c4c66](https://github.com/kabmo-labs/kabmo/commit/c2c4c6641a0f0c7a0e9b88339e31b9aefba15f24)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* order the plan pages as numbered milestones with an enforced index ([d98b25e](https://github.com/kabmo-labs/kabmo/commit/d98b25e8aefd5767278c6b87ba3c7d572c44e050)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **agent:** answer Plan/Goal on harnesses without the omp extension ([08bdd8a](https://github.com/kabmo-labs/kabmo/commit/08bdd8aeeb84c5fce419ba73fb6ded1eb14c4276)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** offer only the mode toggles the chat's harness can honour ([4786404](https://github.com/kabmo-labs/kabmo/commit/4786404b8a9e66be33d5f4c67b156f9bdc9d7131)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** restore the generating indicator's spun mark ([471cff8](https://github.com/kabmo-labs/kabmo/commit/471cff891e0702c4f42a6e97256134eb59e2c9b5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** answer a failed probe instead of a 500 ([9657e4d](https://github.com/kabmo-labs/kabmo/commit/9657e4dd076901f48d465bbf36119d307332211f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** deliver queued follow-ups and honour the composer on ACP ([9587dd4](https://github.com/kabmo-labs/kabmo/commit/9587dd4d95d1556c9d342ad97f6ce7cc912a8dbe)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** let the configured command decide availability ([98d6643](https://github.com/kabmo-labs/kabmo/commit/98d66437a49369c44745a413b878e24dd80614a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** move only the stale half of an adapter and name the update with a download icon ([882421e](https://github.com/kabmo-labs/kabmo/commit/882421e7b330c3d8d877637b0c49fdb7e108ea3b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** probe with the user's launch line and explain exits ([8bca208](https://github.com/kabmo-labs/kabmo/commit/8bca208e488a0f0d48414481528671028aa62119)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** report a silent ACP turn and normalise array-shaped models ([f26952f](https://github.com/kabmo-labs/kabmo/commit/f26952f0bc7fedaa79b315c0d5f1045679c3216b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **harness:** write the durable run marker for ACP turns ([2c94178](https://github.com/kabmo-labs/kabmo/commit/2c941782f270408d4b4462225a7f53bcc6acc6eb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **icons:** solve the light tone per paper bucket, brightest-first ([587743d](https://github.com/kabmo-labs/kabmo/commit/587743df4b7eb605c85c2c1c424487155f6f40f2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **navbar:** make the context ring visible on every palette ([53989e9](https://github.com/kabmo-labs/kabmo/commit/53989e93d899d0d3fc12d0710d123c7ea3d1ff85)) (thanks [@rajebdev](https://github.com/rajebdev))
* **navbar:** step the context ring track back while an arc is drawn ([d005843](https://github.com/kabmo-labs/kabmo/commit/d00584321dc5a5570ed1d69b29babb159a1e0f12)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** adopt 18.17.0's wait windows, message list and shell trace ([428a776](https://github.com/kabmo-labs/kabmo/commit/428a776bbfd05880ce67c8357e7b35ea488108fa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** invalidate the cached binary path when the override changes ([99ece48](https://github.com/kabmo-labs/kabmo/commit/99ece486276bdbc3e3cb4bd75ad42433583a1d4c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** pin 18.18.1 for its shell crash fixes and cd-aware cwd ([66d27db](https://github.com/kabmo-labs/kabmo/commit/66d27db01d52bd5ababaa9c41cc9343e7e94f742)) (thanks [@rajebdev](https://github.com/rajebdev))
* **realtime:** keep signal pushes alive across a hot reload ([b66d924](https://github.com/kabmo-labs/kabmo/commit/b66d92482282742a481e49299dbee7c1d4fe1994)) (thanks [@rajebdev](https://github.com/rajebdev))
* **stats:** name an omp acp child as its own session ([2ac9857](https://github.com/kabmo-labs/kabmo/commit/2ac9857df283dd14a152e1447957ffa37dd01e18)) (thanks [@rajebdev](https://github.com/rajebdev))
* **toasts:** one queue, one host, and a duration sized to the message ([a4c7fbc](https://github.com/kabmo-labs/kabmo/commit/a4c7fbc82f8e76863dbfee22083040f6e83f2546)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** space the navbar's controls like the sidebar toolbar's ([e7008f4](https://github.com/kabmo-labs/kabmo/commit/e7008f4c342cb6fa4b99e9aff589ccd7dce61b29)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.22.0](https://github.com/kabmo-labs/kabmo/compare/v0.21.1...v0.22.0) — 2026-11-05

### Added

* **chat:** arm a goal and start it with the operator's next message ([550dc0c](https://github.com/kabmo-labs/kabmo/commit/550dc0c80e8abc6b0d0532b385da937657bdc977)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#if](https://github.com/kabmo-labs/kabmo/issues/if)
* **cli:** name the install command Kabmo requires, and add `kabmo doctor` ([e19969f](https://github.com/kabmo-labs/kabmo/commit/e19969f83cf6187e451eb3590dbe39c7d1b24e69)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** restyle the send and stop controls as one action pair ([1c19882](https://github.com/kabmo-labs/kabmo/commit/1c19882eaa5469559b4f58605dc06a24d1d63bf9)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#c8321e](https://github.com/kabmo-labs/kabmo/issues/c8321e)

### Changed

* **copy:** remove the em dash from every string the UI shows ([635847e](https://github.com/kabmo-labs/kabmo/commit/635847e7a3c084c2556b6274f857433549a0e577)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** drop a goalArm prop the committed types do not declare ([f52119d](https://github.com/kabmo-labs/kabmo/commit/f52119d5519fbb852cbb3531f9145beb0d486f0c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** put the model and mode controls on the readable level ([26df853](https://github.com/kabmo-labs/kabmo/commit/26df85323886252fa275ea580941fcb61d211b00)) (thanks [@rajebdev](https://github.com/rajebdev))
* **glass:** make composer popovers opaque so text behind them stays hidden ([4153450](https://github.com/kabmo-labs/kabmo/commit/415345057d4678616aef6a66f6d6b31d770f8597)) (thanks [@rajebdev](https://github.com/rajebdev))
* **icons:** tint every icon legibly, and stop discarding a call site's colour ([06351fd](https://github.com/kabmo-labs/kabmo/commit/06351fd60be6b2b4e9a6c43490c8cc468c0d1248)) (thanks [@rajebdev](https://github.com/rajebdev))
* **models:** state the compat flag that makes omp send an attached image ([a03ab6b](https://github.com/kabmo-labs/kabmo/commit/a03ab6b4d8b7f739a090a452636efa0d15d6d9d3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** carry the load-failure flag through the controller ([dc67efc](https://github.com/kabmo-labs/kabmo/commit/dc67efc56827fe1966ec8db6573dda86e22bf81e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** keep the muted ink a lightness ramp and add a solved AA level ([d3506df](https://github.com/kabmo-labs/kabmo/commit/d3506df5b7c4c7ad29e869ffde271fe0cb919581)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** add the three extracted hooks the shell already imports ([3127c4a](https://github.com/kabmo-labs/kabmo/commit/3127c4affa8974f3b75216c12cedf4d8aecf37d4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** finish the touch-target and type-scale pass in the composer ([d6430fe](https://github.com/kabmo-labs/kabmo/commit/d6430fee64f890cc2b8b5029d3cda1828d59a62b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ui:** give phone controls a 44px target and dialogs a keyboard contract ([edd30ad](https://github.com/kabmo-labs/kabmo/commit/edd30ad147353813123a152480924d3f31c4575f)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.21.1](https://github.com/kabmo-labs/kabmo/compare/v0.21.0...v0.21.1) — 2026-11-05

### Fixed

* **icons:** mute an icon by removing colour, not by darkening it ([dd7056b](https://github.com/kabmo-labs/kabmo/commit/dd7056b0b22ca53029c38b6765aa37a09a6709e6)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.21.0](https://github.com/kabmo-labs/kabmo/compare/v0.20.0...v0.21.0) — 2026-11-04

### Added

* **readme-media:** capture stills in the shipped look and verify each one ([8bfd283](https://github.com/kabmo-labs/kabmo/commit/8bfd2837b0ec8eb1208d3eb06a23782e6076c58d)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **readme:** show the glass surface with full-colour icons, and call the product a web console ([a13b248](https://github.com/kabmo-labs/kabmo/commit/a13b248e90672231e59c387fa097edbe2875f2d5)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **glass:** keep a switch knob opaque by excluding it from the canvas well ([687f045](https://github.com/kabmo-labs/kabmo/commit/687f045f6de9f0452d80a4422f34ac38a4db15ab)) (thanks [@rajebdev](https://github.com/rajebdev))
* **icons:** solve the light icon tone per hue instead of one pair ([2a69ecd](https://github.com/kabmo-labs/kabmo/commit/2a69ecdbf57bf09f942f3f8c655b749b5b7333c4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **session-sidebar:** paint the stuck folder header on the phone ([f1a5372](https://github.com/kabmo-labs/kabmo/commit/f1a53722f67f109f10d25a4579018801f6347783)) (thanks [@rajebdev](https://github.com/rajebdev))

### Removed

* Revert "fix(release): build a shell only when its version moved" ([2ffe027](https://github.com/kabmo-labs/kabmo/commit/2ffe02706ee43ae64dfea510416ee6e713dfcba8)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.20.0](https://github.com/kabmo-labs/kabmo/compare/v0.19.0...v0.20.0) — 2026-11-04

### Added

* **panel-plugins:** add Update per plugin and Update all ([497a765](https://github.com/kabmo-labs/kabmo/commit/497a765977f6e20b3e89e0e70b6d0c51cf129842)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **release:** build a shell only when its version moved ([75cb3cd](https://github.com/kabmo-labs/kabmo/commit/75cb3cd56ad6f38c29be3f85d120fb863ffb5537)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.19.0](https://github.com/kabmo-labs/kabmo/compare/v0.18.0...v0.19.0) — 2026-11-04

### Added

* **git-panel:** spin the Sync glyph while a pull or push is in flight ([1565485](https://github.com/kabmo-labs/kabmo/commit/15654854cf502305866bb5ba8dde8685d91f8462)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** add a glass surface style and a two-axis icon colour mode ([049a100](https://github.com/kabmo-labs/kabmo/commit/049a10073e0e94de12c15d1b6f06db61bca5b142)) (thanks [@rajebdev](https://github.com/rajebdev))
* **theme:** port nine newer palette families and guard the glass composite ([0c46f3f](https://github.com/kabmo-labs/kabmo/commit/0c46f3fa8239720b41285da9bf9843e6997f9963)) (thanks [@rajebdev](https://github.com/rajebdev))
* **wordmark:** give the header lockup a soft halo on dark palettes ([49d4938](https://github.com/kabmo-labs/kabmo/commit/49d49388deaffcabbf402bda384c41e0276aea13)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **icons:** resolve the repo root without URL.pathname, which breaks on Windows ([db8e9e9](https://github.com/kabmo-labs/kabmo/commit/db8e9e9b201a6cc8e935bf6b22b18cd1d120956c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **queue:** keep queued follow-ups in order and parked while omp is busy ([9e860ca](https://github.com/kabmo-labs/kabmo/commit/9e860cad92a4bd51922093141bbfb029326d597f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **rpc:** keep an aborted run's verdict through agent_end compaction ([7047281](https://github.com/kabmo-labs/kabmo/commit/70472818b43908d818792ccb59e3888097cfb3d8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **rpc:** read the advertised transport ceilings and survive a bad chunk ([c13dc08](https://github.com/kabmo-labs/kabmo/commit/c13dc08875f27f960dbdb27188b33f751b91006d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.18.0](https://github.com/kabmo-labs/kabmo/compare/v0.17.0...v0.18.0) — 2026-11-03

### Added

* **about:** open each product's running-release notes from its version line ([57baed5](https://github.com/kabmo-labs/kabmo/commit/57baed56d10d5a176037baca260df732648b673c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **agents:** edit omp's own definition files, with omp's own keys ([5348f35](https://github.com/kabmo-labs/kabmo/commit/5348f35f3f3a476d5287a2a62152d1c7ee35ff2a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **browser:** annotate the user browser panel and send the marks to chat ([8b2dbcf](https://github.com/kabmo-labs/kabmo/commit/8b2dbcf04246e639aff72b4a6775c24160cc881f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **browser:** close the agent's tabs from the browser panel ([67bb753](https://github.com/kabmo-labs/kabmo/commit/67bb753fca64b1c01ada80a7d938d771c9a5ac5c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **browser:** name an annotation's region and read its element when the page allows ([5fcbfcb](https://github.com/kabmo-labs/kabmo/commit/5fcbfcbc0b93188e0ccecf85e4bd4e410e075daf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** review a rendered markdown document block by block ([9a6b8f5](https://github.com/kabmo-labs/kabmo/commit/9a6b8f5e299ab92326b0feefcdb7cec4c7e5c0d1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** name what a config row's draft cannot be parsed as ([deed9a2](https://github.com/kabmo-labs/kabmo/commit/deed9a29cc367bc2f95ccb9b7f58a5cf20545aeb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** rebuild the OMP Engine panel's controls around what omp reports ([4f27635](https://github.com/kabmo-labs/kabmo/commit/4f276351f967cfae20bb1f248e15ef5cf5ccd906)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** add tui tool-render style, coloured terminal text without a card ([a77421c](https://github.com/kabmo-labs/kabmo/commit/a77421cceb78ad26947397fad885784222867c65)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tools:** state omp 18.16.0's minimized bash output and bump the pin ([78dec3b](https://github.com/kabmo-labs/kabmo/commit/78dec3b231195bfef8c252f55d9ddffd8a8dbf36)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** index token usage on disk and report it per provider ([ba4c31a](https://github.com/kabmo-labs/kabmo/commit/ba4c31a6d3593df152ad66217687573b913556c4)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **omp:** drop MCP from the shared utility child ([902b20d](https://github.com/kabmo-labs/kabmo/commit/902b20d8c65a604df47ed647f51f8703ea7b7ade)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** coalesce PTY reads into bounded frames ([f053d0c](https://github.com/kabmo-labs/kabmo/commit/f053d0c2c335eab5a243e05d24993e574c59ceee)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **agents:** read a Windows path, and stop the settings suites leaking ([43d1379](https://github.com/kabmo-labs/kabmo/commit/43d1379fb32ccd4b58fad73cfe60df3fcfd474ae)) (thanks [@rajebdev](https://github.com/rajebdev))
* **behavior:** scroll the line numbers with the text and report a refused copy ([1f9467d](https://github.com/kabmo-labs/kabmo/commit/1f9467d7444a610559feff33fd3244026d71b2e5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **browser:** seed the agent panel's first frame instead of waiting for one ([8a2aeb9](https://github.com/kabmo-labs/kabmo/commit/8a2aeb96b08b868f2e8a823f9ef4ef7590fefd4a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep the landing draft in memory instead of the fallback session ([1c7d11e](https://github.com/kabmo-labs/kabmo/commit/1c7d11e322389897fb67f97ea341fe426f883df5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diff:** count changes from the merge view's own chunks ([b43f9fe](https://github.com/kabmo-labs/kabmo/commit/b43f9fe9c7432f19a9eb8dc69b644ba549c21cba)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mcp:** answer with the server list instead of an empty object ([ed9ce86](https://github.com/kabmo-labs/kabmo/commit/ed9ce864246ea786e6c1e11cf17ae97e51a6a01e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** re-enable an extension instead of answering nothing to do ([9200671](https://github.com/kabmo-labs/kabmo/commit/920067156e504a992435f398315827fae2c2d7d3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** send every command as one frame so image prompts reach the model ([718f867](https://github.com/kabmo-labs/kabmo/commit/718f867b669aad10cebb8fc6f29fbc82480c6a2f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **read:** render XML section wrappers in omp docs as headings ([29fe534](https://github.com/kabmo-labs/kabmo/commit/29fe5347ef5e650eb8afec44660a788a026bb104)) (thanks [@rajebdev](https://github.com/rajebdev))
* **router:** follow the live window, and stop the suites leaking globals ([33c7042](https://github.com/kabmo-labs/kabmo/commit/33c7042b0f9af8cca3eff34a9325feb4fb8cabc2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** make the Agents, Commands, MCP and Skills panes report their writes ([e745b36](https://github.com/kabmo-labs/kabmo/commit/e745b36b49b767f883ea562814b54b023aeee536)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** report every write's real outcome instead of assuming success ([9a0a5f8](https://github.com/kabmo-labs/kabmo/commit/9a0a5f80678eba5eb3df8446b14e388823784aab)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** drop a duplicate applyLoading, and wait for the page instead of a timer ([01dd09e](https://github.com/kabmo-labs/kabmo/commit/01dd09e38764d5c4739fa8ceae92ac94e4fdd249)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** keep a subframe navigation inside the user browser panel ([a536244](https://github.com/kabmo-labs/kabmo/commit/a5362445b74506a99eaff1bbb2d318959ae62614)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** stop the phone shells crashing and signing out on a server switch ([ddd3220](https://github.com/kabmo-labs/kabmo/commit/ddd3220ec055c711a446d843088738955fa72438)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** portal the folder and server menus so no sticky row can cover them ([92067ef](https://github.com/kabmo-labs/kabmo/commit/92067efb23bc26d05bb3c8f34ce2aed78c1fcb52)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** treat a backpressured send as delivered ([7fd4a3c](https://github.com/kabmo-labs/kabmo/commit/7fd4a3c1bd342dc9ab36cf55d51cd19e21abf021)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.17.0](https://github.com/kabmo-labs/kabmo/compare/v0.16.0...v0.17.0) — 2026-11-02

### Added

* **editor:** show whitespace on the selection, and drop indent guides ([c5551af](https://github.com/kabmo-labs/kabmo/commit/c5551aff023e5a12ba4d5934ad27c0e7efd7e90b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.15.0 and lead job rows with the intent it adds ([be44d55](https://github.com/kabmo-labs/kabmo/commit/be44d5547d1c50ce1829b16c43700788927825c3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** make Settings → Projects a working editor, with a custom accent ([bb251c4](https://github.com/kabmo-labs/kabmo/commit/bb251c4c46dbb5582340f44ac9873b0a12b7f088)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** add a server switcher to the Android and iOS console ([9ccc562](https://github.com/kabmo-labs/kabmo/commit/9ccc562cd157d8c0224716024c5ec6a7c29f1905)) (thanks [@rajebdev](https://github.com/rajebdev))
* **skills:** import skills from any git repository ([a9b73c7](https://github.com/kabmo-labs/kabmo/commit/a9b73c768079d1874364ed0eba75ca68ab29a87a)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **ci:** raise one workflow per push to main ([af26528](https://github.com/kabmo-labs/kabmo/commit/af265280332dbf80a9961d92dde1e856793e0145)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** scope SVG ids before sanitizing so a gradient keeps its paint ([6318bb5](https://github.com/kabmo-labs/kabmo/commit/6318bb52ac173f86a6215f0e9ae8c6a8ba381a94)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#body](https://github.com/kabmo-labs/kabmo/issues/body) [#body](https://github.com/kabmo-labs/kabmo/issues/body) [#id](https://github.com/kabmo-labs/kabmo/issues/id)
* **files:** make a collapsed folder chain navigable, and drop-highlight the hovered row ([e87ffcb](https://github.com/kabmo-labs/kabmo/commit/e87ffcbf950def9c622629ed4c2ced9c6df7d515)) (thanks [@rajebdev](https://github.com/rajebdev))
* **release:** commit the shell bumps only after every build passed ([12f3665](https://github.com/kabmo-labs/kabmo/commit/12f36659654ffa52b5abc132c90e3aa3de2ce7cf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** open a real file panel for uploads in the macOS and Android shells ([0de09e4](https://github.com/kabmo-labs/kabmo/commit/0de09e4d9593f87e2bfbf610ba31295c5d927c3e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** read a macOS/Linux shell as desktop, not as an iPhone ([26333b1](https://github.com/kabmo-labs/kabmo/commit/26333b1428f1e196df89ea6afad14ab2c921eb31)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.16.0](https://github.com/kabmo-labs/kabmo/compare/v0.15.0...v0.16.0) — 2026-10-31

### Added

* **model-picker:** pin provider headings while the model list scrolls ([567be1e](https://github.com/kabmo-labs/kabmo/commit/567be1e69d706e9d81c7e21b34537c96e8bb8ce4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **stats:** stop a process, and report footprint and available memory ([8a8a6c4](https://github.com/kabmo-labs/kabmo/commit/8a8a6c4e8f7119b0b1d32679cbc8a6301f86075a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **wiki:** read phone wiki pages with a floating page-list modal ([3de287a](https://github.com/kabmo-labs/kabmo/commit/3de287a5430aa652d5756d040fbfa1e13bc5f272)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **sessions:** answer the subagent badge without reading full transcripts ([c31d8b1](https://github.com/kabmo-labs/kabmo/commit/c31d8b1c7b36c6800adb50af345dc66beb2ccddb)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **kabmo-sdk:** stop requiring @types/node to read signalName ([f32cb16](https://github.com/kabmo-labs/kabmo/commit/f32cb169da54c3c294777e0bc1ca7e09a755e8a1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **lifecycle:** report physical footprint as the process memory ([af1dced](https://github.com/kabmo-labs/kabmo/commit/af1dcedf241dec712394e78b71b9f6ac03ce5e16)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.15.0](https://github.com/kabmo-labs/kabmo/compare/v0.14.1...v0.15.0) — 2026-10-31

### Added

* **command-runner:** open with every command file group collapsed ([2387306](https://github.com/kabmo-labs/kabmo/commit/2387306380195e89bbf2324247b76ebd3b0e510b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-panel:** widen the commit history dialog on desktop ([f48dcdb](https://github.com/kabmo-labs/kabmo/commit/f48dcdb17105344e9634ca848b3312c696fc1fbf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** enlarge the settings dialog to a 1280px desktop canvas ([8bc6228](https://github.com/kabmo-labs/kabmo/commit/8bc6228a06d613fdb210450e223496a19b2afbd9)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** land the scroll-to-bottom jump at the tail instead of stopping part way ([418a2c1](https://github.com/kabmo-labs/kabmo/commit/418a2c16b993ac5a1780557eadea5d5c552dee7c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** keep the stretched glass card opaque over the transcript ([0910b8e](https://github.com/kabmo-labs/kabmo/commit/0910b8ef27e5377adc0798ccdfa81551358090ad)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** stop reporting subfolder files as deleted ([91467d4](https://github.com/kabmo-labs/kabmo/commit/91467d4a10835f65c012aa2061883ee857250318)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.14.1](https://github.com/kabmo-labs/kabmo/compare/v0.14.0...v0.14.1) — 2026-10-30

### Fixed

* **chat:** keep a thinking block open when its row leaves the mount window ([231ab98](https://github.com/kabmo-labs/kabmo/commit/231ab98822f4c060bd8eb8428e3954ff756b43b1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **command-runner:** give a run the PATH a terminal would have ([8750ba2](https://github.com/kabmo-labs/kabmo/commit/8750ba2bb365c032aa2cc2d61ef1f38b141195cd)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** draw a viewBox-only SVG preview at a real size ([9177dca](https://github.com/kabmo-labs/kabmo/commit/9177dca76d5e81b16f751ffab8117ce210db1797)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** draw the phone drawer's folder header on its own surface, and size its rows like that header ([2e93c9a](https://github.com/kabmo-labs/kabmo/commit/2e93c9a70fa1e9d1cefb13b731547a110add4121)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.14.0](https://github.com/kabmo-labs/kabmo/compare/v0.13.0...v0.14.0) — 2026-10-30

### Added

* **chat:** let the composer draw in five selectable styles ([8695897](https://github.com/kabmo-labs/kabmo/commit/86958972d9bf28e3ae944887ab438e6fadc97b26)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** let the transcript draw tool calls in four selectable styles ([690e78f](https://github.com/kabmo-labs/kabmo/commit/690e78f3262d8787c30815ca25214c6a6e1a4e22)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.14.0 and adopt the three surfaces it exposes ([e0747a1](https://github.com/kabmo-labs/kabmo/commit/e0747a1ad7952ab0dfd0c02b0759981dff32e4f4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** group the Chats category into a master/detail sidebar ([c2c10eb](https://github.com/kabmo-labs/kabmo/commit/c2c10ebc96ddd902df0ba425f341979753c763ad)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** archive a session batch from the selection bar ([13159f1](https://github.com/kabmo-labs/kabmo/commit/13159f1b1d8cffeb06d16397c6434651909d85e3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** let the session sidebar draw a classic or modern chrome ([acab5e9](https://github.com/kabmo-labs/kabmo/commit/acab5e9bb814a23e034d4fd737ae24fc4939982d)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **server:** move the post-listen boot into its own module ([24c2da3](https://github.com/kabmo-labs/kabmo/commit/24c2da31c7a7695b0bc56c7fa55cad453e63d9aa)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **composer:** name the provider of a shared model in the favorites and recent rails ([1e8c1e0](https://github.com/kabmo-labs/kabmo/commit/1e8c1e0a9ea39b6c78e24e124d2f815630bb3a3d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** keep a folded block unfoldable on WebKit and steady the E2E layer ([e5be69e](https://github.com/kabmo-labs/kabmo/commit/e5be69e2db82e62c5f50d2ed7e40b029afef1992)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** contain a background service's rejection instead of exiting ([e109f15](https://github.com/kabmo-labs/kabmo/commit/e109f158c6b9287c7bd2dddb220b793aa27c6d74)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.13.0](https://github.com/kabmo-labs/kabmo/compare/v0.12.0...v0.13.0) — 2026-10-29

### Added

* **chat:** add compact, wide and full width modes to the conversation ([97bc64b](https://github.com/kabmo-labs/kabmo/commit/97bc64ba0e2d2b937675c2069681861445247aba)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** grow the prompt box to seven lines, then scroll ([4a2fd03](https://github.com/kabmo-labs/kabmo/commit/4a2fd0317fca52956a06c559b50e17ef3f5641cc)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **browser:** paint screencast frames into a canvas and bound the editor cache ([0f82a64](https://github.com/kabmo-labs/kabmo/commit/0f82a64ff09228a6b082f0df4cc4c16a70880f25)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-forge:** drop the navbar readout, leaving the panel as the only surface ([cc20db7](https://github.com/kabmo-labs/kabmo/commit/cc20db7997aa29015567ea96b19491671bf4cc57)) (thanks [@rajebdev](https://github.com/rajebdev))
* **server:** answer the session model and thinking level from the file tail ([0f22b48](https://github.com/kabmo-labs/kabmo/commit/0f22b48277e2da2a5bed5d09f51bd37656c2e25d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **server:** collect once the process passes a memory ceiling ([ae3ffee](https://github.com/kabmo-labs/kabmo/commit/ae3ffee6567723c43912409c6d15d3d08bdd433a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **terminal:** release the WebGL context while the panel is hidden ([01a678b](https://github.com/kabmo-labs/kabmo/commit/01a678bea172b42de4d253516e39f25c9c89230c)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** trim the WebView when the system reports memory pressure ([a0b27aa](https://github.com/kabmo-labs/kabmo/commit/a0b27aa1d9e6edbf30d7b585b7e07ef1fbfb8b8e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **build:** align bun-types with the 1.4.4 runtime ([ed0e321](https://github.com/kabmo-labs/kabmo/commit/ed0e321b40354c4ce96d0061da401977782b2ba0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** land the jump rail on the clicked turn ([dd1e5bf](https://github.com/kabmo-labs/kabmo/commit/dd1e5bf65313137bab80fdad040320b554a504bd)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#60](https://github.com/kabmo-labs/kabmo/issues/60)
* **composer:** line the picker's provider mark up with the row grips ([529a74f](https://github.com/kabmo-labs/kabmo/commit/529a74fb0d5cb3051f66d829d7989023dcee110c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** put the picker's chevron on the stars' axis ([9bc871f](https://github.com/kabmo-labs/kabmo/commit/9bc871f101345d0356a5fef403fcb52abe7347ea)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** remember folded picker sections across chats ([3bee458](https://github.com/kabmo-labs/kabmo/commit/3bee4583de7ae7d8ef12719add5d97d57af8bb96)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** tidy the model hover card and anchor it to its row ([3becfe2](https://github.com/kabmo-labs/kabmo/commit/3becfe20a00a1e4d84d35ba1286db39a4212c5da)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-forge:** read a GitLab credential, and stop hiding merged requests ([b36c8bc](https://github.com/kabmo-labs/kabmo/commit/b36c8bc28f43dc3666d78c61cafd9b4a99ee67c1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ios:** reload the console when the OS kills the web process ([d478af2](https://github.com/kabmo-labs/kabmo/commit/d478af2e568c7a207f7598b4b89e234eba39ac0e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** reach the memory-pressure policy through the lib crate ([f8193d0](https://github.com/kabmo-labs/kabmo/commit/f8193d01da20c13c6ec817e58c993b0422bba42d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** tell WebKitGTK when the web process should trim ([f0f86ec](https://github.com/kabmo-labs/kabmo/commit/f0f86ecef0de1313793235dcc743e13652e00324)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** reload the console when the OS kills the web process ([42e6201](https://github.com/kabmo-labs/kabmo/commit/42e620180f021c0d388745f76ea122366b547d6d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** retry a plugin call that landed in a restart's boot window ([918e7b9](https://github.com/kabmo-labs/kabmo/commit/918e7b9ce1ed6d3198549ef906ddb55d0fcf4ba2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **plugins:** stop a plugin's throw from drawing the app twice ([4fb04d8](https://github.com/kabmo-labs/kabmo/commit/4fb04d8f5458c8df0c1a72e06987b382f502c518)) (thanks [@rajebdev](https://github.com/rajebdev))
* **providers:** read a provider icon from its base domain too ([1d14cb9](https://github.com/kabmo-labs/kabmo/commit/1d14cb98ec04699b024357c823e6c285848d9a85)) (thanks [@rajebdev](https://github.com/rajebdev))
* **scrollbars:** bind an arm to the container the input landed in ([a071d2c](https://github.com/kabmo-labs/kabmo/commit/a071d2cf75808eab5252fd2a1c0d9311f9f4b220)) (thanks [@rajebdev](https://github.com/rajebdev))
* **scrollbars:** keep a user's scroll inside the reveal gate when a frame runs long ([13b66ce](https://github.com/kabmo-labs/kabmo/commit/13b66ce70ebcddd9391e33fc92a1e4e3a5cb29f2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **scrollbars:** make one input arm one reveal, so a blocked frame cannot swallow it ([c4968c2](https://github.com/kabmo-labs/kabmo/commit/c4968c2d55a01b2fea7b90812e0d6b99d41dc451)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** make the two Windows-only assertions answer on Windows ([fb07699](https://github.com/kabmo-labs/kabmo/commit/fb07699eee8f16e7a653417c771befd560da9d0f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** pin the stub-cache age floor to whole-second timestamps ([22e9982](https://github.com/kabmo-labs/kabmo/commit/22e998233476ba88cb4c717942d3c33e757b57d0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** remove the temp directories unit suites left in $TMPDIR ([add4f2e](https://github.com/kabmo-labs/kabmo/commit/add4f2ebde7be1343cd3cad4ed0c0ded1b38ceb0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **test:** stop the compiled-fixture cache growing on every run ([2fc00a6](https://github.com/kabmo-labs/kabmo/commit/2fc00a644694d5d1c8e6b94f43f3d0b3b796bb9b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** lower the webview's memory target while minimised ([9049bd5](https://github.com/kabmo-labs/kabmo/commit/9049bd5d3b70484bde04214a9619905b96463646)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.12.0](https://github.com/kabmo-labs/kabmo/compare/v0.11.1...v0.12.0) — 2026-10-28

### Added

* **composer:** draw the picker with provider logos on an aligned grid ([f1c522e](https://github.com/kabmo-labs/kabmo/commit/f1c522e4b68d4d31a432b8c4539d59f38baf1987)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diff:** step through changed hunks from the diff toolbar ([bf36f31](https://github.com/kabmo-labs/kabmo/commit/bf36f31e2b4f9781c002f5cb23663df545349384)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** show git line blame on hover, with the line's own history ([f86b9d0](https://github.com/kabmo-labs/kabmo/commit/f86b9d0ec9279a1c41e3643e67fa4f35a62ab31d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** validate config files, band conflict markers, and report plugin errors ([e607646](https://github.com/kabmo-labs/kabmo/commit/e607646fdedb837752eefeba71ae256bd76d403a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-panel:** toast the outcome of a Source Control action ([e50d693](https://github.com/kabmo-labs/kabmo/commit/e50d6931cc4b0be2ffe7e6d816168848bc447c03)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** add the forge credential sheet and its write-scope probe ([41d5718](https://github.com/kabmo-labs/kabmo/commit/41d57182bc8c8e67e0a0e1ac8ae2bdbc5ae8b212)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** add the git-forge plugin for issues, requests and releases ([4848360](https://github.com/kabmo-labs/kabmo/commit/4848360881ba0dd5aa346e826f41d5dc56497033)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** give the forge plugin filters, CI, change review and writes ([0add3f5](https://github.com/kabmo-labs/kabmo/commit/0add3f5618b3dc8b643d37d2690b0236d8dd848f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panel-plugins:** report source, author, versions and placement on cards ([582f824](https://github.com/kabmo-labs/kabmo/commit/582f8245f4d3c16b18d85a960b9d317e4f6b93aa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** add a provider-list refresh control and a loading spinner ([2dafcbc](https://github.com/kabmo-labs/kabmo/commit/2dafcbc3005138bf2b6079c2d9f2e0d4ffb5b11c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** draw a models.yml provider with its own site's favicon ([31da1ed](https://github.com/kabmo-labs/kabmo/commit/31da1edd5af42c53845e07c2306d865874817e1a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** make the provider panel write what omp actually reads ([61acdb2](https://github.com/kabmo-labs/kabmo/commit/61acdb264b3ab632b0e307a947098f60e3b97d73)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** open documents from the OS in every shell ([15948bb](https://github.com/kabmo-labs/kabmo/commit/15948bb0c2499ae767709ace3cbb7986ef906c1a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** open the workspace that holds a streaming or brand-new chat ([0b7c47e](https://github.com/kabmo-labs/kabmo/commit/0b7c47e73ac841872a975d4acb969ec1b83aaae8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **usage:** draw both Usage surfaces with the provider's own web icon ([28d5822](https://github.com/kabmo-labs/kabmo/commit/28d5822860ec57e78c281f82717a938773a620d4)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* move the subsystem manual into the wiki ([ecde722](https://github.com/kabmo-labs/kabmo/commit/ecde722265071a0a22385c5a19f26c2e107cd59b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** drop the provider row's status dot and delete button ([9cacc39](https://github.com/kabmo-labs/kabmo/commit/9cacc393f0263b9e0f9e3f902ce9515fa1bc4169)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** keep the wait card when its result is not in the transcript ([fa20bff](https://github.com/kabmo-labs/kabmo/commit/fa20bfffa78d8132fc324786625254a1de8bc1a9)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** refresh the model picker on provider changes and persist collapsed sections ([2f47636](https://github.com/kabmo-labs/kabmo/commit/2f476361c44529d64c7276c15f77b09c9d1679e2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **db:** return the slot's own promise so a failed open is observed ([9de7154](https://github.com/kabmo-labs/kabmo/commit/9de7154eceeeb3282a5d0cdd9c91d1133c1fcd84)) (thanks [@rajebdev](https://github.com/rajebdev))
* **diff:** keep the shape control on the row at the panel floor ([0266983](https://github.com/kabmo-labs/kabmo/commit/0266983277103e4b61ccc577c61069673d6372b3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** keep Save as ahead of the reading aids on the row ([cffb220](https://github.com/kabmo-labs/kabmo/commit/cffb2204748e6e441b0af685df9e3362b7f8c9cd)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ios:** take no suggested name for a delivered document ([23f3b3a](https://github.com/kabmo-labs/kabmo/commit/23f3b3aee71a23a1cdc2d25a2096c02f97beadb4)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#if](https://github.com/kabmo-labs/kabmo/issues/if)
* **linux:** match the Exec line the installer actually writes ([7ac9b45](https://github.com/kabmo-labs/kabmo/commit/7ac9b452ff982c698ad3640f23f78cac5c7a61f5)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#if](https://github.com/kabmo-labs/kabmo/issues/if)
* **markdown:** bind the sanitizer to the live window, not the import ([7eca11b](https://github.com/kabmo-labs/kabmo/commit/7eca11bf292f42f66f16114184fd8a49fe6d022d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** list git-forge in the curated catalog, and bind the file to the tree ([bcd7174](https://github.com/kabmo-labs/kabmo/commit/bcd717467d834b9e56562528ece4df8a9fb64cd2)) (thanks [@rajebdev](https://github.com/rajebdev))
* **marketplace:** read the forge sub-resources from where each host keeps them ([0514bdc](https://github.com/kabmo-labs/kabmo/commit/0514bdcda30200e63b70fbad52ebbddf479befa5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **prewarm:** carry the live access mode so the prewarmed child is claimed ([afd6ccc](https://github.com/kabmo-labs/kabmo/commit/afd6cccc1b6a19bb4dd3d75319495a094d5da690)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** drop an unused import that fails the no-unused gate ([17c20e0](https://github.com/kabmo-labs/kabmo/commit/17c20e0cdcf01295667f2b5b424291ed3cf68d5d)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.11.1](https://github.com/kabmo-labs/kabmo/compare/v0.11.0...v0.11.1) — 2026-10-27

### Fixed

* **omp:** resume a session whose recorded model is gone, and report a refused send ([27bf161](https://github.com/kabmo-labs/kabmo/commit/27bf16181e9d7a1ef50aa1efb4977aff7e818f37)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.11.0](https://github.com/kabmo-labs/kabmo/compare/v0.10.1...v0.11.0) — 2026-10-27

### Added

* **diff-panel:** fold brace blocks and highlight the matched pair ([ab9cf96](https://github.com/kabmo-labs/kabmo/commit/ab9cf96bfdbd52efd5f7eaf3556016fd932c5262)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git-panel:** offer repository init when the folder is not a repo ([be5af8b](https://github.com/kabmo-labs/kabmo/commit/be5af8bdc72a84b464ee2d8741fc35f2fcda4c87)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** adopt 18.13.0 running-task telemetry and bump the pin ([dd75856](https://github.com/kabmo-labs/kabmo/commit/dd758562b33dcc5ed93be847d693b3907d360dcd)) (thanks [@rajebdev](https://github.com/rajebdev))
* **omp:** bump the pin to 18.13.1 and fix the approval gate it exposed ([c415464](https://github.com/kabmo-labs/kabmo/commit/c4154647a5452bf371c92597aee018a556d05161)) (thanks [@rajebdev](https://github.com/rajebdev))
* **release:** bump each artifact group in one commit ([52ce0ba](https://github.com/kabmo-labs/kabmo/commit/52ce0ba672b5540d4dff9c6fd3cf737dd8f92ee3)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **shells:** record the quit reply route and the GTK loop rule ([5ad90aa](https://github.com/kabmo-labs/kabmo/commit/5ad90aa830c07a211dab0209cd055695ff481979)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** render omp developer turns as a system notice on reload ([79ac3ff](https://github.com/kabmo-labs/kabmo/commit/79ac3ff9c05facb4a7fc1844e57341add00a2233)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** keep the GTK loop free while a server starts or updates ([b38e7b8](https://github.com/kabmo-labs/kabmo/commit/b38e7b86409c0992f48bd63b92efc75f1d4f3ecf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** deliver the quit reply on the main run loop ([323fb27](https://github.com/kabmo-labs/kabmo/commit/323fb2728b8151dab7ff9e43e54a9c182aea09e8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** bound the taskkill wait on the quit path ([7c369a1](https://github.com/kabmo-labs/kabmo/commit/7c369a12272c7c2fe4330a823c1a1fcbdad18bc9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.10.1](https://github.com/kabmo-labs/kabmo/compare/v0.10.0...v0.10.1) — 2026-10-27

### Fixed

* **editor:** hang the bracket guide from the pair's leftmost brace ([f5d1e85](https://github.com/kabmo-labs/kabmo/commit/f5d1e859959cadb5b9ae4d24922ce4b4e42c8b20)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** keep a markdown preview open when an outline row is clicked ([808bd1b](https://github.com/kabmo-labs/kabmo/commit/808bd1b74fb77e2a2ae1d54ff1f0d3b384064083)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** call run_javascript with its one callback argument ([b74a96f](https://github.com/kabmo-labs/kabmo/commit/b74a96fabeedd05161bc8cfb90e3226d778dea51)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** scroll the active panel chip into view ([5bcd887](https://github.com/kabmo-labs/kabmo/commit/5bcd887077402d4d27dcf002e25fbe94e130fe6a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **scrollbars:** stop the reveal from re-arming on programmatic scrolls ([a98d848](https://github.com/kabmo-labs/kabmo/commit/a98d848c52a936cdb5be6da03acbdafd3cd6570b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** paint every loading overlay from the active theme ([2e44585](https://github.com/kabmo-labs/kabmo/commit/2e44585ca6f147cfc25c6f7b12b432fd3df76118)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** draw the APK control's glyph on the phone footer ([91508ea](https://github.com/kabmo-labs/kabmo/commit/91508ea813bdffb21488735032199479968d7f3c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tool-renderers:** align every code gutter with its code ([39b7442](https://github.com/kabmo-labs/kabmo/commit/39b7442019053c972845a8ea8ef8e2777789bc50)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.10.0](https://github.com/kabmo-labs/kabmo/compare/v0.9.0...v0.10.0) — 2026-10-26

### Added

* **editor:** add Save As and the split editor ([d61c7ec](https://github.com/kabmo-labs/kabmo/commit/d61c7ec0602bfdaef8fd3eff0e72c6fee8d0d3cb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** close the editor panel's gaps — indent, data loss, tabs, typing ([f9739f2](https://github.com/kabmo-labs/kabmo/commit/f9739f263c7174c14db2db0078d82ac7f6ecf410)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** draw the bracket pair guide and parse with stream languages ([ae31841](https://github.com/kabmo-labs/kabmo/commit/ae31841113a274b6dab0d0708898ee312cc3b570)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** fold blocks and match brackets without a grammar ([07c3843](https://github.com/kabmo-labs/kabmo/commit/07c384398a08d59d6c4c1d0a034721059b0bbac1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** collapse single-child folder chains into one row ([46d9787](https://github.com/kabmo-labs/kabmo/commit/46d9787e24bef73a7c49fd6262c9e5002efa7a1a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **release:** publish the packages to GitHub Packages as a second, manual destination ([391352d](https://github.com/kabmo-labs/kabmo/commit/391352d302d75bfb0b78830abce25c3ba32f52ba)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** clear the drop overlay instead of counting nested drags ([f7fc85f](https://github.com/kabmo-labs/kabmo/commit/f7fc85f830020f7da70205504cf74723e4cfd4c0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** let a tool diff scroll inside its card ([744543b](https://github.com/kabmo-labs/kabmo/commit/744543b74b10612a9ca4bab527f13fcfc7dd892d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** return the stretched composer to its dock on send, on both layouts ([45e1f9b](https://github.com/kabmo-labs/kabmo/commit/45e1f9b3f4b971c62f3ce66eb4019a6eeef2c666)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** read the packument on stdin so Windows can skip published versions ([c4e4cd6](https://github.com/kabmo-labs/kabmo/commit/c4e4cd647c1bf2cbb442ba4c5516057ac6f52d10)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** give the web view its clipboard chords via an Edit menu ([9c72514](https://github.com/kabmo-labs/kabmo/commit/9c72514dc085afe1dec71efd2e94a5aea053c078)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** let the frame's resize band win over the page's drag region ([1de95f5](https://github.com/kabmo-labs/kabmo/commit/1de95f5d26391966f4257ecca2c1099fe67953c5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** open a dropped file by reading the shell's pasteboard ([2d88622](https://github.com/kabmo-labs/kabmo/commit/2d88622a6820e26ddf3ca25a1559795dae01f25e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** open the console settings modal from the menu bar ([e432bdb](https://github.com/kabmo-labs/kabmo/commit/e432bdb3572b87c2f91c845adcf5171f7b2a787e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **realtime:** repair a socket the browser never reported dead ([ee94bfb](https://github.com/kabmo-labs/kabmo/commit/ee94bfbf95830fbb608b0f57090e2e05af9b5e72)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** make the launch splash fill the window on macOS and Linux ([96c5bf3](https://github.com/kabmo-labs/kabmo/commit/96c5bf3d4372c5706d09403039efd46cd197996b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **toolbar:** make the overflow menu reachable and let the row fill its bar ([ab3cae5](https://github.com/kabmo-labs/kabmo/commit/ab3cae5599190652a9ec1e72aea29270b917057e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.9.0](https://github.com/kabmo-labs/kabmo/compare/v0.8.0...v0.9.0) — 2026-10-25

### Added

* **editor:** add compact and full width modes to the editor and diff toolbars ([a775579](https://github.com/kabmo-labs/kabmo/commit/a775579d9b4441e83aec86ffbb39f20f01565956)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** give the code editor its own Shiki colour theme ([b3d6b20](https://github.com/kabmo-labs/kabmo/commit/b3d6b20a071e7f51c45563929c91ab832741c63c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** open text files up to 32 MiB ([dccaaa6](https://github.com/kabmo-labs/kabmo/commit/dccaaa69b64481fb2bed169df9bb4f3dd3b975f1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** replace the editing surface with CodeMirror 6 ([6fe0b7f](https://github.com/kabmo-labs/kabmo/commit/6fe0b7fc0fb0459e864bc7cb497cdb5295652d69)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shell:** let the desktop shells install their own updates ([3279572](https://github.com/kabmo-labs/kabmo/commit/32795729d3e031583ca6d2c6725535e79f0194c0)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#if](https://github.com/kabmo-labs/kabmo/issues/if)

### Changed

* **editor:** bound the outline and stop stringifying the document per keystroke ([8f5dd23](https://github.com/kabmo-labs/kabmo/commit/8f5dd237d6c0ec3a43664ec24c9ab7e8dd9d7034)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** drop the dead weight the CodeMirror migration left behind ([00053b6](https://github.com/kabmo-labs/kabmo/commit/00053b63e2a9cad7bd232ae1d7aee02d91fe5de3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** record what the CodeMirror migration review found ([9b10ad3](https://github.com/kabmo-labs/kabmo/commit/9b10ad33e0927263b6a8f0aebc6e2d372c29b25b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** publish a running session's activity instead of the whole list ([779af9e](https://github.com/kabmo-labs/kabmo/commit/779af9ef02344594de00b235b63f4834d20d6065)) (thanks [@rajebdev](https://github.com/rajebdev))
* **tool-renderers:** defer syntax highlighting off the expand tap ([9e47d9c](https://github.com/kabmo-labs/kabmo/commit/9e47d9cc6cb895b85b1c0d563853c7df0d63568a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** split the session-state store under the size ceiling ([becf204](https://github.com/kabmo-labs/kabmo/commit/becf20441fcfa68d4cb276f68e1211a98b7037bc)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **auth:** let the native shells ask their update check without a session ([c11b144](https://github.com/kabmo-labs/kabmo/commit/c11b1441a4eb0f42829e9d88d5e7b17f0f14a69e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** keep a finished turn when a spawn adopts its id late, and fix two Windows paths ([a5363b3](https://github.com/kabmo-labs/kabmo/commit/a5363b349bb34aa9dec198bd7cd2e61aec00b85f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** recover a run whose terminal frames died with the socket ([58d13f0](https://github.com/kabmo-labs/kabmo/commit/58d13f0c337df9511ef5fb41d172d8d8a00e6ae4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** compile find patterns with the cursor's own flags ([4cfcb33](https://github.com/kabmo-labs/kabmo/commit/4cfcb339ce9640e7c401e829f4acbdc777e17f16)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** keep the line's indentation on insert-line-above ([d07c4ea](https://github.com/kabmo-labs/kabmo/commit/d07c4ead5c3c280a95bfbe3a5acdf3a171fd75e1)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** open a dropped file instead of inserting its text ([b34a830](https://github.com/kabmo-labs/kabmo/commit/b34a830713ee989b3b0988a614e9ffe5dcf2bffb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** stop reading the document's re-anchoring as the reader's scroll ([567426d](https://github.com/kabmo-labs/kabmo/commit/567426d345dac9b681c6d59fa97b7593065588d3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **lifecycle:** probe every address a bind host stands for ([6434fd8](https://github.com/kabmo-labs/kabmo/commit/6434fd8fbb8f5c318b293e4d0b5438b03171fd3f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux:** keep `schedule_relaunch` out of the `impl Shell` block ([a43edd6](https://github.com/kabmo-labs/kabmo/commit/a43edd6487a24b255c75c2a00005e13780898f36)) (thanks [@rajebdev](https://github.com/rajebdev))
* **telemetry:** stop shipping the whole transcript on the telemetry topic ([32c0e62](https://github.com/kabmo-labs/kabmo/commit/32c0e62f8d91f9bf9385f43795e057a51c960ed0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **workspace:** keep the editor's tabs across a transient root and a late read ([1ad94eb](https://github.com/kabmo-labs/kabmo/commit/1ad94ebd7db451e12dcacd0424bb2aa6343e254a)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree:** give the worktree its own dropdown, beside the workspace ([d1c60de](https://github.com/kabmo-labs/kabmo/commit/d1c60dee2996c2f830fad13fdb75a7acc0954516)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree:** re-read the list after a create, and de-flake two specs ([8422389](https://github.com/kabmo-labs/kabmo/commit/8422389aa2195ce0b002a6581b0ab341295b871b)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.8.0](https://github.com/kabmo-labs/kabmo/compare/v0.7.0...v0.8.0) — 2026-10-23

### Added

* **files:** nested create and rename, New Folder, and a long-press menu on touch ([5c35f17](https://github.com/kabmo-labs/kabmo/commit/5c35f1767de16751fe9d11172f9bf007424d631d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** a check-for-update button on every native shell ([b329219](https://github.com/kabmo-labs/kabmo/commit/b32921947cf63aa8712a15c553e3a4dc2fa0f3a4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** one launch splash on all five shells, drawn from the README wordmark ([8619f6b](https://github.com/kabmo-labs/kabmo/commit/8619f6b23b308fd47b49ec04141a9ae7a83937c8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree:** a chat is born in a git worktree, chosen before the first send ([01fe3ac](https://github.com/kabmo-labs/kabmo/commit/01fe3ac59282b5180e6672d5c39258fa1b8307df)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **agents:** three shell bugs, stated where the next edit will look ([b58fa04](https://github.com/kabmo-labs/kabmo/commit/b58fa04d058cb52378c6e252bd760a1ffa4603b8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **editor:** plan the CodeMirror 6 replacement, with measurements ([079a63e](https://github.com/kabmo-labs/kabmo/commit/079a63e19505dd77427e0e9f0f9948d009fcbed3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** research transport security and QR pairing ([0bd0bf2](https://github.com/kabmo-labs/kabmo/commit/0bd0bf29f3f82786acf14288dba9c09869b44ae6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** the caption buttons are a shared cluster's job ([88c531b](https://github.com/kabmo-labs/kabmo/commit/88c531bf8029c3cca4f3be36cad28389abe8d158)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** the desktop shells document the update offer they now have ([64542b8](https://github.com/kabmo-labs/kabmo/commit/64542b8ab8aafabc0913baaa2ab5ecdacd20378f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree:** record the seven defects the port found, and what is out of scope ([a9d67cd](https://github.com/kabmo-labs/kabmo/commit/a9d67cd532374a9674744b296f93c7d554f98019)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** open a running eval card so its streamed output is visible ([3c1807e](https://github.com/kabmo-labs/kabmo/commit/3c1807e277149d66a577167d09c732e49b51c327)) (thanks [@rajebdev](https://github.com/rajebdev))
* **eval:** line the gutter up with the code it numbers ([930c0ff](https://github.com/kabmo-labs/kabmo/commit/930c0ffe9cec2b75a87433fa73af9bacdfc831bc)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ios:** the splash wordmark is drawn in sRGB, not Generic RGB ([ded47ac](https://github.com/kabmo-labs/kabmo/commit/ded47ac57ab5a2fb71278556ef38db71c3cbf630)) (thanks [@rajebdev](https://github.com/rajebdev))
* **linux,windows:** stop child servers without freezing the window ([5c0a1b5](https://github.com/kabmo-labs/kabmo/commit/5c0a1b5ce1d1137b0887bb6abcfe66a6ebf4d407)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** fail the window suite instead of hanging, and cap it at 120s ([61a7336](https://github.com/kabmo-labs/kabmo/commit/61a733641904f4fac0e1d1923ca280358f671057)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** let the traffic lights be clicked ([93bc11e](https://github.com/kabmo-labs/kabmo/commit/93bc11ecd38b5c78a6e76165b18b74b1482aca49)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** quit without freezing the window ([d795d44](https://github.com/kabmo-labs/kabmo/commit/d795d44756fb9cf1f2fd7ac3ffe839c6c5dcf369)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** stop the window suite hanging on a press into a traffic light ([69b20ca](https://github.com/kabmo-labs/kabmo/commit/69b20ca8235ffa17accbbfb5682e5b03374eaf6e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** apply bundled plugin updates when the store's version did not move ([08d024d](https://github.com/kabmo-labs/kabmo/commit/08d024db806dea008f10a66f9affe74f87876e5e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **shells:** a drag region must not swallow its own controls ([b0dcd17](https://github.com/kabmo-labs/kabmo/commit/b0dcd1750d6b36d5fc35bfd63d37bbb319affc20)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** resolve a folder's sessions through the canonical path ([cb74af8](https://github.com/kabmo-labs/kabmo/commit/cb74af8d160ac492f7b260273586ed1687a79500)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree-modal:** seed the form on mount so the first paint is usable ([538ad34](https://github.com/kabmo-labs/kabmo/commit/538ad34a766521b9e539d18d1d05833aaa6430a5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktrees:** answer a dirty refusal with 409, not 400 ([3baa68a](https://github.com/kabmo-labs/kabmo/commit/3baa68aed06583408685ba055b6cbc8bc4e433e0)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktrees:** copy env files as files, and await the topology invalidation ([ba90775](https://github.com/kabmo-labs/kabmo/commit/ba9077599760dafa2097c23af40a9d6377c0c15d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktrees:** count chats in a worktree that lives outside the checkout ([64ec214](https://github.com/kabmo-labs/kabmo/commit/64ec214359b5a16d9e44585b5030e15546e23999)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktrees:** name a worktree by its last segment on any separator ([d21d0e0](https://github.com/kabmo-labs/kabmo/commit/d21d0e07f31df343d47a0bf000d054df57a51134)) (thanks [@rajebdev](https://github.com/rajebdev))
* **worktree:** the sidebar row reaches Category, and drop the dead dropdown local ([b6b5c2b](https://github.com/kabmo-labs/kabmo/commit/b6b5c2b0034048804b84f6d8231be622cabf51e9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.7.0](https://github.com/kabmo-labs/kabmo/compare/v0.6.1...v0.7.0) — 2026-10-23

### Added

* **release:** build both architectures and every package format for the desktop shells ([bf020a7](https://github.com/kabmo-labs/kabmo/commit/bf020a7c11551753d7477b20333cb7276fbaaf60)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.6.1](https://github.com/kabmo-labs/kabmo/compare/v0.6.0...v0.6.1) — 2026-10-23

### Fixed

* **windows:** name GH_REPO on the attach step, which checks nothing out ([0ebc8ad](https://github.com/kabmo-labs/kabmo/commit/0ebc8adbcfc02f5395a4009f04eb501150504063)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.6.0](https://github.com/kabmo-labs/kabmo/compare/v0.5.3...v0.6.0) — 2026-10-23

### Added

* **ios:** a native iOS shell, and one update contract for both shells ([5f147d8](https://github.com/kabmo-labs/kabmo/commit/5f147d8b42d092cb327b34e0e767447fa694c757)) (thanks [@rajebdev](https://github.com/rajebdev)), closes [#if](https://github.com/kabmo-labs/kabmo/issues/if)
* **linux:** a native Linux shell, released by a version bump ([221f631](https://github.com/kabmo-labs/kabmo/commit/221f6318a018fe37a0df3816865cbb2c60c01f9b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** a native macOS shell, released by a version bump ([e7f60ea](https://github.com/kabmo-labs/kabmo/commit/e7f60ea9223a1e9a0a1da0ed9af4fcf9f954ca2c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **settings:** model role presets with a model picker per role ([57345d7](https://github.com/kabmo-labs/kabmo/commit/57345d70d204e11b6601b504adfae7351df5ccad)) (thanks [@rajebdev](https://github.com/rajebdev))
* **stats:** a CPU/RAM navbar readout that opens the panel ([3d8b48e](https://github.com/kabmo-labs/kabmo/commit/3d8b48e87e9f090cc9c4b9a050feada7ed73b4fc)) (thanks [@rajebdev](https://github.com/rajebdev))
* **windows:** a native Windows shell, released by a version bump ([383adbc](https://github.com/kabmo-labs/kabmo/commit/383adbc8ce03c5a715c948152f1e49ef06d1face)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **desktop-layout:** extract the workspace keybindings ([17b493a](https://github.com/kabmo-labs/kabmo/commit/17b493af23ed8e71915835ad4e90bf255469684e)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** always title a session after its first run, on the session's model ([e5eebb8](https://github.com/kabmo-labs/kabmo/commit/e5eebb8e63600495d16dd93f8817b4ad03f33c05)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** pin working-tree line endings, and await the db close before deleting ([0c7de50](https://github.com/kabmo-labs/kabmo/commit/0c7de50315e62f997ca2e6324f80e05cfd11c723)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** assert the drag against the screen's own constraint, not a raw origin ([fc3cd2e](https://github.com/kabmo-labs/kabmo/commit/fc3cd2e3896d4806094883d6c7feed32bce4df5e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **macos:** rename the app entry point off main.swift so [@main](https://github.com/main) compiles ([eb58e98](https://github.com/kabmo-labs/kabmo/commit/eb58e984c956acd86d3688b8209597a989b60527)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** tighten a closed workspace folder to the list row rhythm ([230fb65](https://github.com/kabmo-labs/kabmo/commit/230fb65d2ed7fba8418b71651794d17bd280acb5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **queue:** keep the session receiver on a queued dispatch ([07d187d](https://github.com/kabmo-labs/kabmo/commit/07d187d9f6ba928e10f4f08c19d338db7dde8e09)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.5.3](https://github.com/kabmo-labs/kabmo/compare/v0.5.2...v0.5.3) — 2026-10-22

### Fixed

* **mobile:** draw the left dock strip whenever its rail is on ([5d37e0d](https://github.com/kabmo-labs/kabmo/commit/5d37e0d83bb89c224a71c5c7764fc14721d64ac0)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.5.2](https://github.com/kabmo-labs/kabmo/compare/v0.5.1...v0.5.2) — 2026-10-22

### Fixed

* **e2e:** gate the wait spec on the composer, not the sidebar row ([8bba8f0](https://github.com/kabmo-labs/kabmo/commit/8bba8f0121df5a2ebea5ff38d7813b5afd148b0f)) (thanks [@rajebdev](https://github.com/rajebdev))
* **e2e:** gate the wait spec on the spawn's adoption ([339d151](https://github.com/kabmo-labs/kabmo/commit/339d1518190ffc449a91c5370b97347a80ed9d0e)) (thanks [@rajebdev](https://github.com/rajebdev))
* **e2e:** size the wait picker's budget against the dependency's window ([fd76fcd](https://github.com/kabmo-labs/kabmo/commit/fd76fcd3fcd0b5f52d5b6d9d484f49f55ef108ad)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.5.1](https://github.com/kabmo-labs/kabmo/compare/v0.5.0...v0.5.1) — 2026-10-22

### Fixed

* **ci:** give the APK attach a repository to upload to ([eadc3bb](https://github.com/kabmo-labs/kabmo/commit/eadc3bb051ab7f9927ac3ab5a17e88c5d3b7b597)) (thanks [@rajebdev](https://github.com/rajebdev))
* **e2e:** give the wait picker a window longer than its own gate ([4a261cd](https://github.com/kabmo-labs/kabmo/commit/4a261cdfecdee67a4ae4355f08b51145e02d0696)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.5.0](https://github.com/kabmo-labs/kabmo/compare/v0.4.0...v0.5.0) — 2026-10-21

### Added

* **mobile:** give the phone a left dock with a chip strip ([7dfd658](https://github.com/kabmo-labs/kabmo/commit/7dfd6589d2711ac72610f9f0999113911a72774b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **release:** give the Android shell its own release channel ([2bc7b11](https://github.com/kabmo-labs/kabmo/commit/2bc7b110a451389bd2aeae6ce28cb5697bf09c87)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** sign every release with one keystore and install updates in-app ([88e01d1](https://github.com/kabmo-labs/kabmo/commit/88e01d1090cea12b6e324ee9ff44374e9872ce5b)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** grant the APK build the ceiling its body declares ([4fecbf4](https://github.com/kabmo-labs/kabmo/commit/4fecbf4c86eb719c51f3df4fc19a0531d92feb5d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** let the model label use the room it has ([3028778](https://github.com/kabmo-labs/kabmo/commit/3028778b5e40b8ade7cb2bd00f6a7222e94ee5e6)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** reserve the PWA window controls on the correct edge ([c0de76b](https://github.com/kabmo-labs/kabmo/commit/c0de76b8e80a7aa9c494ce13bb3af9aef019dd95)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** name the run spinner so the wait picker can be gated ([cb542d5](https://github.com/kabmo-labs/kabmo/commit/cb542d5958c849a7dde1fa1ae2afa19faa6b3604)) (thanks [@rajebdev](https://github.com/rajebdev))

### Removed

* drop the Android shell's separate release channel ([11a1185](https://github.com/kabmo-labs/kabmo/commit/11a11856c2a786d21031271e105ecee5076c930a)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.4.0](https://github.com/kabmo-labs/kabmo/compare/v0.3.1...v0.4.0) — 2026-10-21

### Added

* **android:** draw the README wordmark on the launch overlay ([3eaed86](https://github.com/kabmo-labs/kabmo/commit/3eaed86d6437f0e461dbd75ec9736bf958b444bf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **chat:** hold a new chat's prompt until another session finishes ([5e7922e](https://github.com/kabmo-labs/kabmo/commit/5e7922e4a7e3dd64c6d566fca78c0201d9968587)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** make the left column a dock with an optional plugin rail ([eb9348b](https://github.com/kabmo-labs/kabmo/commit/eb9348b8404dd4f06f15566d999aee2fb157d10c)) (thanks [@rajebdev](https://github.com/rajebdev))
* **panels:** reach the editor slot, and place each panel instance ([32862cf](https://github.com/kabmo-labs/kabmo/commit/32862cf315b24bb3654c7aa93b15db80ddf52368)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **server:** compress the production bundle, the shell and the font sheet ([d1fb9fe](https://github.com/kabmo-labs/kabmo/commit/d1fb9fe219b342197beb291ac8c4e304c7677e66)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** show the launch overlay when the console reloads itself ([1460a4a](https://github.com/kabmo-labs/kabmo/commit/1460a4a35b689c1da33ff40c354b103279a896bf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **ci:** repair the three failures on the main pipeline ([916f9cc](https://github.com/kabmo-labs/kabmo/commit/916f9cccc6c39048eba8d9dad85a67164000d297)) (thanks [@rajebdev](https://github.com/rajebdev))
* **db:** close a handle whose open was retired mid-flight ([4ce4e33](https://github.com/kabmo-labs/kabmo/commit/4ce4e337030d5cea9903825e6beae49412fe9007)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** align drawer columns, transcript gutter and compact composer ([64cda9f](https://github.com/kabmo-labs/kabmo/commit/64cda9f3f9b2d627f9df9d5f57b22e7388806d96)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.3.1](https://github.com/kabmo-labs/kabmo/compare/v0.3.0...v0.3.1) — 2026-10-21

### Fixed

* **android:** read the shell version through the tested reader, not a broken sed ([0f4c70e](https://github.com/kabmo-labs/kabmo/commit/0f4c70e561c865c0cc63118ca27d2199e585c130)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.3.0](https://github.com/kabmo-labs/kabmo/compare/v0.2.0...v0.3.0) — 2026-10-21

### Added

* **android:** show a progress overlay from launch until the console paints ([a8fa459](https://github.com/kabmo-labs/kabmo/commit/a8fa45903e62126503a4c0bace74b9b305be581d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **android:** version the shell from its own file, bumped by the release ([6d64752](https://github.com/kabmo-labs/kabmo/commit/6d64752e537e99e4542aa900c75f3257938a6393)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** offer the APK to an Android browser, not only to the app ([0da4700](https://github.com/kabmo-labs/kabmo/commit/0da4700ad4474dbbaf8adc421bb5da2bf282c7c5)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* record the shell version bump and the two APK offers ([251692c](https://github.com/kabmo-labs/kabmo/commit/251692c337c3c8c68f85227ca5044dd717efc1b0)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **android:** keep the session across a zoom change and a restart ([8810628](https://github.com/kabmo-labs/kabmo/commit/88106283303a0bdd060a1746e549f40663c306bf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **android:** make the page-zoom slider scale the page it names ([5e14428](https://github.com/kabmo-labs/kabmo/commit/5e14428fd6376ba920395f522b5d3cb52ed0204d)) (thanks [@rajebdev](https://github.com/rajebdev))
* **updates:** find the APK by scanning releases, not by asking for the latest ([602229b](https://github.com/kabmo-labs/kabmo/commit/602229bdbbc3d8cd99cf44d752138bcdb4975021)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.2.0](https://github.com/kabmo-labs/kabmo/compare/v0.1.0...v0.2.0) — 2026-10-20

### Added

* **android:** add the Kotlin WebView shell and its APK release job ([c2c355c](https://github.com/kabmo-labs/kabmo/commit/c2c355c8aa53d04cf7e807121aaadd1c5ddc6bf3)) (thanks [@rajebdev](https://github.com/rajebdev))
* **android:** let the hardware back button close what the page owns ([43ebe4a](https://github.com/kabmo-labs/kabmo/commit/43ebe4a5e9eb5749fae93dc372ffe85a03624289)) (thanks [@rajebdev](https://github.com/rajebdev))
* **android:** offer the APK download in the sidebar when a newer one exists ([678058b](https://github.com/kabmo-labs/kabmo/commit/678058bec157d82e4e2fd1f785dec846740b4c03)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** frame the chat composer like a tool render card ([6e002b1](https://github.com/kabmo-labs/kabmo/commit/6e002b11ee8672860e6f41cb7e40d8680b81ba67)) (thanks [@rajebdev](https://github.com/rajebdev))
* **composer:** one surface for the composer, and shrink it while a phone reads ([a9fc6c8](https://github.com/kabmo-labs/kabmo/commit/a9fc6c803a9291db21c36de9aa3d861a551e3b39)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** fold the phone header's rare controls by width, not by device ([54c8733](https://github.com/kabmo-labs/kabmo/commit/54c87335cf8023b057fdc477a33d506d98d521a7)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **android:** record the shell's contracts and their measured traps ([fc36444](https://github.com/kabmo-labs/kabmo/commit/fc3644464e19970bc9c0c9f91baffa505ff81bfb)) (thanks [@rajebdev](https://github.com/rajebdev))
* **packages:** document the plugin SDK and UI kit ([cf97e0e](https://github.com/kabmo-labs/kabmo/commit/cf97e0e6f481f4fb03d0b98db58151e0669fc1de)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **chat:** render a cardless ask inline instead of an empty modal ([92b6dbf](https://github.com/kabmo-labs/kabmo/commit/92b6dbf3caa798bb29baf676a96bdd121c722600)) (thanks [@rajebdev](https://github.com/rajebdev))
* **files:** list every directory entry instead of filtering by name ([5f24301](https://github.com/kabmo-labs/kabmo/commit/5f24301b5b1eaa54c94256c253ec1b44cb2095f8)) (thanks [@rajebdev](https://github.com/rajebdev))
* **fs:** spell listing paths POSIX, and isolate the batch-delete suite ([ac325dd](https://github.com/kabmo-labs/kabmo/commit/ac325dd6d9eb380304835f775d44660f814c3ed4)) (thanks [@rajebdev](https://github.com/rajebdev))
* **git:** reconcile a diverged branch on Sync instead of refusing ([47a70b5](https://github.com/kabmo-labs/kabmo/commit/47a70b59bbc90604621d410bf6415486022a15bf)) (thanks [@rajebdev](https://github.com/rajebdev))
* **layout:** keep a new chat's opened right panels across its first send ([1106756](https://github.com/kabmo-labs/kabmo/commit/11067564688be45db31b293cee639466d8d91bee)) (thanks [@rajebdev](https://github.com/rajebdev))
* **mobile:** stop the session title colliding with the header controls ([b5ae61b](https://github.com/kabmo-labs/kabmo/commit/b5ae61be94814d13eee2075b62903c713edbd7fa)) (thanks [@rajebdev](https://github.com/rajebdev))
* **search:** keep an already-open file on screen and clear the search fields ([15a8326](https://github.com/kabmo-labs/kabmo/commit/15a8326bae4b9d4e6c533d9eefe472203a056e73)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** move the phone toolbar's overflow into a ⋯ menu ([f1e238d](https://github.com/kabmo-labs/kabmo/commit/f1e238d10c106bad257cbcaf3167cbcc7559bcc9)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.1.0](https://github.com/kabmo-labs/kabmo/compare/v0.0.1...v0.1.0) — 2026-10-20

### Added

* **auth:** add a password visibility toggle to the login form ([b62461a](https://github.com/kabmo-labs/kabmo/commit/b62461ab36b44eb67804476a97913d8f2c1e2924)) (thanks [@rajebdev](https://github.com/rajebdev))
* **auth:** make the wordmark the login screen's only header mark ([a4a1a62](https://github.com/kabmo-labs/kabmo/commit/a4a1a62dd573e10eed333aa1f685f244d70ee8ab)) (thanks [@rajebdev](https://github.com/rajebdev))
* **brand:** draw the wordmark's K from the app icon and ship a standalone SVG ([0fd99d9](https://github.com/kabmo-labs/kabmo/commit/0fd99d9d14314936f9054140c6d838c771410df5)) (thanks [@rajebdev](https://github.com/rajebdev))
* **sidebar:** batch select and delete workspaces or sessions ([bbbd5fd](https://github.com/kabmo-labs/kabmo/commit/bbbd5fda6458021a1b52d7d8423b5f5608ae840f)) (thanks [@rajebdev](https://github.com/rajebdev))

### Changed

* **readme:** regenerate every capture and make it reproducible ([403fb3c](https://github.com/kabmo-labs/kabmo/commit/403fb3c4bde1bc8f5def02e7ca4b2b6f42543e1b)) (thanks [@rajebdev](https://github.com/rajebdev))

### Fixed

* **updates:** restart the copy the update installed ([e58fc6d](https://github.com/kabmo-labs/kabmo/commit/e58fc6d257594c1dc58cecd3304a65adbb2d2c1e)) (thanks [@rajebdev](https://github.com/rajebdev))

## [0.0.1] — 2026-10-20

Renamed the product from OMPChamber to Kabmo — the package name, release tags,
CLI command, environment variables and settings key all follow the new name.
