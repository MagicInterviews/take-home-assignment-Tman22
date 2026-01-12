-- Grade level enum (Pre-K through 12th grade)
CREATE TYPE grade_level AS ENUM (
  'pre-k', 'k', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'
);

-- Tool grade levels (many-to-many)
-- A tool can be assigned to multiple grade levels
CREATE TABLE tool_grade_levels (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tool_id uuid NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  grade_level grade_level NOT NULL,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now(),
  UNIQUE(tool_id, grade_level)
);

-- Teacher grade levels (many-to-many)
-- A teacher can be assigned to teach multiple grade levels
CREATE TABLE teacher_grade_levels (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  grade_level grade_level NOT NULL,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now(),
  UNIQUE(teacher_id, grade_level)
);

-- Indexes for grade_level lookups
-- Note: UNIQUE constraints already create indexes on (entity_id, grade_level)
-- which PostgreSQL can use for entity_id-only queries (leftmost column principle)
-- These indexes are for grade_level-only queries (e.g., "all tools for grade 3")
CREATE INDEX idx_tool_grade_levels_grade ON tool_grade_levels(grade_level);
CREATE INDEX idx_teacher_grade_levels_grade ON teacher_grade_levels(grade_level);
