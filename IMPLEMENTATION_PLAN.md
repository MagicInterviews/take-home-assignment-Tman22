# MagicDash Implementation Plan

**Target Level**: Senior+ Software Engineer (with Software Engineer stretch goal)
**Scope**: Fix 2 defects + Grade Level support + Teacher Editing + Row-Level Security

---

## Project Context

- **Stack**: Next.js 15 (App Router), React 19, Supabase, TypeScript, Tailwind CSS
- **Monorepo**: `apps/magic-dash/` (app), `packages/ui/` (shared components)
- **Database**: Supabase (PostgreSQL) with local Docker setup

---

## Task Requirements Mapping

This plan implements the **Senior+ Software Engineer** requirements from TASKS.md:

| Task              | Requirement                                                 | Phase(s)                         |
| ----------------- | ----------------------------------------------------------- | -------------------------------- |
| **Defect A**      | Hide admin page from teachers, redirect `/admin` → `/tools` | Phase 1                          |
| **Defect B**      | Filter out tools with `disabled = true` in `teacher_tools`  | Phase 2                          |
| **Grade Level 1** | Admins can assign Grade Level to tools                      | Phase 3 (schema) + Phase 4a (UI) |
| **Grade Level 2** | Teachers can filter tools by Grade Level                    | Phase 5                          |
| **Grade Level 3** | Admins can assign Grade Levels to teachers                  | Phase 3 (schema) + Phase 4b (UI) |
| **Teacher Edit**  | Admins can edit teacher name/active status (SE requirement) | Phase 4c                         |
| **Tool Access**   | Admins can enable/disable tools per teacher (new feature)   | Phase 4d                         |
| **Bonus**         | Row-Level Security for defense-in-depth                     | Phase 6                          |

### Why This Order?

1. **Defects first** (Phase 1-2): Fix existing bugs before adding features
2. **Schema before UI** (Phase 3 → 4): Database tables must exist before UI can use them
3. **Admin UI before Teacher UI** (Phase 4 → 5): Admins assign data, teachers consume it
4. **Security last** (Phase 6): RLS is defense-in-depth, app works without it

---

## Phase 1: Fix Defect A - Admin Page Visibility for Teachers ✅ COMPLETE

**Problem**: Teachers can see and click the Admin link in navigation, and accessing `/admin` shows a message instead of redirecting.

**Expected Behavior**:

- Hide "Admin" link in nav for teachers
- Redirect teachers from `/admin` to `/tools`

### Files Modified

| File                               | Change                                                    |
| ---------------------------------- | --------------------------------------------------------- |
| `src/app/admin/page.tsx`           | Redirect non-admins to `/tools`, pass `isAdmin` to header |
| `src/app/components/AppHeader.tsx` | Accept `isAdmin` prop, conditionally render Admin link    |
| `src/app/tools/page.tsx`           | Query admin status, pass correct `isAdmin` to header      |

### What We Implemented

1. **`admin/page.tsx`**: Changed from showing "Admin access required" message to `redirect('/tools')`
2. **`AppHeader.tsx`**: Added `isAdmin` prop, conditionally renders Admin link, logo links to appropriate home
3. **`tools/page.tsx`**: Added admin check query so users who are both admin AND teacher see consistent navigation

**Additional Change (not in original plan):** We query admin status on the tools page to ensure the Admin link appears consistently for users who are both admin and teacher. See NOTES.md "Admin Check on Tools Page" for rationale.

### Pre-requisite Bug Fix

Before Phase 1 could be completed, we fixed a pre-existing bug: the `email` column was missing from `admins` and `teachers` tables. See NOTES.md "Missing Email Column" for details.

### Commits

1. `Fix: add missing email column to admins and teachers tables`
2. `Fix: hide admin navigation and redirect teachers from /admin`

### Verification

- [x] Login as teacher → No "Admin" link in header
- [x] Navigate to `/admin` directly as teacher → Redirects to `/tools`
- [x] Login as admin → "Admin" link visible
- [x] `pnpm build` passes

---

## Phase 2: Fix Defect B - Disabled Tools Still Showing ✅ COMPLETE

**Problem**: Teachers see ALL tools including ones explicitly disabled for them.

**Expected Behavior**: Show all tools UNLESS teacher has a row in `teacher_tools` with `disabled = true`.

### Files to Modify

| File                                            | Change                                    |
| ----------------------------------------------- | ----------------------------------------- |
| `src/app/tools/page.tsx`                        | Add frontend filtering (Option A)         |
| `supabase/migrations/[timestamp]_tools_rls.sql` | Add RLS policy for tools table (Option D) |

### Implementation Options

#### Why Database > Frontend for Filtering?

| Factor          | Frontend (JS)                       | Backend (DB)             |
| --------------- | ----------------------------------- | ------------------------ |
| **Performance** | Fetches ALL rows, filters in memory | Only fetches needed rows |
| **Security**    | Data leaves DB before filtering     | Filtered at source       |
| **Scalability** | Degrades with data size             | Handles large datasets   |
| **Bandwidth**   | Transfers unnecessary data          | Minimal payload          |

**For this codebase**: Either works fine (~50 tools). But learning the database approach prepares you for scale.

---

#### Option A: Frontend Filtering (Simplest)

**When to use**: Prototyping, small datasets, need to ship fast

**`tools/page.tsx`**:

```typescript
// Define type for the joined query result
type ToolWithTeacherTools = Tables<'tools'> & {
  teacher_tools: Pick<Tables<'teacher_tools'>, 'teacher_id' | 'disabled'>[] | null
}

// Fetch all tools with their teacher_tools entries
const { data: tools, error } = await client
  .from('tools')
  .select('id, name, description, created_at, updated_at, teacher_tools ( disabled, teacher_id )')

if (error) {
  redirect('/error')
}

// Filter out tools disabled for this specific teacher
const visibleTools =
  (tools as ToolWithTeacherTools[] | null)?.filter((tool) => {
    const entry = tool.teacher_tools?.find((tt) => tt.teacher_id === teacher.id)
    return !entry || !entry.disabled
  }) ?? []
```

**Pros**: No schema changes, easy to understand, type-safe
**Cons**: Fetches unnecessary data, requires manual type definition for joined queries

**Why the manual type?** Supabase's generated types don't automatically infer joined query shapes. Defining `ToolWithTeacherTools` explicitly tells TypeScript what the `.select()` with relations returns.

---

#### Option B: RPC Function (Recommended for testing)

**When to use**: Production apps, reusable logic, testable in SQL

**Migration** (`supabase/migrations/[timestamp]_get_visible_tools.sql`):

```sql
CREATE OR REPLACE FUNCTION get_visible_tools_for_teacher(p_teacher_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  description text,
  created_at timestamptz,
  updated_at timestamptz
) AS $$
  SELECT t.id, t.name, t.description, t.created_at, t.updated_at
  FROM tools t
  WHERE NOT EXISTS (
    SELECT 1 FROM teacher_tools tt
    WHERE tt.tool_id = t.id
      AND tt.teacher_id = p_teacher_id
      AND tt.disabled = true
  );
$$ LANGUAGE sql STABLE;
```

**Usage in `tools/page.tsx`**:

```typescript
const { data: tools, error } = await client.rpc('get_visible_tools_for_teacher', {
  p_teacher_id: teacher.id,
})
```

**Pros**: Explicit, testable in SQL, reusable, type-safe return
**Cons**: Extra migration file, function to maintain

---

#### Option C: Database View (Not Recommended Here)

**When to use**: Reporting, simple read-only access patterns with static filters

```sql
CREATE VIEW tools_with_visibility AS
SELECT t.*, tt.teacher_id as disabled_for_teacher_id
FROM tools t
LEFT JOIN teacher_tools tt ON tt.tool_id = t.id AND tt.disabled = true;
```

**Pros**: Simple queries against the view
**Cons**: Less flexible for dynamic filtering, view maintenance

**Why it doesn't fit this use case**: Views can't take parameters. We need to filter by a dynamic `teacher_id` that changes per request. You'd still need to filter the view results in JavaScript, defeating the purpose.

---

#### Option D: RLS Policy (Recommended - Automatic Security)

**When to use**: When you want automatic, context-aware filtering

**Migration** (`supabase/migrations/[timestamp]_tools_rls_filtering.sql`):

```sql
-- Enable RLS on tools table
ALTER TABLE tools ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to see tools not disabled for them
CREATE POLICY "teachers_see_enabled_tools" ON tools
  FOR SELECT USING (
    auth.uid() IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM teacher_tools tt
      WHERE tt.tool_id = tools.id
        AND tt.teacher_id = (SELECT id FROM teachers WHERE user_id = auth.uid())
        AND tt.disabled = true
    )
  );

-- Admins can see all tools (they don't have teacher records)
CREATE POLICY "admins_see_all_tools" ON tools
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid())
  );
```

**Usage** (no code change needed!):

```typescript
const { data: tools } = await client.from('tools').select('*')
// RLS automatically filters disabled tools based on auth.uid()!
```

**Pros**: Zero application code changes, automatic security, context-aware via `auth.uid()`
**Cons**: "Magic" behavior harder to debug, policy logic hidden from app

**Why it works here**: Unlike views, RLS policies have access to `auth.uid()` - the current user's ID. No parameter passing needed.

---

### Recommendation for This Project

Implement **both Option A and Option D** together in Phase 2:

| Layer               | Purpose        | Handles                                         |
| ------------------- | -------------- | ----------------------------------------------- |
| Option A (Frontend) | UX & debugging | Shows filtering logic explicitly, easy to trace |
| Option D (RLS)      | Security       | Guarantees filtering even if app code fails     |

**Why not the others?**

- **Option B (RPC)**: Good, but adds a function to maintain. Use when you need the logic in multiple places or want to test SQL directly.
- **Option C (View)**: Doesn't work here - views can't take parameters. We need dynamic `teacher_id` filtering.

**Why both A + D?**

1. If RLS policy has a bug → App filtering still works
2. If app code has a bug → RLS still protects data
3. Defense-in-depth is a security best practice

**Learning Note**: This "belt and suspenders" approach is common in production systems handling sensitive data. In interviews, mentioning both layers shows architectural maturity.

### Commit

```
fix: filter out disabled tools for teachers

- Add frontend filtering for immediate UX feedback
- Add RLS policy for database-level security
- Defense-in-depth: both layers protect users
```

### What We Implemented

1. **Frontend filtering** in `tools/page.tsx` - Filter out tools where `teacher_tools` has `disabled = true` for current teacher
2. **RLS policy** on `tools` table - Database-level security ensures teachers can't see disabled tools even if app code fails

**Files:**

- `supabase/migrations/20251219173851_tools_rls.sql` - RLS policies for tools table
- `apps/magic-dash/src/app/tools/page.tsx` - Frontend filtering logic

### Commit

```
Fix: filter out disabled tools for teachers
```

### Verification

- [x] Login as `teacher3@north-ridge.edu` → Should NOT see "Lesson Planner" or "Reading Coach"
- [x] Login as `teacher1@north-ridge.edu` → Should see all 4 tools
- [x] `pnpm build` passes

**Seed data reference** (`supabase/seeds/03_tools.sql`):

- `teacher3@north-ridge.edu` → Lesson Planner disabled, Reading Coach disabled
- `teacher4@north-ridge.edu` → Behavior Tracker disabled
- `teacher5@north-ridge.edu` → Math Practice disabled

---

## Phase 3: Grade Level Database Schema `[Grade Level 1 & 3 - Schema]` ✅ COMPLETE

**Requirements**:

1. Admins can assign grade levels to tools
2. Teachers can filter tools by grade level
3. Admins can assign grade levels to teachers

### What We Implemented

**Migration:** `supabase/migrations/20251219173852_grade_levels.sql`

Schema changes from original plan (see NOTES.md "Grade Level Schema Review"):

1. **Added `updated_at`** - For consistency with all other tables
2. **Removed redundant indexes** - UNIQUE constraints already create indexes on `(entity_id, grade_level)` which PostgreSQL uses for entity_id-only queries (leftmost column principle)
3. **Added missing index** - `idx_teacher_grade_levels_grade` for grade-only lookups

**Final schema:**

```sql
CREATE TYPE grade_level AS ENUM (
  'pre-k', 'k', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'
);

CREATE TABLE tool_grade_levels (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tool_id uuid NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  grade_level grade_level NOT NULL,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now(),
  UNIQUE(tool_id, grade_level)
);

CREATE TABLE teacher_grade_levels (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  grade_level grade_level NOT NULL,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now(),
  UNIQUE(teacher_id, grade_level)
);

-- Only grade_level indexes needed (UNIQUE handles entity_id lookups)
CREATE INDEX idx_tool_grade_levels_grade ON tool_grade_levels(grade_level);
CREATE INDEX idx_teacher_grade_levels_grade ON teacher_grade_levels(grade_level);
```

### Expected Behavior (Exclusive Model)

Grade levels act as **access control**, not just filtering metadata:

| Scenario                                    | Teacher Sees                 |
| ------------------------------------------- | ---------------------------- |
| Tool has grades [3, 4], Teacher teaches [3] | ✅ Visible                   |
| Tool has grades [3, 4], Teacher teaches [5] | ❌ Hidden                    |
| Tool has NO grades assigned                 | ✅ Visible to all (fallback) |
| Teacher has NO grades assigned              | ✅ Sees all tools (fallback) |

**Edge case decisions:**

- Unassigned = no restriction (inclusive fallback)
- This prevents "empty state" problems during initial setup

### Commit

```
feat: add grade_levels database schema
```

### Verification

- [x] `pnpm db:reset` applies migration successfully
- [x] `pnpm db:gen:types` regenerates TypeScript types with new tables/enum
- [x] `pnpm build` passes

---

## Phase 4a: Admin UI for Tool Grade Level Assignment `[Grade Level 1 - UI]` ✅ COMPLETE

### What We Implemented

| File                         | Action                                         |
| ---------------------------- | ---------------------------------------------- |
| `src/app/admin/page.tsx`     | Fetch tools with grade levels, render ToolList |
| `src/app/admin/actions.ts`   | Server action with JS diff approach            |
| `src/app/admin/ToolList.tsx` | Tools with inline grade toggle pills           |

**Key decisions (see NOTES.md "Phase 4a"):**

- Used JS diff over DB function for simplicity
- Tools are global (no org scoping)
- Inline toggle pills with immediate save via `useTransition`
- Vertical sections (Tools above Teachers) instead of tabs

### Implementation Details

**`src/app/admin/actions.ts`** - Server action for tool grade levels:

```typescript
'use server'

import { createClient } from '@/utils/server'
import { revalidatePath } from 'next/cache'

export async function updateToolGradeLevels(toolId: string, desiredGrades: string[]) {
  const client = await createClient()

  // 1. Get current grades for this tool
  const { data: currentGrades, error: fetchError } = await client
    .from('tool_grade_levels')
    .select('id, grade_level')
    .eq('tool_id', toolId)

  if (fetchError) {
    return { error: fetchError.message }
  }

  const currentSet = new Set(currentGrades?.map((g) => g.grade_level) ?? [])
  const desiredSet = new Set(desiredGrades)

  // 2. Calculate what changed
  const toAdd = desiredGrades.filter((g) => !currentSet.has(g))
  const toRemove = currentGrades?.filter((g) => !desiredSet.has(g.grade_level)) ?? []

  // 3. Remove grades that are no longer selected
  if (toRemove.length > 0) {
    const { error: deleteError } = await client
      .from('tool_grade_levels')
      .delete()
      .in(
        'id',
        toRemove.map((r) => r.id),
      )

    if (deleteError) {
      return { error: deleteError.message }
    }
  }

  // 4. Add newly selected grades
  if (toAdd.length > 0) {
    const { error: insertError } = await client
      .from('tool_grade_levels')
      .insert(toAdd.map((grade) => ({ tool_id: toolId, grade_level: grade })))

    if (insertError) {
      return { error: insertError.message }
    }
  }

  revalidatePath('/admin')
  return { success: true }
}
```

**Why diff approach instead of delete-all + insert?**

- Only touches rows that actually changed
- Preserves `created_at` timestamps on unchanged rows
- More efficient for large sets
- Easier to debug (you can see exactly what was added/removed)

**Trade-off acknowledged:**

- Not fully atomic (if delete succeeds but insert fails, partial state)
- For this use case, acceptable because grade sets are small and we can retry

**Future improvement - Ideal approach (DB diff + transaction):**

The best of both worlds: diff logic in a database function. Single source of truth, atomic, preserves timestamps.

```sql
-- Migration: supabase/migrations/[timestamp]_update_grade_levels_fn.sql
CREATE OR REPLACE FUNCTION update_tool_grade_levels(
  p_tool_id uuid,
  p_desired_grades grade_level[]
) RETURNS void AS $$
BEGIN
  -- 1. Delete only grades being REMOVED (preserves unchanged rows)
  DELETE FROM tool_grade_levels
  WHERE tool_id = p_tool_id
    AND grade_level != ALL(p_desired_grades);

  -- 2. Insert only NEW grades (skip existing via ON CONFLICT)
  INSERT INTO tool_grade_levels (tool_id, grade_level)
  SELECT p_tool_id, unnest(p_desired_grades)
  ON CONFLICT (tool_id, grade_level) DO NOTHING;
END;
$$ LANGUAGE plpgsql;
```

**How it works:**

```
Current in DB:  [3, 4, 5]
Desired:        [3, 5, 6]

DELETE: Removes 4 (not in desired array)
INSERT: Tries [3, 5, 6]
        - 3: conflict → skip (timestamp preserved!)
        - 5: conflict → skip (timestamp preserved!)
        - 6: no conflict → inserted

Result: [3, 5, 6] - atomic, timestamps preserved on 3 and 5
```

**Frontend becomes trivial:**

```typescript
export async function updateToolGradeLevels(toolId: string, desiredGrades: string[]) {
  const client = await createClient()

  const { error } = await client.rpc('update_tool_grade_levels', {
    p_tool_id: toolId,
    p_desired_grades: desiredGrades,
  })

  if (error) return { error: error.message }

  revalidatePath('/admin')
  return { success: true }
}
```

**Why this is ideal:**

- **Single source of truth** - Logic lives in DB, not duplicated in frontend
- **Atomic** - Transaction ensures all-or-nothing
- **Preserves timestamps** - Only touches changed rows
- **Single round trip** - One RPC call vs fetch + delete + insert
- **Testable** - Can test SQL directly in Supabase Studio

| Approach            | Atomic? | Preserves timestamps? | Round trips | Where logic lives |
| ------------------- | ------- | --------------------- | ----------- | ----------------- |
| JS diff (current)   | ❌ No   | ✅ Yes                | 3           | Frontend          |
| DB delete-all       | ✅ Yes  | ❌ No                 | 1           | Backend           |
| **DB diff (ideal)** | ✅ Yes  | ✅ Yes                | 1           | Backend           |

**`src/app/admin/ToolGradeLevels.tsx`** - Component structure:

```typescript
'use client'

import { updateToolGradeLevels } from './actions'

type Props = {
  tools: Array<{
    id: string
    name: string
    tool_grade_levels: Array<{ grade_level: string }>
  }>
}

export function ToolGradeLevels({ tools }: Props) {
  // For each tool, show a multi-select of grade levels
  // On change, call updateToolGradeLevels(toolId, selectedGrades)
}
```

### Commit

```
feat: admin UI for tool grade level assignment
```

### Verification

- [x] `pnpm build` passes
- [x] Login as admin, verify tools section with grade toggles
- [x] Toggle grades and verify they persist after refresh

---

## Phase 4b: Admin UI for Teacher Grade Level Assignment `[Grade Level 3 - UI]` ✅ COMPLETE

### What We Implemented

| File                            | Change                                                |
| ------------------------------- | ----------------------------------------------------- |
| `src/app/admin/TeacherList.tsx` | Extract TeacherCard, add grade toggles (same as Tool) |
| `src/app/admin/actions.ts`      | Add `updateTeacherGradeLevels` action                 |
| `src/app/admin/page.tsx`        | Fetch `teacher_grade_levels` in teachers query        |

**Clean code improvements:**

- Used shared `@/constants/grades` for GRADE_LEVELS and GradeLevel type
- Extracted TeacherCard component (consistent with ToolCard pattern)
- Same toggle pill UI pattern for consistency

### Original Plan Files

| File                            | Change                               |
| ------------------------------- | ------------------------------------ |
| `src/app/admin/TeacherList.tsx` | Add grade level badges/editor        |
| `src/app/admin/actions.ts`      | Add action for teacher grade updates |

### Implementation Details

**`src/app/admin/actions.ts`** - Add teacher grade level action (same diff pattern as tools):

```typescript
export async function updateTeacherGradeLevels(teacherId: string, desiredGrades: string[]) {
  const client = await createClient()

  // 1. Get current grades for this teacher
  const { data: currentGrades, error: fetchError } = await client
    .from('teacher_grade_levels')
    .select('id, grade_level')
    .eq('teacher_id', teacherId)

  if (fetchError) {
    return { error: fetchError.message }
  }

  const currentSet = new Set(currentGrades?.map((g) => g.grade_level) ?? [])
  const desiredSet = new Set(desiredGrades)

  // 2. Calculate what changed
  const toAdd = desiredGrades.filter((g) => !currentSet.has(g))
  const toRemove = currentGrades?.filter((g) => !desiredSet.has(g.grade_level)) ?? []

  // 3. Remove grades that are no longer assigned
  if (toRemove.length > 0) {
    const { error: deleteError } = await client
      .from('teacher_grade_levels')
      .delete()
      .in(
        'id',
        toRemove.map((r) => r.id),
      )

    if (deleteError) {
      return { error: deleteError.message }
    }
  }

  // 4. Add newly assigned grades
  if (toAdd.length > 0) {
    const { error: insertError } = await client
      .from('teacher_grade_levels')
      .insert(toAdd.map((grade) => ({ teacher_id: teacherId, grade_level: grade })))

    if (insertError) {
      return { error: insertError.message }
    }
  }

  revalidatePath('/admin')
  return { success: true }
}
```

**`src/app/admin/TeacherList.tsx`** - Add to existing component:

```typescript
// Extend the teacher type to include grade levels
type TeacherWithGrades = Teacher & {
  teacher_grade_levels: Array<{ grade_level: string }>
}

// In the teacher card, add:
// 1. Display current grades as badges
// 2. Edit button that opens multi-select
// 3. On save, call updateTeacherGradeLevels(teacher.id, selectedGrades)
```

**UI Pattern options:**

1. **Inline badges + edit button** → Opens dropdown/modal
2. **Always-visible multi-select** → Saves on change
3. **Expandable row** → Shows grade editor when expanded

### Commit

```
feat: admin UI for teacher grade level assignment
```

### Verification

- [x] `pnpm build` passes
- [x] Login as admin, verify teacher cards show grade toggles
- [x] Toggle grades and verify they persist after refresh

---

## Phase 4c: Admin UI for Teacher Editing `[Software Engineer Stretch]` ✅ COMPLETE

**Requirement**: Admins can edit a teacher in Teacher Management (name, active status).

### What We Implemented

| File                            | Change                                   |
| ------------------------------- | ---------------------------------------- |
| `src/app/admin/TeacherList.tsx` | Add inline editing with Edit/Save/Cancel |
| `src/app/admin/actions.ts`      | Add `updateTeacher` server action        |

**UI Pattern:** Inline editing - click "Edit" to enter edit mode, name becomes input, active badge becomes toggle.

### Original Plan Files

| File                            | Change                             |
| ------------------------------- | ---------------------------------- |
| `src/app/admin/TeacherList.tsx` | Add edit mode UI (inline or modal) |
| `src/app/admin/actions.ts`      | Add `updateTeacher` server action  |

### Implementation Details

**`src/app/admin/actions.ts`** - Add teacher update action:

```typescript
export async function updateTeacher(teacherId: string, data: { name?: string; active?: boolean }) {
  const client = await createClient()

  const { error } = await client.from('teachers').update(data).eq('id', teacherId)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin')
  return { success: true }
}
```

**`src/app/admin/TeacherList.tsx`** - Add edit functionality:

```typescript
'use client'

import { useState } from 'react'
import { updateTeacher } from './actions'

// Option 1: Inline editing
function TeacherRow({ teacher }: { teacher: Teacher }) {
  const [isEditing, setIsEditing] = useState(false)
  const [name, setName] = useState(teacher.name)
  const [active, setActive] = useState(teacher.active)

  async function handleSave() {
    const result = await updateTeacher(teacher.id, { name, active })
    if (result.success) {
      setIsEditing(false)
    }
  }

  if (isEditing) {
    return (
      <tr>
        <td>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </td>
        <td>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        </td>
        <td>
          <button onClick={handleSave}>Save</button>
          <button onClick={() => setIsEditing(false)}>Cancel</button>
        </td>
      </tr>
    )
  }

  return (
    <tr>
      <td>{teacher.name}</td>
      <td>{teacher.active ? 'Active' : 'Inactive'}</td>
      <td>
        <button onClick={() => setIsEditing(true)}>Edit</button>
      </td>
    </tr>
  )
}
```

**UI Pattern Decision:**

| Pattern            | Best When                                   |
| ------------------ | ------------------------------------------- |
| **Inline editing** | Quick edits, few fields, list view          |
| **Modal/Dialog**   | Multiple fields, validation feedback needed |
| **Expandable row** | Matches other admin patterns (grade levels) |

**Recommendation**: Use the same pattern chosen for Phase 4b grade level editing for consistency.

**Learning Note - Why this is easy:**

- RLS policy `admins_manage_org_teachers` already grants UPDATE permission
- Server action pattern is identical to grade level updates
- No schema changes needed - just UI and action

### Commit

```
feat: admin UI for editing teacher details
```

### Verification

- [x] `pnpm build` passes
- [x] Login as `admin1@north-ridge.edu`
- [x] Click Edit on any teacher in the list
- [x] Change name and/or active status
- [x] Save and verify changes persist after page refresh

### Additional Thoughts

**Should `active = false` hide tools from teachers?**

Currently, inactive teachers see a warning banner but can still access all tools. The `active` field is stored but doesn't enforce restrictions.

Options to consider:

1. **Block access entirely** - Redirect inactive teachers from `/tools` to an error/contact-admin page
2. **Hide tools but allow page access** - Show empty state with explanation
3. **Keep current behavior** - Warning banner only (implemented)

This is a product decision that depends on what "inactive" means in the school context:

- Temporary leave? → Warning is appropriate
- Terminated/revoked? → Should block access

For now, we maintain status quo. If stricter enforcement is needed, add to Phase 2's RLS policy:

```sql
-- Add to teachers_see_enabled_tools policy
AND (SELECT active FROM teachers WHERE user_id = auth.uid()) = true
```

---

## Phase 4d: Admin Tool Access Management `[New Feature]` ✅ COMPLETE

**Origin**: Discovered during Phase 5 testing - Behavior Tracker wasn't showing for teacher4 (Fatima) due to `teacher_tools.disabled = true` in seed data. No admin UI existed to manage this.

**Note**: This feature is NOT in the original TASKS.md requirements. Defect B only required _filtering_ disabled tools, not _managing_ the disabled status.

### What We Implemented

| File                            | Change                                                         |
| ------------------------------- | -------------------------------------------------------------- |
| `src/app/admin/actions.ts`      | Add `updateTeacherToolAccess` server action                    |
| `src/app/admin/page.tsx`        | Fetch `teacher_tools` relation, pass `allTools` to TeacherList |
| `src/app/admin/TeacherList.tsx` | Add Tool Access section to TeacherCard                         |
| `src/types/queries.ts`          | Update `TeacherWithGrades` type                                |

### Implementation Details

**Server Action - Sparse Table Pattern:**

```typescript
export async function updateTeacherToolAccess(
  teacherId: string,
  toolId: string,
  disabled: boolean,
) {
  const client = await createClient()

  if (disabled) {
    // Upsert: insert or update to disabled=true
    const { error } = await client
      .from('teacher_tools')
      .upsert(
        { teacher_id: teacherId, tool_id: toolId, disabled: true },
        { onConflict: 'teacher_id,tool_id' },
      )
    if (error) return { error: error.message }
  } else {
    // Delete the row (no row = enabled)
    const { error } = await client
      .from('teacher_tools')
      .delete()
      .eq('teacher_id', teacherId)
      .eq('tool_id', toolId)
    if (error) return { error: error.message }
  }

  revalidatePath('/admin')
  return { success: true }
}
```

**Why sparse table (delete when enabled)?**

- Default state (enabled) requires no row
- Only stores exceptions (disabled tools)
- Simpler queries - absence means enabled
- Less data to maintain

**UI Pattern:**

- Red/green toggle pills (matches active/inactive pattern)
- Green = enabled, Red = disabled
- Section appears below grade toggles in each TeacherCard

### Commit

```
feat(admin): add tool access management for teachers
```

### Verification

- [x] Login as `admin1@north-ridge.edu`
- [x] Each teacher card shows "Tool Access" section with 4 tool toggles
- [x] Find Fatima Moore - Behavior Tracker shows red (disabled)
- [x] Toggle Behavior Tracker to green (enabled)
- [x] Login as `teacher4@north-ridge.edu`
- [x] Verify Behavior Tracker now appears in tools list
- [x] Toggle back and verify it disappears

````

---

## Phase 5: Teacher Grade Level Filter `[Grade Level 2]` ✅ COMPLETE

### What We Implemented

| File                         | Change                                             |
| ---------------------------- | -------------------------------------------------- |
| `src/app/tools/page.tsx`     | Fetch grade levels, apply server-side access control |
| `src/app/tools/ToolList.tsx` | Add grade filter UI and grade badges on cards      |
| `src/types/queries.ts`       | NEW: Shared query types for relations              |

**Key decisions:**

- **Server-side access control**: Tools filtered by teacher's grades before reaching client
- **Client-side filtering**: Pill-style filter (matching admin UI) for narrowing within accessible tools
- **Shared types**: Created `src/types/queries.ts` with `ToolWithGrades` and `TeacherWithGrades` that build on generated `Tables<>` types (see NOTES.md "TypeScript Types for Supabase Queries with Relations")

### Original Plan Files

| File                         | Change                                    |
| ---------------------------- | ----------------------------------------- |
| `src/app/tools/page.tsx`     | Fetch grade levels with tools and teacher |
| `src/app/tools/ToolList.tsx` | Add grade level filter dropdown           |

### Implementation Details

**`tools/page.tsx`** - Fetch and apply grade-level ACCESS control:

```typescript
// Expand query to include grade levels
const { data: tools } = await client.from('tools').select(`
    id, name, description, created_at, updated_at,
    teacher_tools ( disabled, teacher_id ),
    tool_grade_levels ( grade_level )
  `)

// Fetch teacher's assigned grade levels
const { data: teacherGrades } = await client
  .from('teacher_grade_levels')
  .select('grade_level')
  .eq('teacher_id', teacher.id)

const teacherGradeSet = new Set(teacherGrades?.map((g) => g.grade_level) ?? [])

// STEP 1: Filter by disabled status (from Phase 2)
const enabledTools = visibleTools // Already filtered by disabled

// STEP 2: Filter by grade-level ACCESS (exclusive model)
const accessibleTools = enabledTools.filter((tool) => {
  const toolGrades = tool.tool_grade_levels?.map((g) => g.grade_level) ?? []

  // Tool has no grades assigned = visible to all (fallback)
  if (toolGrades.length === 0) return true

  // Teacher has no grades assigned = sees all tools (fallback)
  if (teacherGradeSet.size === 0) return true

  // Must have at least one matching grade
  return toolGrades.some((grade) => teacherGradeSet.has(grade))
})

// Pass accessibleTools and teacherGradeSet to ToolList
````

**`ToolList.tsx`** - Optional filter WITHIN accessible tools:

```typescript
// Teacher can further filter within their accessible tools
const [gradeFilter, setGradeFilter] = useState<string | null>(null)

const displayedTools = useMemo(() => {
  return accessibleTools.filter((tool) => {
    // Search filter
    if (normalizedQuery) {
      const haystack = `${tool.name} ${tool.description ?? ''}`.toLowerCase()
      if (!haystack.includes(normalizedQuery)) return false
    }
    // Optional grade filter (within already-accessible tools)
    if (gradeFilter) {
      const toolGrades = tool.tool_grade_levels?.map((g) => g.grade_level) ?? []
      if (!toolGrades.includes(gradeFilter)) return false
    }
    return true
  })
}, [accessibleTools, normalizedQuery, gradeFilter])

// Filter dropdown only shows grades the teacher has access to
// (their assigned grades OR grades from tools with no restrictions)
```

**Key distinction:**

- Grade-level ACCESS (server-side): Determines what teacher CAN see
- Grade-level FILTER (client-side): Lets teacher narrow down within accessible tools

### Commit

```
feat(tools): add grade-level access control and shared query types
```

### Verification

- [x] `pnpm build` passes
- [x] As admin, assign grade levels to tools and teachers
- [x] Login as teacher with assigned grade levels
- [x] Verify grade filter pills show available grades
- [x] Verify filtering works correctly
- [x] Verify grade badges display on tool cards

---

## Phase 6: Row-Level Security (RLS) Policies `[Bonus - Security]`

**Purpose**: Add database-level security as defense-in-depth alongside application-level checks.

**Security Issues Addressed**:

- Table `public.tools` - RLS not enabled
- Table `public.teacher_tools` - RLS not enabled
- Table `public.teachers` - RLS not enabled
- Table `public.organizations` - RLS not enabled
- Table `public.admins` - RLS not enabled
- Function `public.insert_user` - mutable search_path

### New Migration File

Create `supabase/migrations/[timestamp]_rls_policies.sql`:

```sql
-- ============================================
-- ENABLE RLS ON ALL TABLES
-- ============================================

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE tool_grade_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_grade_levels ENABLE ROW LEVEL SECURITY;

-- ============================================
-- ORGANIZATIONS POLICIES
-- ============================================

-- Admins can view their organization
CREATE POLICY "admins_view_own_org" ON organizations
  FOR SELECT USING (
    id IN (SELECT organization_id FROM admins WHERE user_id = auth.uid())
  );

-- Teachers can view their organization
CREATE POLICY "teachers_view_own_org" ON organizations
  FOR SELECT USING (
    id IN (SELECT organization_id FROM teachers WHERE user_id = auth.uid())
  );

-- ============================================
-- ADMINS POLICIES
-- ============================================

-- Admins can view themselves
CREATE POLICY "admins_view_self" ON admins
  FOR SELECT USING (user_id = auth.uid());

-- ============================================
-- TEACHERS POLICIES
-- ============================================

-- Admins can view/edit teachers in their org
CREATE POLICY "admins_manage_org_teachers" ON teachers
  FOR ALL USING (
    organization_id IN (SELECT organization_id FROM admins WHERE user_id = auth.uid())
  );

-- Teachers can view themselves
CREATE POLICY "teachers_view_self" ON teachers
  FOR SELECT USING (user_id = auth.uid());

-- ============================================
-- TOOLS POLICIES
-- ============================================

-- Note on SELECT policies: They use OR logic (additive).
-- Both policies below allow reads - "authenticated_view_tools" for all users,
-- "admins_manage_tools" additionally grants INSERT/UPDATE/DELETE to admins.

-- Everyone authenticated can see tools (filtering disabled ones happens via teacher_tools)
CREATE POLICY "authenticated_view_tools" ON tools
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Admins can manage tools
CREATE POLICY "admins_manage_tools" ON tools
  FOR ALL USING (
    EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid())
  );

-- ============================================
-- TEACHER_TOOLS POLICIES
-- ============================================

-- Admins can manage teacher_tools in their org
CREATE POLICY "admins_manage_teacher_tools" ON teacher_tools
  FOR ALL USING (
    teacher_id IN (
      SELECT t.id FROM teachers t
      JOIN admins a ON t.organization_id = a.organization_id
      WHERE a.user_id = auth.uid()
    )
  );

-- Teachers can view their own teacher_tools
CREATE POLICY "teachers_view_own_tools" ON teacher_tools
  FOR SELECT USING (
    teacher_id IN (SELECT id FROM teachers WHERE user_id = auth.uid())
  );

-- ============================================
-- GRADE LEVEL POLICIES
-- ============================================

-- Tool grade levels: viewable by all authenticated, editable by admins
CREATE POLICY "view_tool_grades" ON tool_grade_levels
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "admins_manage_tool_grades" ON tool_grade_levels
  FOR ALL USING (
    EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid())
  );

-- Teacher grade levels: admins can manage their org's teachers
CREATE POLICY "admins_manage_teacher_grades" ON teacher_grade_levels
  FOR ALL USING (
    teacher_id IN (
      SELECT t.id FROM teachers t
      JOIN admins a ON t.organization_id = a.organization_id
      WHERE a.user_id = auth.uid()
    )
  );

-- Teachers can view their own grade levels
CREATE POLICY "teachers_view_own_grades" ON teacher_grade_levels
  FOR SELECT USING (
    teacher_id IN (SELECT id FROM teachers WHERE user_id = auth.uid())
  );

-- ============================================
-- FIX FUNCTION SEARCH PATH
-- ============================================

ALTER FUNCTION public.insert_user SET search_path = public, auth;
```

### Commit

```
feat: add row-level security policies for all tables

- Enable RLS on all public tables
- Add policies for organization-scoped access
- Admins can manage their org's data
- Teachers can view their own data
- Fix insert_user function search_path
```

### Verification

1. Run `pnpm db:reset` to apply migration
2. Check Supabase Studio - security warnings should be resolved
3. Test as teacher: verify can only see own data
4. Test as admin: verify can see/edit org data
5. Verify application still works with RLS enabled

---

## Summary: Commit Sequence

| #   | Phase    | Commit Message                                                       | Status |
| --- | -------- | -------------------------------------------------------------------- | ------ |
| 1   | Phase 1  | `fix: hide admin navigation and redirect teachers from /admin`       | ✅     |
| 2   | Phase 2  | `fix: filter out disabled tools for teachers`                        | ✅     |
| 3   | Phase 3  | `feat(db): add grade level schema for tools and teachers`            | ✅     |
| 4   | Phase 4a | `feat(admin): add tool grade level assignment UI`                    | ✅     |
| 5   | Phase 4b | `feat(admin): add teacher grade level assignment UI`                 | ✅     |
| 6   | Phase 4c | `feat(admin): add teacher editing (name and active status)`          | ✅     |
| 7   | Phase 4d | `feat(admin): add tool access management for teachers`               | ✅     |
| 8   | Phase 5  | `feat(tools): add grade-level access control and shared query types` | ✅     |
| 9   | Phase 6  | `feat: add row-level security policies for all tables`               | ⏳     |

---

## When to Commit

**Commit when:**

- A single logical change is complete and testable
- You can write a clear, single-purpose commit message
- The app is in a working state (even if incomplete)

**Don't commit when:**

- You've only done half of a refactor (broken state)
- Multiple unrelated changes are mixed together
- You haven't verified the change works

**Rule of thumb:** If you need "and" in your commit message, consider two commits.

---

## Test Users Reference

| Email                      | Password | Role    | Notes                 |
| -------------------------- | -------- | ------- | --------------------- |
| `admin1@north-ridge.edu`   | testtest | Admin   | Use for admin testing |
| `admin2@north-ridge.edu`   | testtest | Admin   | North Ridge org       |
| `admin1@blue-valley.edu`   | testtest | Admin   | Blue Valley org       |
| `teacher1@north-ridge.edu` | testtest | Teacher | No tools disabled     |
| `teacher3@north-ridge.edu` | testtest | Teacher | Has 2 tools disabled  |
| `teacher4@north-ridge.edu` | testtest | Teacher | Has 1 tool disabled   |
| `teacher5@north-ridge.edu` | testtest | Teacher | Has 1 tool disabled   |

---

## Key Files Reference

| File                                               | Purpose                                 |
| -------------------------------------------------- | --------------------------------------- |
| `apps/magic-dash/src/app/admin/page.tsx`           | Admin dashboard page                    |
| `apps/magic-dash/src/app/admin/TeacherList.tsx`    | Teacher list component                  |
| `apps/magic-dash/src/app/admin/ToolList.tsx`       | Admin tool list with grade toggles      |
| `apps/magic-dash/src/app/tools/page.tsx`           | Teacher tools page                      |
| `apps/magic-dash/src/app/tools/ToolList.tsx`       | Teacher tools list with grade filter    |
| `apps/magic-dash/src/app/components/AppHeader.tsx` | Navigation header                       |
| `apps/magic-dash/src/types/queries.ts`             | Shared types for queries with relations |
| `apps/magic-dash/src/constants/grades.ts`          | Grade level constants and types         |
| `supabase/migrations/`                             | Database schema                         |
| `supabase/seeds/`                                  | Test data                               |

---

## Architecture Decisions

### Why Server Actions vs API Routes? (Phase 4)

We use Server Actions because:

1. **Type-safe end-to-end** - No fetch boilerplate, TypeScript validates inputs/outputs
2. **Progressive enhancement** - Forms work without JavaScript
3. **Automatic revalidation** - Use `revalidatePath()` to refresh data

Use API Routes when:

- External services need to call your endpoint
- You need fine-grained HTTP caching control
- WebSocket or streaming responses needed

### Why RLS + Application-Level Checks? (Phase 6)

We have BOTH application-level auth checks AND Row-Level Security because:

1. **Application checks**: Better UX (can redirect, show custom messages)
2. **RLS**: Security guarantee (even if app code has bugs)

Never rely on just one. A developer might forget an `if (!admin)` check, but RLS ensures data leakage is impossible at the database level.

### Why Filter in JavaScript vs SQL? (Phase 2)

We filter disabled tools in JavaScript rather than a complex SQL query because:

1. Tool count is small (~10-50), so performance impact is negligible
2. Code is more readable and maintainable
3. Easier to add additional filter conditions later

**When to move to SQL:** For large datasets (1000+ rows), always filter at the database level.

---

## Testing Checklist

Before each commit, verify:

- [ ] `pnpm build` passes (catches type errors)
- [ ] `pnpm lint` passes
- [ ] Tested as admin user
- [ ] Tested as teacher user
- [ ] Tested direct URL access (not just clicking links)
- [ ] Checked browser console for errors
- [ ] Database reset works: `pnpm db:reset`

---

## Rollback Plan

**If Something Breaks:**

Database:

- `pnpm db:reset` - Nuclear option, resets everything to seed state
- For specific migration rollback, create a new "down" migration

Code:

- `git checkout .` - Discard uncommitted changes
- `git revert <commit>` - Undo a specific commit (creates new commit)
- `git reset --soft HEAD~1` - Undo last commit, keep changes staged

---

## Notes & Decisions

### Grade Level Access Model Decision

**Decision**: Exclusive (restrictive) rather than inclusive (filter-only)

**Reasoning**:

1. Requirements say admins "assign" grades to teachers - implies access control
2. If grades were just filters, teacher assignment wouldn't be needed
3. Real-world school context: teachers should see grade-appropriate tools
4. Stakeholder expectation: assignment language suggests restriction

**Edge case handling**:

- Tool with no grades → visible to all (prevents setup issues)
- Teacher with no grades → sees all tools (prevents empty states)

**Alternative considered**: Inclusive model where grades are just filter metadata. Rejected because the requirement to "assign grades to teachers" implies it should control access, not just provide filter defaults.

### Scope Extension - Teacher Editing (Phase 4c)

**Origin**: Software Engineer requirement from TASKS.md

**Why include it?**

1. Low effort - infrastructure already exists from Phase 4a/4b
2. Demonstrates full CRUD capability
3. Reuses same patterns (server actions, RLS, revalidation)

**Implementation**: See Phase 4c for full details.

---

## Future Improvements

Items not in scope for this implementation but worth addressing:

### Error Page (`/error`)

**Current problems:**

- Static dead end - "refresh the page" won't help
- No link back to login (just says "return to login screen")
- No context about what went wrong
- Used by 6 different error cases (all show same generic message)

**Minimal fix:**

```tsx
import Link from 'next/link'

export default function ErrorPage() {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-gray-600">
        Oops something went wrong! Return to the login screen.
      </p>
      <Link href="/login" className="mt-4 inline-block text-sm font-semibold underline">
        Back to Login
      </Link>
    </div>
  )
}
```

**Better fix (if time permits):**

1. Pass error context via search params: `redirect("/error?reason=auth_failed")`
2. Show specific messages based on reason
3. Add "Try Again" button that uses `router.back()` or retries the action
4. Log errors for debugging
