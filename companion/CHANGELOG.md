# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0/).

## [2.2.0]

### Added

- Added support for variables.
- Added support for feedbacks.
- Added support for advanced message timing settings:
  - Timeout waiting for response before next attempt (in ms) (default 300 ms)
  - Timeout for next message after receiving response (in ms) (default 50 ms)
  - Max attempts before error (default 3)
- Added support, from old pr/13, for Kramer TailorMade an old Protocol 2000 matrix. Currently disabled, need to be tested on real hardware. The new TailorMode specific actions are hidden: `Select Output` / `Select Output (Dynamic)`, `Select Input` / `Select Input (Dynamic)`, `Take`, `Clear`, `Request Audio` / `Request Audio (Dynamic)`, `Request Video` / `Request Video (Dynamic)` and `Replace video input A by video input B`.

### Changed

- Split the code into several files for easier maintenance.
- Moved upgrade functionality to the upgrade framework.
- Re-arranged the config UI.

### Fixed

- Autodection of inputs, outputs and presents now works when the matrix supports it.

## [2.1.3]

### Changed

- Moved Kramer Matrix runtime to Node 26 

### Fixed

- The Front Panel Lock action shows Lock and Unlock. https://github.com/bitfocus/companion-module-kramer-matrix/issues/46.

## [2.1.2]

### Added

- CHANGELOG.md
- dependabot.yml
- Debug printouts when config is changed.

### Changed

### Fixed

- Reconnect is triggered when IP, Kramer protocol or transport protocol is changed.

_Releases prior to 2.1.2 are not documented here._

[Unreleased]: https://github.com/bitfocus/companion-module-kramer-matrix/compare/v2.2.0...HEAD
[2.2.0]: https://github.com/bitfocus/companion-module-kramer-matrix/releases/tag/v2.2.0
[2.1.3]: https://github.com/bitfocus/companion-module-kramer-matrix/releases/tag/v2.1.3
[2.1.2]: https://github.com/bitfocus/companion-module-kramer-matrix/releases/tag/v2.1.2
