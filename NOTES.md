---
time-spent:
---

# Notes

## Project Setup (Initial Commit Setup - 90mins)

Added `CLAUDE.md` to document the codebase for AI-assisted development. This file includes commands, architecture overview, and database schema reference.

**Note on AI tooling:** The "Working Mode" and "Available Tools" sections in `CLAUDE.md` would typically reside in a hidden configuration file (e.g., `.claude/config.md`) to keep project documentation clean. I've included them in the visible `CLAUDE.md` for transparency and to demonstrate my workflow with AI-assisted development.

Also created `IMPLEMENTATION_PLAN.md` outlining the phased approach for:

1. Fixing the two defects (admin visibility, disabled tools)
2. Implementing grade level support
3. Adding Row-Level Security policies

## Implementation Plan Decisions

Key decisions made while building the plan with AI assistance:

### Grade Level Updates - Diff Approach (Phase 4a/4b)

Initially considered "delete all + insert" for updating grade level assignments. Changed to a **diff approach** that only touches changed rows:

- Preserves `created_at` timestamps on unchanged rows
- More efficient and easier to debug
- Trade-off: Not fully atomic (acceptable for small grade sets)

Also documented the **ideal approach** (DB function with `ON CONFLICT DO NOTHING`) for future reference if atomicity becomes critical.

### Exclusive vs Inclusive Grade Model (Phase 3/5)

Chose **exclusive (restrictive)** model where grade levels act as access control:

- Requirement language says "assign" which implies restriction
- Real-world school context: teachers should only see grade-appropriate tools
- Fallback: unassigned tools/teachers see everything (prevents empty states)

### Phase 4c - Teacher Editing (Stretch Goal)

Added as formal phase because:

- Low effort - reuses server action pattern from Phase 4a/4b
- RLS policy already covers UPDATE permission
- Demonstrates full CRUD capability
- Came from Software Engineer requirement in TASKS.md

### Teacher `active` Field Behavior

Discovered that `active = false` only shows a warning banner - doesn't actually restrict access. Documented as "Additional Thoughts" in Phase 4c with options for stricter enforcement if needed.

### Phase 6 - Row-Level Security

**Important:** RLS policies came from Supabase Studio GUI security warnings. The SQL code in Phase 6 is **not vetted** and may not be reached during implementation. Each other phase (1-5) was reviewed for correctness.

### Error Page (`/error`)

The current error page is a dead end:

- Says "refresh the page" but refreshing won't help (static page, no retry logic)
- Says "return to login screen" but provides no actual link
- No context about what went wrong

Used by 6 different error redirects (tools fetch, admin fetch, auth failures). Will likely update this for better UX - see "Future Improvements" in IMPLEMENTATION_PLAN.md.
