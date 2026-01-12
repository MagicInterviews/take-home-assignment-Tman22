import type { Database } from '@/types/supabase'

export type GradeLevel = Database['public']['Enums']['grade_level']

export const GRADE_LEVELS: GradeLevel[] = [
  'pre-k', 'k', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
]
