'use client'

import { GRADE_LEVELS, type GradeLevel } from '@/constants/grades'
import type { ToolWithGrades } from '@/types/queries'
import { Card, SearchTextField } from '@magic-dash/ui'
import { useMemo, useState } from 'react'

type ToolListProps = {
  tools: ToolWithGrades[]
  teacherName: string
  organizationName: string
  teacherActive: boolean
  teacherGrades: GradeLevel[]
}

export function ToolList({
  tools,
  teacherName,
  organizationName,
  teacherActive,
  teacherGrades,
}: ToolListProps) {
  const [query, setQuery] = useState('')
  const [gradeFilter, setGradeFilter] = useState<GradeLevel | null>(null)
  const normalizedQuery = query.trim().toLowerCase()

  // Filter options: only show teacher's grades that have matching tools
  const availableGrades = useMemo(() => {
    const teacherGradeSet = new Set(teacherGrades)
    const gradesWithTools = new Set<GradeLevel>()
    tools.forEach((tool) => {
      tool.tool_grade_levels?.forEach((g) => {
        // Only include grades the teacher is assigned to
        if (teacherGradeSet.has(g.grade_level)) {
          gradesWithTools.add(g.grade_level)
        }
      })
    })
    // Sort by GRADE_LEVELS order
    return GRADE_LEVELS.filter((g) => gradesWithTools.has(g))
  }, [tools, teacherGrades])

  const visibleTools = useMemo(() => {
    return tools.filter((tool) => {
      // Search filter
      if (normalizedQuery) {
        const haystack = `${tool.name} ${tool.description ?? ''}`.toLowerCase()
        if (!haystack.includes(normalizedQuery)) return false
      }
      // Grade filter
      if (gradeFilter) {
        const toolGrades = tool.tool_grade_levels?.map((g) => g.grade_level) ?? []
        if (!toolGrades.includes(gradeFilter)) return false
      }
      return true
    })
  }, [tools, normalizedQuery, gradeFilter])

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {organizationName}
          </p>
          <h1 className="text-2xl font-semibold">Tools for {teacherName}</h1>
          <p className="text-sm text-gray-600">{tools.length} tools available</p>
        </div>
        <SearchTextField
          name="tool-search"
          onSubmit={(event) => event.preventDefault()}
          controlProps={{
            value: query,
            onChange: (event) => setQuery(event.currentTarget.value),
            placeholder: 'Search tools',
          }}
        />
      </div>

      {!teacherActive && (
        <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This teacher account is currently inactive. Access to tools may be limited.
        </div>
      )}

      {/* Grade filter - only show if teacher has grades assigned */}
      {teacherGrades.length > 0 && availableGrades.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Filter by Grade
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setGradeFilter(null)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                gradeFilter === null
                  ? 'border-blue-500 bg-blue-100 text-blue-700'
                  : 'border-gray-300 bg-gray-50 text-gray-600 hover:border-gray-400'
              }`}
            >
              All
            </button>
            {availableGrades.map((grade) => (
              <button
                key={grade}
                type="button"
                onClick={() => setGradeFilter(grade === gradeFilter ? null : grade)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  gradeFilter === grade
                    ? 'border-blue-500 bg-blue-100 text-blue-700'
                    : 'border-gray-300 bg-gray-50 text-gray-600 hover:border-gray-400'
                }`}
              >
                {grade === 'pre-k' ? 'Pre-K' : grade === 'k' ? 'K' : grade}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4">
        {visibleTools.length === 0 ? (
          <p className="text-sm text-gray-600">
            {gradeFilter ? 'No tools match this filter.' : 'No tools match this search.'}
          </p>
        ) : (
          visibleTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))
        )}
      </div>
    </div>
  )
}

function ToolCard({ tool }: { tool: ToolWithGrades }) {
  const grades = tool.tool_grade_levels?.map((g) => g.grade_level) ?? []

  return (
    <Card className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Card.Title>{tool.name}</Card.Title>
          <Card.Subtitle>{tool.description ?? 'No description yet.'}</Card.Subtitle>
        </div>
        {grades.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {grades.map((grade) => (
              <span
                key={grade}
                className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
              >
                {grade === 'pre-k' ? 'Pre-K' : grade === 'k' ? 'K' : grade}
              </span>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}
