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

### Grade Level Schema Review (Phase 3)

Second review on the schema found some observations.

**1. Missing `updated_at` (Inconsistency)**
All existing tables have both `created_at` AND `updated_at`. The original plan only had `created_at` on junction tables. Added `updated_at` for consistency.

**2. Redundant Indexes**
The `UNIQUE(tool_id, grade_level)` constraint automatically creates an index on `(tool_id, grade_level)`. PostgreSQL can use this for queries on just `tool_id` (leftmost column principle). Removed redundant `idx_tool_grade_levels_tool_id` and `idx_teacher_grade_levels_teacher_id`.

**3. Missing Index**
Added `idx_teacher_grade_levels_grade` - the plan had grade index for tools but not teachers.

**ENUM vs Reference Table Decision:**
Considered a `grade_levels` reference table for flexibility (add grades without migrations, store display names). Chose ENUM because:

- Grade levels are exceptionally stable (Pre-K through 12 unchanged for decades)
- ENUM provides type safety at database level
- Simpler queries (no joins needed)
- If flexibility is ever needed, can migrate to reference table later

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

### Phase 4a - Tool Grade Level Assignment UI

**JS Diff vs DB Function:** Chose JS diff approach (3 round trips) over DB function (1 round trip) for simplicity. The plan documents the DB function as "ideal" but it adds a migration file. For small grade sets (max 14 items), the trade-off is acceptable.

**Tools are Global:** The `tools` table has no `organization_id` - tools are shared across all organizations. Grade assignments are also global. This is intentional for a shared tool catalog.

**UI Pattern:** Inline toggle-style pills (visually hidden checkboxes with styled labels). Immediate save on change using `useTransition` for optimistic UI. No explicit "Save" button needed.

**Page Structure:** Chose vertical sections (Tools above Teachers) over tabs. Simpler implementation, can add tabs later if needed.

**Why Two Separate ToolList Components?** Considered sharing code between `/tools/ToolList.tsx` (teacher view) and `/admin/ToolList.tsx` (admin view). Decided against it:

- **Different concerns:** Teacher view is read-only with search. Admin view has interactive grade toggles.
- **Different data shapes:** Teacher query returns `Tables<"tools">`, admin query includes `tool_grade_levels` relation.
- **Minimal overlap:** Only ~5 lines shared (Card + Title + Subtitle). Abstraction cost exceeds duplication cost.
- **Likely to diverge:** Teacher view may add grade badges for display, admin may add more management features.

Small, focused components are easier to understand than one component with many conditionals.

### TypeScript Types for Supabase Queries with Relations (Phase 5)

**Problem:** When using `.select()` with relations, the returned shape doesn't match `Tables<"tablename">`:

```typescript
// Tables<"tools"> gives you the raw row:
{ id, name, description, created_at, updated_at }

// But our query returns a projection with relations:
.select('id, name, description, tool_grade_levels(grade_level)')
// Returns: { id, name, description, tool_grade_levels: [{grade_level}][] }
```

The original code selected unused columns (`created_at`, `updated_at`) just to satisfy the type - backwards.

**Options considered:**

1. **Query inference** (`QueryData<typeof query>`) - always in sync but hard to share across files
2. **Shared types file** (`src/types/queries.ts`) - explicit but manual maintenance
3. **Data access layer** (`src/data/tools.ts`) - query + type co-located, backend dictates

**Decision:** Created `src/types/queries.ts` with shared types that build on the generated types:

```typescript
// src/types/queries.ts
import type { Tables } from './supabase'
import type { GradeLevel } from '@/constants/grades'

export type ToolWithGrades = Pick<Tables<'tools'>, 'id' | 'name' | 'description'> & {
  tool_grade_levels: Array<{ grade_level: GradeLevel }> | null
}

export type TeacherWithGrades = Pick<Tables<'teachers'>, 'id' | 'name' | 'email' | 'active'> & {
  teacher_grade_levels: Array<{ grade_level: GradeLevel }>
}
```

This gives us:
- Single source of truth for query shapes
- Builds on generated types (uses `Pick<Tables<...>>`)
- Clear documentation of which relations are included

For larger apps, Option 3 (data access layer with co-located query functions + types) would be better.

**Key insight:** The query should dictate the type, not the other way around. Don't select unused columns just to match a generated type.

### Phase 6 - Row-Level Security

**Important:** RLS policies came from Supabase Studio GUI security warnings. The SQL code in Phase 6 is **not vetted** and may not be reached during implementation. Each other phase (1-5) was reviewed for correctness.

### Server Components & Defense-in-Depth (Phase 2)

The disabled tools filtering in `tools/page.tsx` runs server-side (Next.js Server Component), so data is filtered before reaching the client. This alone is secure.

We added RLS policies anyway for defense-in-depth:

- Protects against future code paths that might forget to filter
- Protects direct database access (Supabase Studio, scripts)
- Industry best practice: security at multiple layers

Both layers do the same filtering - if either fails, the other still protects users.

### Admin Check on Tools Page (Phase 1)

The tools page now queries admin status in addition to teacher status. This ensures consistent navigation - if a user is both an admin and a teacher, they'll see the Admin link on both `/admin` and `/tools` pages.

Without this check, the AppHeader would "lose" the Admin link when an admin visits `/tools`, creating a confusing UX where navigation changes based on which page you're viewing.

### Error Page (`/error`)

The current error page is a dead end:

- Says "refresh the page" but refreshing won't help (static page, no retry logic)
- Says "return to login screen" but provides no actual link
- No context about what went wrong

Used by 6 different error redirects (tools fetch, admin fetch, auth failures). Will likely update this for better UX - see "Future Improvements" in IMPLEMENTATION_PLAN.md.

## Bug Fixes

### Missing Email Column (Pre-Phase 1)

**Bug:** Code referenced `email` field on `admins` and `teachers` tables, but email only exists in `auth.users` (Supabase's built-in auth table). This caused:

- Type errors on `pnpm build` (dev mode was lenient)
- `TeacherList.tsx` importing non-existent `Teacher` type

**Root cause:** The schema was designed with `user_id` FK to `auth.users`, but the code assumed email was denormalized to the public tables.

**Solution:** Added `email` column to both tables following [Supabase's recommended pattern](https://supabase.com/docs/guides/auth/managing-user-data) for user data access. The `auth.users` table is intentionally not exposed via the API for security - you're meant to sync needed fields to public tables.

**Why migration + seeds (not backfill):** `pnpm db:reset` runs migrations THEN seeds. A backfill migration won't work because `auth.users` is empty when migrations run. Instead, the migration adds the column structure and seeds populate the data.

**Production consideration:** For a real app, add a database trigger to auto-sync email on user signup. For this dev environment, the seed scripts handle it.

### Tool Access Management (New Feature)

**Not in original TASKS.md** - discovered gap while testing Phase 5.

The `teacher_tools.disabled` column existed in seed data for testing Defect B (filtering disabled tools), but there was no admin UI to manage it. Behavior Tracker was hidden for teacher4 (Fatima) due to seed data, with no way to change it.

**Implemented:** Per-teacher tool access toggles in the admin Teacher Management section. Admins can enable/disable specific tools for specific teachers.

**Design decisions:**

- **Delete row when enabled (sparse table):** Rather than setting `disabled=false`, we delete the row entirely. Only disabled entries exist in `teacher_tools`. This keeps the table sparse and makes the default (enabled) require no row.
- **Red/green toggle pills:** Consistent with active/inactive pattern elsewhere in the UI.
- **Placed below grade toggles:** Each teacher card shows their grade assignments, then tool access - giving a complete view of one teacher's permissions.
- **Upsert pattern:** `updateTeacherToolAccess` uses upsert when disabling (handles both insert and update) and delete when enabling.

**Files modified:**
- `actions.ts` - added `updateTeacherToolAccess` server action
- `admin/page.tsx` - fetch `teacher_tools` relation, pass `allTools` to TeacherList
- `TeacherList.tsx` - added Tool Access section to TeacherCard
- `types/queries.ts` - updated `TeacherWithGrades` type, added `SimpleTool` type
