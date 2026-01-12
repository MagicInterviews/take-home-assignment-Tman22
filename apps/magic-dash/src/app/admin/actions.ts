'use server'

import { createClient } from '@/utils/server'
import { revalidatePath } from 'next/cache'
import type { GradeLevel } from '@/constants/grades'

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

export async function updateTeacherGradeLevels(teacherId: string, desiredGrades: GradeLevel[]) {
  const client = await createClient()

  // Get current grades for this teacher
  const { data: currentGrades, error: fetchError } = await client
    .from('teacher_grade_levels')
    .select('id, grade_level')
    .eq('teacher_id', teacherId)

  if (fetchError) {
    return { error: fetchError.message }
  }

  const currentSet = new Set(currentGrades?.map((g) => g.grade_level) ?? [])
  const desiredSet = new Set(desiredGrades)

  // Calculate diff
  const toAdd = desiredGrades.filter((g) => !currentSet.has(g))
  const toRemove = currentGrades?.filter((g) => !desiredSet.has(g.grade_level)) ?? []

  // Remove grades no longer assigned
  if (toRemove.length > 0) {
    const { error: deleteError } = await client
      .from('teacher_grade_levels')
      .delete()
      .in('id', toRemove.map((r) => r.id))

    if (deleteError) {
      return { error: deleteError.message }
    }
  }

  // Add newly assigned grades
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

export async function updateTeacher(
  teacherId: string,
  data: { name?: string; active?: boolean },
) {
  const client = await createClient()

  const { error } = await client.from('teachers').update(data).eq('id', teacherId)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin')
  return { success: true }
}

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

    if (error) {
      return { error: error.message }
    }
  } else {
    // Delete the row (no row = enabled)
    const { error } = await client
      .from('teacher_tools')
      .delete()
      .eq('teacher_id', teacherId)
      .eq('tool_id', toolId)

    if (error) {
      return { error: error.message }
    }
  }

  revalidatePath('/admin')
  return { success: true }
}
