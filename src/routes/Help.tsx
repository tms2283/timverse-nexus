import { useState } from "react";
import { HelpCircle, BookOpen, LayoutGrid, ShoppingBag, FolderGit2, ArrowRight, Download, RefreshCw, CheckCircle, AlertCircle, Clock, Ban, ExternalLink, ChevronDown, ChevronRight } from "lucide-react";

// ─── Collapsible FAQ item ────────────────────────────────────────────────────
function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border-subtle dark:border-border-subtle-dark last:border-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 py-3 text-left cursor-pointer text-text-body dark:text-text-body-dark hover:text-text-strong dark:hover:text-text-strong-dark transition-colors"
      >
        {open ? <ChevronDown size={14} className="flex-shrink-0 text-accent" /> : <ChevronRight size={14} className="flex-shrink-0 text-text-faint dark:text-text-faint-dark" />}
        <span className="text-body font-medium">{q}</span>
      </button>
      {open && (
        <div className="pb-4 pl-6 text-small text-text-muted dark:text-text-muted-dark leading-relaxed">
          {children}
        </div>
      )}
    </div>
  );
}

// ─── Section wrapper ─────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h2 className="text-h2 text-text-strong dark:text-text-strong-dark mb-4">{title}</h2>
      {children}
    </div>
  );
}

// ─── Flow step ───────────────────────────────────────────────────────────────
function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <div className="flex gap-3">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-accent text-white flex items-center justify-center text-small font-semibold">
        {n}
      </div>
      <div className="pt-0.5">
        <p className="text-body font-medium text-text-strong dark:text-text-strong-dark">{title}</p>
        <p className="text-small text-text-muted dark:text-text-muted-dark mt-0.5">{desc}</p>
      </div>
    </div>
  );
}

// ─── Concept card ────────────────────────────────────────────────────────────
function ConceptCard({ icon: Icon, title, desc, accent }: {
  icon: typeof BookOpen; title: string; desc: string; accent: string;
}) {
  return (
    <div className="p-4 rounded-lg border border-border-subtle dark:border-border-subtle-dark bg-surface dark:bg-surface-dark">
      <div className={`inline-flex items-center justify-center w-8 h-8 rounded-md mb-3 ${accent}`}>
        <Icon size={16} />
      </div>
      <p className="text-body font-semibold text-text-strong dark:text-text-strong-dark mb-1">{title}</p>
      <p className="text-small text-text-muted dark:text-text-muted-dark leading-relaxed">{desc}</p>
    </div>
  );
}

export default function Help() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <HelpCircle size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h1 className="text-h2 text-text-strong dark:text-text-strong-dark">Help &amp; How It Works</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 max-w-3xl">

        {/* ── The mental model ── */}
        <Section title="The mental model">
          <p className="text-body text-text-muted dark:text-text-muted-dark mb-4 leading-relaxed">
            AI IDE Hub has two separate concerns that work together. Understanding this distinction
            explains everything else in the app.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <ConceptCard
              icon={BookOpen}
              title="Library = your collection"
              accent="bg-blue-50 dark:bg-blue-900/30 text-accent"
              desc="Your personal library of SKILL.md files. Think of it as a master folder on your machine — the source of truth for skills you own or have collected."
            />
            <ConceptCard
              icon={LayoutGrid}
              title="Matrix = deployment status"
              accent="bg-green-50 dark:bg-green-900/20 text-status-ok"
              desc="Shows which library skills have been copied (installed) to each of your IDEs. A skill in the library is NOT automatically in your IDE — you have to sync it."
            />
          </div>

          {/* Flow diagram */}
          <div className="p-4 rounded-lg bg-surface-2 dark:bg-surface-2-dark border border-border-subtle dark:border-border-subtle-dark">
            <p className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider mb-3">The typical flow</p>
            <div className="flex items-center gap-2 flex-wrap text-small">
              <span className="px-2 py-1 rounded bg-blue-50 dark:bg-blue-900/30 text-accent font-medium">Marketplace / URL</span>
              <ArrowRight size={14} className="text-text-faint dark:text-text-faint-dark" />
              <span className="px-2 py-1 rounded bg-blue-50 dark:bg-blue-900/30 text-accent font-medium">Library</span>
              <ArrowRight size={14} className="text-text-faint dark:text-text-faint-dark" />
              <span className="px-2 py-1 rounded bg-green-50 dark:bg-green-900/20 text-status-ok font-medium">Sync to IDEs</span>
              <ArrowRight size={14} className="text-text-faint dark:text-text-faint-dark" />
              <span className="px-2 py-1 rounded bg-green-50 dark:bg-green-900/20 text-status-ok font-medium">Claude / Cursor / Codex…</span>
            </div>
            <p className="text-tiny text-text-muted dark:text-text-muted-dark mt-3">
              The reverse also works: if you already have skills installed in an IDE, use <strong>Import from IDE</strong> in the Matrix screen to pull them into your library first.
            </p>
          </div>
        </Section>

        {/* ── Why skills show Missing ── */}
        <Section title="Why do my skills show as Missing in the Matrix?">
          <p className="text-body text-text-muted dark:text-text-muted-dark mb-4 leading-relaxed">
            There are two common reasons:
          </p>
          <div className="space-y-3 mb-4">
            <div className="p-3 rounded-lg border border-status-warn/30 bg-amber-50 dark:bg-amber-900/10">
              <p className="text-body font-medium text-text-strong dark:text-text-strong-dark mb-1">
                1. You migrated from Skills-Manager but haven't synced yet
              </p>
              <p className="text-small text-text-muted dark:text-text-muted-dark">
                The Skills-Manager import copied skills <em>into your Library</em> — it did not push them to your IDEs.
                You still need to sync. Go to the <strong>Matrix</strong> screen and click <strong>Sync All</strong>.
              </p>
            </div>
            <div className="p-3 rounded-lg border border-border-subtle dark:border-border-subtle-dark bg-surface dark:bg-surface-dark">
              <p className="text-body font-medium text-text-strong dark:text-text-strong-dark mb-1">
                2. You have skills in your IDE that aren't in your Library
              </p>
              <p className="text-small text-text-muted dark:text-text-muted-dark">
                Skills you installed directly to Claude Code, Codex CLI, etc. (outside of this app) aren't in your Library yet.
                The Matrix can only track skills it knows about. Fix: use <strong>Import from IDE</strong> in the Matrix screen
                to pull those existing skills into your Library.
              </p>
            </div>
          </div>
        </Section>

        {/* ── Getting started guide ── */}
        <Section title="Getting started step-by-step">
          <div className="space-y-4">
            <Step n={1} title="Check your Library"
              desc="Open the Library screen. You should see your skills listed as cards. If it's empty, add skills from the Marketplace or paste a GitHub URL in the search bar." />
            <Step n={2} title="Import skills you already have installed"
              desc="Open the Matrix screen. Click the ⬇ icon on any IDE column header to import skills already on disk in that IDE's folder into your Library." />
            <Step n={3} title="Sync your Library to your IDEs"
              desc="In the Matrix screen, click Sync All. The app copies each Library skill to every detected IDE. You can also click individual cells to install one skill to one IDE." />
            <Step n={4} title="Browse the Marketplace for new skills"
              desc="Open the Marketplace screen. SkillsMP has 1.2M+ skills via API. SkillMarket.live, ClaudeMarketplaces.com, and Skillgate open in your browser — copy a GitHub URL and paste it in the Library search bar to install." />
            <Step n={5} title="Keep in sync"
              desc="When you edit a skill in the Library, the Matrix will show ⚠ Outdated for that skill in each IDE. Click Sync All to push the updated version." />
          </div>
        </Section>

        {/* ── Matrix status icons ── */}
        <Section title="What the Matrix status icons mean">
          <div className="space-y-2">
            {[
              { icon: <CheckCircle size={14} />, cls: "text-status-ok", label: "Current", desc: "The skill is installed in this IDE and matches your Library version." },
              { icon: <Clock size={14} />, cls: "text-status-warn", label: "Outdated", desc: "The skill is installed, but your Library copy is newer. Click the cell or Sync All to update." },
              { icon: <Ban size={14} />, cls: "text-status-disabled", label: "Disabled", desc: "The skill is installed but disabled (soft-toggled off). Right-click the cell to re-enable." },
              { icon: <AlertCircle size={14} />, cls: "text-status-error", label: "Missing", desc: "The skill exists in your Library but hasn't been installed to this IDE yet. Click the cell or Sync All." },
            ].map(({ icon, cls, label, desc }) => (
              <div key={label} className="flex items-start gap-3 p-3 rounded-lg border border-border-subtle dark:border-border-subtle-dark">
                <span className={`flex-shrink-0 mt-0.5 ${cls}`}>{icon}</span>
                <div>
                  <span className="text-body font-medium text-text-strong dark:text-text-strong-dark">{label} — </span>
                  <span className="text-small text-text-muted dark:text-text-muted-dark">{desc}</span>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* ── Keyboard shortcuts ── */}
        <Section title="Keyboard shortcuts">
          <div className="grid grid-cols-2 gap-x-8 gap-y-1.5">
            {[
              ["⌘1 / Ctrl+1", "Library"],
              ["⌘2 / Ctrl+2", "Matrix"],
              ["⌘3 / Ctrl+3", "Marketplace"],
              ["⌘4 / Ctrl+4", "Projects"],
              ["⌘, / Ctrl+,", "Settings"],
              ["/", "Focus search bar"],
              ["Esc", "Close modal / go back"],
            ].map(([key, action]) => (
              <div key={key} className="flex items-center gap-3">
                <kbd className="px-2 py-0.5 rounded border border-border-default dark:border-border-default-dark bg-surface-2 dark:bg-surface-2-dark text-tiny font-mono text-text-body dark:text-text-body-dark whitespace-nowrap">
                  {key}
                </kbd>
                <span className="text-small text-text-muted dark:text-text-muted-dark">{action}</span>
              </div>
            ))}
          </div>
        </Section>

        {/* ── FAQ ── */}
        <Section title="Frequently asked questions">
          <div className="rounded-lg border border-border-subtle dark:border-border-subtle-dark px-4">
            <Faq q="I have skills installed in Claude Code but they don't show up in the Matrix.">
              The Matrix only tracks skills that are in your <strong>Library</strong>. Skills installed outside this app
              (via Skills-Manager, the CLI, or manually) won't appear until you import them.
              In the Matrix screen, click the <strong>⬇ Import</strong> icon on the Claude Code column header —
              the app will scan your <code>~/.claude/skills/</code> folder and offer to pull any skills it finds
              into your Library. After that, they'll appear in the Matrix as Current.
            </Faq>
            <Faq q="My skills are Valid in the Library but Missing in every IDE — why?">
              The Skills-Manager migration (or any other way you added skills to the Library) only
              copies files <em>into the Library folder</em>. It doesn't push them to your IDEs.
              Open the <strong>Matrix</strong> screen and click <strong>Sync All</strong> to copy every Library skill
              to every detected IDE in one step.
            </Faq>
            <Faq q="How do I add skills to specific IDEs only?">
              In the Matrix, click an individual cell to install that skill to that IDE only.
              Right-click a green (Current) cell to Disable or uninstall it for a specific IDE.
              You can also use Scenarios to control which skills get synced — only skills in the
              active Scenario are included in Sync All.
            </Faq>
            <Faq q="What is a Scenario?">
              A Scenario is a named saved set of enabled skills. For example, you might have a
              "Work" scenario with 15 skills and a "Focus" scenario with 3. Switch scenarios from
              the dropdown at the top of the sidebar. Sync All will only install skills in the
              active scenario.
            </Faq>
            <Faq q="Where is my Library stored?">
              By default at <code>~/ai-skills/</code> on your machine. You can change this in
              <strong> Settings → Library Path</strong>. All skills are plain folders with SKILL.md files —
              fully portable and version-control friendly.
            </Faq>
            <Faq q="How does URL import work?">
              In the Library search bar, paste any GitHub URL (e.g.{" "}
              <code>https://github.com/obra/superpowers</code>). The app shallow-clones the repo,
              finds the SKILL.md, copies the skill folder into your Library, and navigates to it.
              You can then use the Matrix to sync it to your IDEs.
            </Faq>
            <Faq q="What IDE paths does the app check?">
              <div className="space-y-1 mt-1">
                {[
                  ["Antigravity", "~/.gemini/antigravity/skills/"],
                  ["Gemini CLI", "~/.gemini/skills/"],
                  ["Claude Code", "~/.claude/skills/"],
                  ["Claude Desktop", "~/.config/Claude/skills/ (or AppData on Windows)"],
                  ["Cursor", "~/.cursor/rules/"],
                  ["Codex CLI", "~/.codex/"],
                  ["Windsurf", "~/.windsurf/rules/"],
                  ["VS Code + Copilot", "~/.vscode/"],
                  ["Cline", "AppData/.../saoudrizwan.claude-dev/"],
                  ["RooCode", "~/.roo/"],
                ].map(([ide, path]) => (
                  <div key={ide} className="flex gap-2">
                    <span className="w-36 flex-shrink-0 font-medium text-text-body dark:text-text-body-dark">{ide}</span>
                    <code className="text-tiny text-text-muted dark:text-text-muted-dark">{path}</code>
                  </div>
                ))}
              </div>
              <p className="mt-2">You can override any path or add custom IDEs in <strong>Settings</strong>.</p>
            </Faq>
          </div>
        </Section>

      </div>
    </div>
  );
}
