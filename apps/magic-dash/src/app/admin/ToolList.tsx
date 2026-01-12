'use client'

import { GRADE_LEVELS, type GradeLevel } from '@/constants/grades'
import { Card } from '@magic-dash/ui'
import { useTransition } from 'react'
import { updateToolGradeLevels } from './actions'

type Tool = {
  id: string
  name: string
  description: string | null
  tool_grade_levels: Array<{ grade_level: GradeLevel }>
}

type ToolListProps = {
  tools: Tool[]
}

export function ToolList({ tools }: ToolListProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Tool Management
        </p>
        <h2 className="text-2xl font-semibold">Grade Level Assignment</h2>
        <p className="text-sm text-gray-600">{tools.length} tools</p>
      </div>
      <div className="mt-6 grid gap-4">
        {tools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} />
        ))}
      </div>
    </div>
  )
}

function ToolCard({ tool }: { tool: Tool }) {
  const [isPending, startTransition] = useTransition()
  const currentGrades = tool.tool_grade_levels.map((g) => g.grade_level)

  function handleToggle(grade: GradeLevel, checked: boolean) {
    const newGrades = checked
      ? [...currentGrades, grade]
      : currentGrades.filter((g) => g !== grade)

    startTransition(async () => {
      const result = await updateToolGradeLevels(tool.id, newGrades)
      if (result.error) {
        console.error('Failed to update grades:', result.error)
      }
    })
  }

  const currentGradeSet = new Set(currentGrades)

  return (
    <Card className={isPending ? 'opacity-60' : ''}>
      <div className="mb-3">
        <Card.Title>{tool.name}</Card.Title>
        {tool.description && <Card.Subtitle>{tool.description}</Card.Subtitle>}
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
