'use server'

import { createClient } from '@/utils/server'
import { revalidatePath } from 'next/cache'
import type { Database } from '@/types/supabase'

type GradeLevel = Database['public']['Enums']['grade_level']

export async function updateToolGradeLevels(toolId: string, desiredGrades: GradeLevel[]) {
  const client = await createClient()

  // Get current grades for this tool
  const { data: currentGrades, error: fetchError } = await client
    .from('tool_grade_levels')
    .select('id, grade_level')
    .eq('tool_id', toolId)

  if (fetchError) {
    return { error: fetchError.message }
  }

  const currentSet = new Set(currentGrades?.map((g) => g.grade_level) ?? [])
  const desiredSet = new Set(desiredGrades)

  // Calculate diff
  const toAdd = desiredGrades.filter((g) => !currentSet.has(g))
  const toRemove = currentGrades?.filter((g) => !desiredSet.has(g.grade_level)) ?? []

  // Remove grades no longer selected
  if (toRemove.length > 0) {
    const { error: deleteError } = await client
      .from('tool_grade_levels')
      .delete()
      .in('id', toRemove.map((r) => r.id))

    if (deleteError) {
      return { error: deleteError.message }
    }
  }

  // Add newly selected grades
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
