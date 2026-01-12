"use client";

import { Card, SearchTextField } from "@magic-dash/ui";
import { useMemo, useState } from "react";

type Teacher = {
  id: string;
  name: string;
  email: string;
  active: boolean | null;
};

type TeacherListProps = {
  teachers: Array<Teacher>;
  organizationName: string;
};

export function TeacherList({ teachers, organizationName }: TeacherListProps) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const visibleTeachers = useMemo(() => {
    if (!normalizedQuery) return teachers;

    return teachers.filter((teacher) => {
      const haystack = `${teacher.name} ${teacher.email}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery, teachers]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Organization
          </p>
          <h1 className="text-2xl font-semibold">{organizationName}</h1>
          <p className="text-sm text-gray-600">
            {teachers.length} teachers
          </p>
        </div>
        <SearchTextField
          name="teacher-search"
          onSubmit={(event) => event.preventDefault()}
          controlProps={{
            value: query,
            onChange: (event) => setQuery(event.currentTarget.value),
            placeholder: "Search teachers",
          }}
        />
      </div>
      <div className="mt-6 grid gap-4">
        {visibleTeachers.length === 0 ? (
          <p className="text-sm text-gray-600">
            No teachers match this search.
          </p>
        ) : (
          visibleTeachers.map((teacher) => (
            <Card
              key={teacher.id}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <Card.Title>{teacher.name}</Card.Title>
                <Card.Subtitle>{teacher.email}</Card.Subtitle>
              </div>
              <span
                className={
                  teacher.active
                    ? "rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700"
                    : "rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700"
                }
              >
                {teacher.active ? "Active" : "Inactive"}
              </span>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
