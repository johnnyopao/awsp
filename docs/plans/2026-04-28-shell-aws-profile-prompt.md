# Shell AWS Profile Prompt Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Show the active AWS profile in the user's zsh prompt.

**Architecture:** Add a small zsh helper in `~/.zshrc` that renders `${AWS_PROFILE:-default}`. Attach it to `RPROMPT` so it is visible without disturbing the existing left prompt managed by Zim.

**Tech Stack:** zsh prompt expansion, `~/.zshrc`.

---

### Task 1: Add AWS Profile Right Prompt

**Files:**
- Modify: `/Users/coco/.zshrc`

**Step 1: Check existing prompt config**

Run: `grep -n "RPROMPT\\|AWS profile" /Users/coco/.zshrc`

Expected: No existing AWS profile prompt block.

**Step 2: Add prompt block**

Append a guarded block that defines `aws_profile_prompt` and prepends it to `RPROMPT`.

**Step 3: Verify zsh config parses**

Run: `zsh -n /Users/coco/.zshrc`

Expected: exit 0.

**Step 4: Verify rendered function output**

Run: `zsh -ic 'AWS_PROFILE=dev; aws_profile_prompt'`

Expected: output contains `aws:dev`.
