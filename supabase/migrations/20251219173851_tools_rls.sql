-- Enable RLS on tools table
ALTER TABLE tools ENABLE ROW LEVEL SECURITY;

-- Admins can see all tools
CREATE POLICY "admins_see_all_tools" ON tools
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid())
  );

-- Teachers see tools not disabled for them
CREATE POLICY "teachers_see_enabled_tools" ON tools
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM teachers WHERE user_id = auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM teacher_tools tt
      JOIN teachers t ON t.id = tt.teacher_id
      WHERE tt.tool_id = tools.id
        AND t.user_id = auth.uid()
        AND tt.disabled = true
    )
  );
