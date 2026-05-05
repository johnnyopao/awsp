# Static Access Key Import Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let `awsp --add` import pasted long-lived AWS access keys as a named profile.

**Architecture:** Keep the existing `--add` flow: read argument or stdin, prompt for the profile name, write credentials/config, and switch the shell profile through `~/.awsp`. Add a credential parser that supports both existing STS assume-role JSON and pasted static key text. Format imported credentials with `aws_session_token` only when a token exists.

**Tech Stack:** Node.js ESM, Inquirer 13, `node:test`.

---

### Task 1: Parse Pasted Static Credentials

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`

**Step 1: Write the failing test**

Add a test that calls a new exported parser with text containing:

```text
AWS_ACCESS_KEY_ID: AKIAEXAMPLE
AWS_ACCESS_SECRET: secret/example
```

Expected result:

```js
{
  accessKeyId: 'AKIAEXAMPLE',
  secretAccessKey: 'secret/example',
}
```

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because the parser does not support static credential text.

**Step 3: Write minimal implementation**

Add a parser that recognizes key/value lines for `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and the user-provided alias `AWS_ACCESS_SECRET`. Keep the existing assume-role parser behavior intact.

**Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

### Task 2: Write Static Credentials Without Session Token

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`

**Step 1: Write the failing test**

Add a test for the credential formatter proving static credentials produce:

```ini
aws_access_key_id = AKIAEXAMPLE
aws_secret_access_key = secret/example
```

with no `aws_session_token` line.

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because formatter currently assumes a session token.

**Step 3: Write minimal implementation**

Update the formatter to append `aws_session_token` only when `sessionToken` is present.

**Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

### Task 3: Route `--add` Through the General Parser

**Files:**
- Modify: `index.js`
- Test: `test/index.test.js`
- Modify: `README.md`

**Step 1: Write the failing CLI test**

Add a CLI import test that passes pasted static credential text to `--add`, enters a profile name, and asserts `~/.aws/credentials` contains the two static credential lines without a session token.

**Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because the CLI still calls the assume-role-only parser.

**Step 3: Write minimal implementation**

Replace the import flow call to `parseAssumeRoleCredentials` with the new general parser.

**Step 4: Update README**

Document `awsp --add` with pasted static credentials and keep assume-role JSON examples.

**Step 5: Run all tests**

Run: `npm test`
Expected: PASS.
