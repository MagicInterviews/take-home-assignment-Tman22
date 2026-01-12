# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working Mode

**This is a learning session.** The user is working through this codebase to understand it deeply.

- Act as a **senior TypeScript expert** who knows this codebase well
- **Stop at key moments** to explain decisions, patterns, or architecture
- Explain the "why" behind code changes concisely
- When a task is **commit-worthy**, pause and ask: "What commit message would be helpful here?"
- Don't rush - understanding > speed

## Available Tools

Use these skills during development:

| Skill | When to Use |
|-------|-------------|
| `/feature-dev:feature-dev` | Guided feature development with architecture focus |
| `/frontend-design` | Create polished, production-grade UI components |
| `/code-review:code-review` | Review code before committing |
| `/code-simplifier` | Simplify and refine code for clarity |

**Before committing:** Run `/code-review:code-review` to catch issues and `/code-simplifier` if code feels verbose.

## Commit Messages

Use conventional commits format: `type(scope): description`

Types: feat, fix, refactor, docs, test, chore, style, perf
- Keep subject line under 50 chars
- Use imperative mood ("add" not "added")
- No period at the end
- Body optional, wrap at 72 chars

Examples:
- `feat(auth): add OAuth2 login flow`
- `fix(api): handle null response from payments endpoint`
- `refactor(hooks): extract useMatchState from GameScreen`

---

## Project Overview

MagicDash is a multi-organization school management system built as a take-home assignment. It manages organizations, admins, teachers, and tools with role-based access control.

## Commands

```bash
# Development
pnpm dev              # Start dev server at http://localhost:9000
pnpm build            # Build for production
pnpm lint             # Run ESLint

# Database (requires Docker Desktop)
pnpm db:start         # Start local Supabase
pnpm db:stop          # Stop local Supabase
pnpm db:reset         # Reset DB and re-seed (use often during dev)
pnpm db:gen:types     # Regenerate TypeScript types after schema changes
```

Supabase Studio: http://localhost:58323

## Architecture

**Monorepo Structure:**
- `apps/magic-dash/` - Next.js 15 application (App Router, React 19)
- `packages/ui/` - Shared component library (@magic-dash/ui)
- `supabase/` - Migrations and seed data

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind CSS, Supabase (PostgreSQL + Auth)

**Key Patterns:**
- Server components for data fetching (pages are async)
- Supabase SSR client via `createClient()` from `@/utils/server`
- Generated types from `@/types/supabase` - regenerate after schema changes
- UI components use Radix UI + class-variance-authority

## Database Schema

```
organizations (id, name)
    ↓
admins (id, user_id, organization_id, name)
teachers (id, user_id, organization_id, name, active)
    ↓
teacher_tools (id, teacher_id, tool_id, disabled)
    ↓
tools (id, name, description)
```

Auth users created in `auth.users` table, linked via `user_id` foreign keys.

## Test Accounts

All passwords: `testtest`

- Admins: `admin1@north-ridge.edu`, `admin1@blue-valley.edu`
- Teachers: `teacher1@north-ridge.edu` through `teacher6@north-ridge.edu`

## Routes

- `/login` - Authentication
- `/admin` - Admin dashboard (teacher management)
- `/tools` - Teacher dashboard (view tools)

## Working with Supabase

After modifying migrations:
1. Run `pnpm db:reset` to apply changes
2. Run `pnpm db:gen:types` to update TypeScript types
3. Import types: `import type { Tables } from "@/types/supabase"`
