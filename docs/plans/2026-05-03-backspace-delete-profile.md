# Backspace Delete Profile Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let users delete the highlighted AWS profile from `awsp` by pressing Backspace in the normal profile picker.

**Architecture:** Keep the default launch flow as a profile picker. Replace the stock select prompt with a small local select prompt that returns either a switch or delete action. Deletion removes the matching section from both `~/.aws/config` (`[profile name]`) and `~/.aws/credentials` (`[name]`), then clears `~/.awsp` if it pointed at the deleted profile. After a delete action the picker opens again; after a switch action the CLI exits.

**Tech Stack:** Node.js ESM, Inquirer 13, `@inquirer/core` prompt primitives, `node:test`.

---

### Task 1: Add Pure Deletion Behavior

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`

**Step 1: Write failing tests**

Add tests for removing named sections from config and credentials text, preserving other sections and not deleting `default`.

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because deletion helpers do not exist.

**Step 3: Implement minimal helpers**

Add helpers to build section names and remove exact INI sections.

**Step 4: Run tests**

Run: `npm test`
Expected: PASS for helper tests.

### Task 2: Add Delete Action Flow

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`

**Step 1: Write failing tests**

Add tests for deleting a profile from both AWS files, clearing the selected profile value when needed, and keeping the prompt loop active after a delete action.

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because delete orchestration does not exist.

**Step 3: Implement minimal delete flow**

Read both AWS files, remove sections if present, write them back, and write an empty `~/.awsp` when the deleted profile is currently selected. Do not ask for confirmation before deleting.

**Step 4: Run tests**

Run: `npm test`
Expected: PASS.

### Task 3: Add Backspace-Aware Prompt

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`
- Modify: `package.json`

**Step 1: Write failing tests**

Add tests proving profile choices expose delete metadata and keep Enter selection behavior.

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because action-aware choice building does not exist.

**Step 3: Implement prompt**

Add a local prompt based on Inquirer select primitives. Enter returns `{ action: 'switch', profile }`; Backspace returns `{ action: 'delete', profile }` unless the active choice is `default`.

**Step 4: Run tests**

Run: `npm test`
Expected: PASS.

### Task 4: Manual Verification

**Files:**
- No code changes expected.

**Step 1: Run automated tests**

Run: `npm test`
Expected: all tests pass.

**Step 2: Run local prompt manually with throwaway HOME**

Create temporary AWS files, run the CLI, verify Enter switches and Backspace deletes only the selected profile after confirmation.
