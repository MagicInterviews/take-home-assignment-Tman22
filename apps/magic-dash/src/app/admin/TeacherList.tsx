'use client'

import { GRADE_LEVELS, type GradeLevel } from '@/constants/grades'
import { Button, Card, SearchTextField } from '@magic-dash/ui'
import { useMemo, useState, useTransition } from 'react'
import { updateTeacher, updateTeacherGradeLevels } from './actions'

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
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(teacher.name)
  const [editActive, setEditActive] = useState(teacher.active ?? true)

  const currentGrades = teacher.teacher_grade_levels.map((g) => g.grade_level)
  const currentGradeSet = new Set(currentGrades)

  function handleGradeToggle(grade: GradeLevel, checked: boolean) {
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

  function handleEdit() {
    setEditName(teacher.name)
    setEditActive(teacher.active ?? true)
    setIsEditing(true)
  }

  function handleCancel() {
    setIsEditing(false)
  }

  function handleSave() {
    startTransition(async () => {
      const result = await updateTeacher(teacher.id, {
        name: editName,
        active: editActive,
      })
      if (result.error) {
        console.error('Failed to update teacher:', result.error)
      } else {
        setIsEditing(false)
      }
    })
  }

  return (
    <Card className={isPending ? 'opacity-60' : ''}>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        {isEditing ? (
          <div className="flex-1 space-y-2">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              placeholder="Teacher name"
            />
            <p className="text-sm text-gray-500">{teacher.email}</p>
          </div>
        ) : (
          <div>
            <Card.Title>{teacher.name}</Card.Title>
            <Card.Subtitle>{teacher.email}</Card.Subtitle>
          </div>
        )}

        <div className="flex items-center gap-2">
          {isEditing ? (
            <button
              type="button"
              onClick={() => setEditActive(!editActive)}
              className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                editActive
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                  : 'border-amber-300 bg-amber-100 text-amber-700'
              }`}
            >
              {editActive ? 'Active' : 'Inactive'}
            </button>
          ) : (
            <span
              className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold ${
                teacher.active
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                  : 'border-amber-300 bg-amber-100 text-amber-700'
              }`}
            >
              {teacher.active ? 'Active' : 'Inactive'}
            </span>
          )}

          {isEditing ? (
            <div className="flex gap-1">
              <Button type="button" onClick={handleSave} disabled={isPending}>
                Save
              </Button>
              <Button type="button" onClick={handleCancel} disabled={isPending}>
                Cancel
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleEdit}
              className="text-xs font-medium text-blue-600 hover:text-blue-800"
            >
              Edit
            </button>
          )}
        </div>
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
                onChange={(e) => handleGradeToggle(grade, e.target.checked)}
              />
              {grade === 'pre-k' ? 'Pre-K' : grade === 'k' ? 'K' : grade}
            </label>
          )
        })}
      </div>
    </Card>
  )
}
