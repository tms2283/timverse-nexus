// KeyboardHandler — global keyboard shortcuts. Mount once in App.tsx.
//
// Active shortcuts (see docs/design-system.md §6.2):
//   ⌘1 / Ctrl+1   → Library
//   ⌘2 / Ctrl+2   → Matrix
//   ⌘3 / Ctrl+3   → Marketplace
//   ⌘4 / Ctrl+4   → Projects
//   ⌘, / Ctrl+,   → Settings
//   /             → Focus search input on current page (if present)
//   Esc           → Bubbles naturally to modal handlers
//
// Conventions:
//   - Shortcuts are SUPPRESSED while typing in inputs/textareas/contenteditable
//     (except Esc and ⌘/Ctrl combos, which always fire).

import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const ROUTES: Record<string, string> = {
  "1": "/library",
  "2": "/matrix",
  "3": "/marketplace",
  "4": "/projects",
};

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return false;
}

export function KeyboardHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const typing = isTypingTarget(e.target);

      // ⌘/Ctrl + N → route navigation (always fires, including when typing)
      if (mod && ROUTES[e.key]) {
        e.preventDefault();
        navigate(ROUTES[e.key]);
        return;
      }

      // ⌘/Ctrl + , → Settings
      if (mod && e.key === ",") {
        e.preventDefault();
        navigate("/settings");
        return;
      }

      // / → focus the page's main search input (suppressed while typing)
      if (e.key === "/" && !typing) {
        const search = document.querySelector<HTMLInputElement>(
          'input[data-search-input="true"]'
        );
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate]);

  return null;
}
