# Inquirer Upgrade Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Upgrade AWSP to the latest `inquirer` package without changing how users switch AWS profiles.

**Architecture:** Keep the shell wrapper as the environment-mutating layer and keep Node responsible for listing profiles, prompting, and writing `~/.awsp`. Convert the Node entrypoint to ESM for compatibility with current `inquirer`.

**Tech Stack:** Node.js, npm, `node:test`, `inquirer@13.4.2`, POSIX shell.

---

### Task 1: Add Characterization Tests

**Files:**
- Create: `test/index.test.js`
- Modify: `package.json`

**Step 1: Write the failing tests**

Add tests for extracting named profiles from AWS config text and converting the selected default profile to the empty value expected by `run.sh`.

**Step 2: Run tests to verify they fail**

Run: `npm test`

Expected: FAIL because no test script/helpers exist yet.

### Task 2: Extract Pure Helpers

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`

**Step 1: Implement minimal exports**

Export `parseProfiles` and `profileValueForConfig` from `index.js`, and only run the CLI when `index.js` is executed directly.

**Step 2: Run tests**

Run: `npm test`

Expected: PASS.

### Task 3: Upgrade Inquirer

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `index.js`

**Step 1: Update module format and dependency**

Set `"type": "module"` and install `inquirer@13.4.2`.

**Step 2: Update imports**

Replace `require(...)` with ESM imports and keep `inquirer.prompt(...)`.

**Step 3: Run verification**

Run: `npm test`

Expected: PASS.

Run: `HOME="$(mktemp -d)" node index.js`

Expected: The CLI prints the no-profiles message and exits successfully.
