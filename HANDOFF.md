# AI IDE Hub — Project Handoff Log

> **Purpose:** This document is the single source of continuity for the AI IDE Hub project. It captures the full decision history, current state, pending work, and exact next steps so any new session (Claude, another AI agent, or future-you in a fresh context) can resume exactly where the previous session left off — with **zero context loss**.
>
> **If you are landing on this file fresh:** Read this entire document top-to-bottom before doing anything else. Then read the spec at `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md`. Then check the §"How to Continue" section at the bottom for the exact next action.

**Last updated:** 2026-05-04
**Project location:** `L:/Projects/Skills App/ai-ide-hub/`
**Repository:** local git, no remote yet
**Author:** tmsch <schmoyertm@gmail.com>

---

## 1. What This Project Is

A cross-IDE **control plane for AI development assets** — skills, MCP servers, agents, prompt packs, IDE rules, scripts, AGENTS.md packages, policy packs, and (V1.1) webhook templates — managed across multiple AI coding tools.

**V1 IDE targets (4):** Claude Code, Codex, Antigravity, VS Code with Copilot
**V1.1 IDE targets (+6):** Cursor, Windsurf, Cline, RooCode, Claude Desktop, MS Copilot

**Stack:** Tauri 2 + React 19 + Rust + Tailwind v4 + Radix UI + Monaco. SQLite via `sqlx`. Secrets in OS keychain via the `keyring` crate.

**Distribution:** Cross-platform installers (`.msi`, `.dmg`, `.deb`/`.AppImage`/`.rpm`).

**License:** MIT (planned). Personal-first; designed for eventual public OSS release on GitHub.

**Single-developer project** owned by tmsch. No team yet.

---

## 2. Reference Documents (Source Material)

Located at `L:/Projects/Skills App/Docs/`:

| File | Role |
|---|---|
| `AI IDE Asset Hub_ System Design and Strategy Report.md` | Strategic foundation, 5-vulnerability security model, ranked recommendations |
| `AI IDE Skills, Plugins, MCPs, APIs, Webhooks, Agents, and Tooling Research Report.md` | 5-layer architecture recommendation, curated catalog ideas |
| `ai-ide-hub-plan.html` | Visual mockup with example design tokens (warm cream, teal, Cabinet Grotesk + Satoshi) — **REFERENCE ONLY**, not a binding visual choice |
| `Complete Skills Installation List for AI IDE Hub*.md` | 250+ curated seed assets across 16 categories, with per-IDE compatibility flags and install paths |

The user also downloaded a v1.1 spec proposal (synthesizing Gemini 3.1 + Perplexity AI evaluations) at `C:/Users/tmsch/Downloads/ai-ide-hub-spec-v1.1.md` which became the basis for our v1.1 spec.

---

## 3. Project Files

```
L:/Projects/Skills App/ai-ide-hub/
├── .git/                                                 git repo, several commits
├── .gitignore
├── HANDOFF.md                                            <-- THIS FILE
└── docs/
    └── superpowers/
        └── specs/
            └── 2026-05-04-ai-ide-hub-design.md           the canonical spec (~1700+ lines)
```

The Tauri/React/Rust source code does **not exist yet**. Spec phase only.

---

## 4. Decision Log (chronological, every choice that shaped the spec)

### Phase 0 — Reality check on Skills-Manager.exe

- **Premise:** The user had an installed app called Skills-Manager (closed-source binary, jiweiyeah on GitHub) and wanted to QA + improve it.
- **Discovery:** Skills-Manager's GitHub repo is documentation-only. The README advertises "Tauri 2 + React 19 + Rust" but the source is not published. The MSI installer in `C:/Users/tmsch/Downloads/Skills.Manager_2.0.2_x64_en-US.msi` contains compiled Rust (unreadable) plus the bundled React frontend (extractable but not the goal).
- **Conclusion:** Cannot QA an app with no source. Reframe project from "fix Skills-Manager" to "build a from-scratch superior alternative."

### Phase 1 — Brainstorming (sections A–F approved)

| § | Decision | Rationale |
|---|---|---|
| Audience | **Path B**: personal-first, OSS-eventually | Matches user's "I just like the idea of having a central hub" framing |
| Form factor | **Tauri 2 + React 19 + Rust** | User wants polished native feel; OK with Rust learning curve |
| V1 scope | **Option 3**: Full Control Plane | User explicitly chose the most ambitious option |
| Modularity | Two layers: user feature toggles + WASM extensions | User asked for modular and extensible |
| Plugin SDK | Ship in V1 | User said "ship it all in v1" |
| Auto-improvement loop | Phase 1 critical path | User chose Phase 1 in brainstorm |
| Token optimizer | Three strategies (lossless / structural / compressive) with aggressiveness slider | User added this requirement late in brainstorm |
| Doctor + In-app docs | First-class concerns | User explicitly requested "self-troubleshooting" and "documentation for each feature" |

### Phase 2 — Multi-evaluator triage (v1.0 → v1.1)

After my v1.0 spec was committed, the user ran it through Gemini 3.1 and Perplexity AI evaluations. Both flagged my v1.0 as "boil the ocean" — too much for V1. The user synthesized their decisions and shared `ai-ide-hub-spec-v1.1.md`. I incorporated it.

**Major v1.0 → v1.1 changes:**

| Change | From | To |
|---|---|---|
| IDE adapters in V1 | 10 | 4 (rest → V1.1) |
| Seed assets in V1 | 250+ | 50 priority (rest → V1.1) |
| Auto-improvement loop | V1 | V2 |
| Compressive token optimizer | V1 | V2 |
| Native dylib extensions | V1 (alongside WASM) | V2 (WASM only in V1) |
| Symlink contract | implied | explicit symlink-first + copy fallback (§6.2) |
| Conflict resolution | missing | full design (§6.3) |
| MCP runtime design | "build it" | full pre-build design (§6.6) |
| MCP event logging | full BLOB payloads in SQLite | metadata only, 30-day TTL (§11) |
| Auto-update + rollback | missing | full design (§14) |
| Skills-Manager migration | missing | full design (§15) |
| SQLite schema | NULL trap on secrets | `'__global__'` sentinel |
| Eval log storage | `BLOB` in SQLite | `log_ref` to content-addressed blob store |
| Install-path tests | flat 10,000-test matrix | tiered smoke/extended/full (§6.5) |

### Phase 3 — V2+ roadmap preservation (§21 appended)

User asked: "include #commented v2 planned improvements in the code, so either put them directly in code where they would go or simply append them to the end."

Added §21 V2+ Roadmap Detail with:
- §21.1 Marker convention (`// V2: <summary> — see §21.<n>`)
- §21.2 Local LLM Acceleration (full design with `LocalLlmProvider`, llama-cpp-2, hardware detection, model storage, integration map)
- §21.3 Compressive Token Optimizer (depends on §21.2)
- §21.4 Auto-Improvement Loop
- §21.5 Native Dylib Extensions
- §21.6 Cloud Sync
- §21.7 Team Workspaces
- §21.8 Cloud Telemetry Upload
- §21.9 V1.1 items
- §21.10 V3+ items
- §21.11 Build-Time Inventory (auto-generated)
- §21.12 V2 Planning Trigger conditions

### Phase 4 — Theming clarification

User clarified: "I don't care what color it is, as long as it looks good. I don't even know what color Cabinet Grotesk or Satoshi is!" (Note: those are typefaces, not colors — both names came from the HTML mockup.) Real constraint: **light mode + dark mode required**.

Spec §12.1 updated: theming delegated to `ui-ux-pro-max` design phase. Light + dark + WCAG AA contrast + semantic color tokens are hard requirements; specific palette/typography is the design skill's call. Added AC #26.

### Phase 5 — MCP scope cut (config-only V1, supervisor V2)

User's sharpest cut. The full pre-build §6.6 MCP Runtime design was the highest-risk V1 piece. The user decoupled config management (V1) from process supervision (V2):

**V1 (kept):**
- Read each IDE's MCP config format and write server entries
- Inject keychain credentials at config-write time
- Verify server binaries are installed/findable
- Doctor checks: config validity, missing fields, binary path resolution
- Composio OAuth → keychain → IDE configs

**V2 (deferred):**
- McpHost process supervisor
- Unified `localhost:7474` endpoint and multiplexer
- Stdio transport, deadlock prevention, zombie cleanup
- Health monitoring + auto-restart
- Doctor process-health checks
- Token optimizer interception of MCP responses

**Forward compatibility built in:** `IdeAdapter` MCP methods and `McpServerEntry` design support both V1 (Stdio transport) and V2 (Http/Sse transport variants stubbed) without breaking changes.

### Phase 6 — Final cuts, additions, foundations (current)

User's final round before approval:

**Cuts:**
- Structural token optimizer → V1.1 (lossless only in V1)
- Eval harness *running* → V2 (V1 keeps schema + uses static seed scores)
- Filesystem watcher for Skill Creator → V1.1 (V1 uses Copy/Import only)
- Plugin SDK sample extensions → V1.1 (V1 internal only)
- `webhook-template` asset kind → V1.1

**Additions:**
- Install from URL/GitHub flow
- "Installed Where" matrix view
- Export/Backup as ZIP
- Per-IDE health badge on Catalog filter chips

**Foundations (cheap insurance):**
- `mcp_servers` table in V1 schema
- `IdeAdapter` MCP method stubs already added in Phase 5
- Exhaustive `HubError` enum with `#[non_exhaustive]` from day one

---

## 5. Spec Status

**Canonical spec:** `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md`
**Length:** ~1700 lines
**Frontmatter status:** "Draft — pending scope sign-off" (will flip to "Approved" upon final user OK)

### Git history (most recent first)

```
HEAD  (in-progress) docs: phase 6 cuts/additions/foundations + handoff log
b9206a6  docs: lift color/font lock-in; require light + dark mode
f1f4217  docs: append §21 V2+ Roadmap Detail to spec
34ed0f5  docs: revise spec to v1.1 after multi-evaluator triage
61d5311  docs: initial design spec for AI IDE Hub V1
```

Each commit message contains a substantive summary of what changed and why. Full rationale is in this HANDOFF.md.

---

## 6. Pending Work (in order)

These are **the next things to do** when the project resumes.

### Immediate (in current session, may not complete)

**Phase 6 spec edits — what's DONE:**
- §1 executive summary updated for all Phase 6 cuts/additions ✓
- §3.2 V1 in scope updated (added Install-from-URL, matrix view, ZIP export; removed structural optimizer, watcher, sample extensions, webhook-template; eval schema-only; SDK internal-first) ✓
- §3.3 V1.1 in scope updated (added the four V1.1-deferred features) ✓
- §3.4 out of scope cross-references updated to point at the right §21 anchors ✓
- §6.6 fully rewritten as MCP Configuration Management (V1) ✓
- §6.1 IdeAdapter trait extended with MCP method stubs (forward-compat) ✓
- §21.2 NEW — MCP Process Supervisor moved from old §6.6, full pre-build design preserved ✓
- §21.3-§21.13 renumbered (everything bumped +1 from old numbering) ✓
- §21.10 V1.1 Items expanded with new subsections .4 (structural optimizer), .5 (filesystem watcher), .6 (public SDK samples), .7 (webhook-template kind) ✓
- §17.3 Anti-Scope-Creep cross-references updated ✓

**Phase 6 spec edits — what's REMAINING (next session):**
1. §21.10 sub-subsection numbering — currently still labeled §21.9.X (nested inside the renumbered §21.10 parent). Cosmetic issue; rename §21.9.1 through §21.9.7 to §21.10.1 through §21.10.7. Also: my newly-added subsections (.4, .5, .6, .7) are correctly sequenced but use the old `### 21.9.X` heading prefix.
2. §13 Token Optimizer body — currently lists "lossless and structural" strategies; update to lossless-only V1 with structural cross-referenced to §21.10.4. Update strategies table and aggressiveness slider description.
3. §10 Eval Harnesses body — currently describes harness execution. Update to "schema-only V1; static seed-manifest scores power V1 catalog sort and optimizer impact display; harness execution deferred to V2 §21.5 auto-improvement loop."
4. §7.3 Skill Creator — currently describes the watch-and-sync filesystem watcher for V1. Replace with "Companion mode + Custom mode in Workbench V1; filesystem watcher V1.1 §21.10.5."
5. §11 MCP Event Logging — entire section is V2 (no MCP runtime in V1). Either move to §21.2 or note "schema declared in V1, populated in V2."
6. §16 Acceptance Criteria — refresh:
   - Remove ACs about MCP process supervision (#5, #6, #7 currently — they're V2 now per §21.2)
   - Remove AC #9 (Skill Creator watch-and-sync — that's V1.1 now)
   - Remove AC #17 (five WASM sample extensions — V1.1)
   - Update AC #18 to lossless-only optimizer
   - Add new ACs: Install-from-URL flow works end-to-end; Matrix view shows correct cross-IDE status; ZIP export produces valid archive; per-IDE Doctor badges surface on Catalog filter chips; `mcp_servers` table populated correctly on MCP-config writes; `HubError` exhaustive enum compiles with `#[non_exhaustive]`
7. §17.2 Risks — drop or downgrade "MCP runtime more complex than estimated" (now V2). Add: "V1.1 features creep back into V1" with mitigation.
8. §18 Phased Roadmap — V1 timeline likely drops from 12-16 weeks to 10-13 weeks given all the cuts. Update.
9. §19 Glossary — remove or move to V2: McpHost, mcp_events. Add: matrix view, ZIP export.
10. §4 — add new §4.4 "HubError Convention" subsection covering exhaustive variants + `#[non_exhaustive]` from day one.
11. §5.1 — add note that `webhook-template` is V1.1.
12. §5.3 — add `mcp_servers` table for V1 config tracking. Drop or note `mcp_events` as V2-only.
13. §6.8 — NEW subsection: Install from URL / GitHub flow.
14. §7.2 — strengthen Copy/Import workflow language to make clear it's the V1 round-trip mechanism (replacing the watcher).
15. §8.2 — Plugin SDK internal-first stronger; explicitly defer crates.io publish to V1.1.
16. §12.1 — add: Matrix view sub-screen description; per-IDE health badges on Catalog filter chips; Install-from-URL UI surface.
17. §14.5 — NEW subsection: Export/Backup as ZIP.

**These can be done as a single follow-up commit. None affect overall scope; they tighten consistency.**

After polish edits:
2. **Self-review final spec** — placeholder/contradiction/ambiguity/scope checks.
3. **Commit final spec.**
4. **User flips status to "Approved"** when satisfied.

### Next phase (next session if needed)
5. **Invoke `superpowers:writing-plans` skill** with the approved spec as input. Output: a phased build plan at `docs/superpowers/plans/2026-05-04-ai-ide-hub-v1-build.md` containing 2-5 minute tasks with exact file paths, verification steps, dependency ordering, and `// V2:` marker insertion instructions per §21.1.
6. **Invoke `ui-ux-pro-max` skill** with the spec's §12.1 (UX surfaces) + §12 acceptance criteria as input. Output: design system, component library, and screen-level mockups for Catalog / Workbench / Control Plane / Settings / Onboarding. Must produce both light and dark mode (AC #26).

### Building V1 (separate sessions)
7. Execute the build plan with subagent-driven-development. Each task should be a fresh context to prevent drift. Use `superpowers:executing-plans` to coordinate.

---

## 7. Open Questions Awaiting Input

None blocking right now. The spec's §17.1 has open questions for V2 design work; those are not V1 blockers.

---

## 8. Key Files Reference

| File | Why important |
|---|---|
| `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md` | The spec. Source of truth for V1 scope. |
| `HANDOFF.md` (this file) | Continuity log. Update on every session boundary. |
| `L:/Projects/Skills App/Docs/*.md` | Original reference docs. Don't modify; cite. |
| `C:/Users/tmsch/Downloads/Skills.Manager_2.0.2_x64_en-US.msi` | The closed-source app being replaced. Available for binary inspection if needed. |

---

## 9. Recurring Patterns / Conventions

- **Marker convention** (will land in V1 code): `// V2: <summary>` then `// See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.<n>`
- **Spec section numbering is stable** within v1.1; references like "§6.6" and "§21.2" are durable.
- **Educational mode:** explanatory output style is enabled in this session. AI agents working on this project should provide "★ Insight" callouts when making non-obvious technical choices.
- **Skill discipline:** brainstorming → writing-plans → implementation. Don't skip stages.
- **Personal-first OSS bias:** when in doubt, choose the option that works without a backend service / hosted infrastructure / billing.

---

## 10. How to Continue (verbatim instructions for the next session)

If you are starting a new session and need to pick up where this left off, follow these steps **in order**:

1. **Read this entire HANDOFF.md** (you should be doing that now).
2. **Read `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md`** in full. It's the spec. Do not skim.
3. **Check `git log --oneline`** in `L:/Projects/Skills App/ai-ide-hub/` to see what's been committed.
4. **Check Section 6 of this file (Pending Work)** for the next action.
5. **If the user is asking for changes:** make the edits, update HANDOFF.md's commit log, commit.
6. **If the user is approving:** flip the spec frontmatter from "Draft — pending scope sign-off" to "Approved (V1 scope locked)", commit, then invoke the `superpowers:writing-plans` skill with the spec as input.
7. **Always update HANDOFF.md** at the end of any session that produced commits. Append the new commit to the git history table in §5; update §6 to reflect what's now done.

---

## 11. Useful Commands

```bash
# Working directory
cd "L:/Projects/Skills App/ai-ide-hub"

# Check status
git status
git log --oneline

# View the spec
cat docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md | less

# Word count of the spec
wc -l docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md

# View spec section headers
grep -n '^##' docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md
```

---

## 12. Author Notes / Style Preferences (observed)

- User responds well to structured options (A/B/C choices with trade-offs).
- User pushes back on scope creep when alerted (good engineering judgment).
- User uses external AI evaluators (Gemini 3.1, Perplexity) to validate decisions — incorporate their feedback respectfully.
- User prefers educational explanations of *why*, not just *what*.
- User is **not** a designer (doesn't know what fonts vs. colors are) — explain visual concepts in plain language.
- User is OK with Rust learning curve.

---

## End of HANDOFF.md
