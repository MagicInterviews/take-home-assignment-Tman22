/**
 * Types for Supabase queries with relations.
 *
 * These extend the auto-generated Tables<"tablename"> types to include
 * joined relations. Use these when your query includes relations like:
 *   .select('id, name, tool_grade_levels(grade_level)')
 *
 * For raw table rows without relations, use Tables<"tablename"> from ./supabase
 */

import type { Tables } from './supabase'
import type { GradeLevel } from '@/constants/grades'

/**
 * Tool with grade levels relation.
 * Used by: /admin/ToolList, /tools/ToolList
 */
export type ToolWithGrades = Pick<Tables<'tools'>, 'id' | 'name' | 'description'> & {
  tool_grade_levels: Array<{ grade_level: GradeLevel }> | null
}

/**
 * Teacher with grade levels and tool access relations.
 * Used by: /admin/TeacherList
 */
export type TeacherWithGrades = Pick<Tables<'teachers'>, 'id' | 'name' | 'email' | 'active'> & {
  teacher_grade_levels: Array<{ grade_level: GradeLevel }>
  teacher_tools?: Array<{ tool_id: string; disabled: boolean | null }>
}

