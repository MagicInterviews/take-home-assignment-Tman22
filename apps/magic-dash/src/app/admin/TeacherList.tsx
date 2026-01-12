'use client'

import { GRADE_LEVELS, type GradeLevel } from '@/constants/grades'
import { Card, SearchTextField } from '@magic-dash/ui'
import { useMemo, useState, useTransition } from 'react'
import { updateTeacherGradeLevels } from './actions'

type Teacher = {
  id: string
  name: string
  email: string
  active: boolean | null
  teacher_grade_levels: Array<{ grade_level: GradeLevel }>
}

type TeacherListProps = {
  teachers: Teacher[]
  organizationName: string
}

export function TeacherList({ teachers, organizationName }: TeacherListProps) {
  const [query, setQuery] = useState('')
  const normalizedQuery = query.trim().toLowerCase()

  const visibleTeachers = useMemo(() => {
    if (!normalizedQuery) return teachers

    return teachers.filter((teacher) => {
      const haystack = `${teacher.name} ${teacher.email}`.toLowerCase()
      return haystack.includes(normalizedQuery)
    })
  }, [normalizedQuery, teachers])

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {organizationName}
          </p>
          <h2 className="text-2xl font-semibold">Teacher Management</h2>
          <p className="text-sm text-gray-600">{teachers.length} teachers</p>
        </div>
        <SearchTextField
          name="teacher-search"
          onSubmit={(event) => event.preventDefault()}
          controlProps={{
            value: query,
            onChange: (event) => setQuery(event.currentTarget.value),
            placeholder: 'Search teachers',
          }}
        />
      </div>
      <div className="mt-6 grid gap-4">
        {visibleTeachers.length === 0 ? (
          <p className="text-sm text-gray-600">No teachers match this search.</p>
        ) : (
          visibleTeachers.map((teacher) => <TeacherCard key={teacher.id} teacher={teacher} />)
        )}
      </div>
    </div>
  )
}

function TeacherCard({ teacher }: { teacher: Teacher }) {
  const [isPending, startTransition] = useTransition()
  const currentGrades = teacher.teacher_grade_levels.map((g) => g.grade_level)

  function handleToggle(grade: GradeLevel, checked: boolean) {
    const newGrades = checked
      ? [...currentGrades, grade]
      : currentGrades.filter((g) => g !== grade)

    startTransition(async () => {
      const result = await updateTeacherGradeLevels(teacher.id, newGrades)
      if (result.error) {
        console.error('Failed to update grades:', result.error)
      }
    })
  }

  const currentGradeSet = new Set(currentGrades)

  return (
    <Card className={isPending ? 'opacity-60' : ''}>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Card.Title>{teacher.name}</Card.Title>
          <Card.Subtitle>{teacher.email}</Card.Subtitle>
        </div>
        <span
          className={
            teacher.active
              ? 'w-fit rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700'
              : 'w-fit rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700'
          }
        >
          {teacher.active ? 'Active' : 'Inactive'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {GRADE_LEVELS.map((grade) => {
          const isSelected = currentGradeSet.has(grade)
          return (
            <label
              key={grade}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                isSelected
                  ? 'border-blue-500 bg-blue-100 text-blue-700'
                  : 'border-gray-300 bg-gray-50 text-gray-600 hover:border-gray-400'
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={isSelected}
                disabled={isPending}
                onChange={(e) => handleToggle(grade, e.target.checked)}
              />
              {grade === 'pre-k' ? 'Pre-K' : grade === 'k' ? 'K' : grade}
            </label>
          )
        })}
      </div>
    </Card>
  )
}
