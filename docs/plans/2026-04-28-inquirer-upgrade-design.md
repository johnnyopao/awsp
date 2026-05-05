# Inquirer Upgrade Design

## Goal

Modernize AWSP so it uses the latest `inquirer` package while preserving the existing shell-facing behavior: `awsp` prompts for a configured AWS profile, writes the selected profile to `~/.awsp`, and the sourced shell script exports or unsets `AWS_PROFILE`.

## Approach

The current code uses CommonJS and `inquirer@5`. The latest `inquirer` is ESM-first, so `index.js` will become an ES module and `package.json` will declare `"type": "module"`. The CLI will keep the same bin names (`_awsp_prompt` and `_awsp`) so the README alias remains valid.

## Behavior

Profile discovery will continue reading `~/.aws/config`. It will include `[profile NAME]` entries and append `default` as the default-profile choice. Selecting `default` will continue writing an empty `~/.awsp` value so `run.sh` unsets `AWS_PROFILE`.

## Testing

Add focused Node tests for config parsing and profile-output normalization. Keep interactive prompting out of unit tests, because that depends on terminal state. Verify the CLI loads under the upgraded dependency with `node index.js` against a temporary `HOME` that has no profiles.
