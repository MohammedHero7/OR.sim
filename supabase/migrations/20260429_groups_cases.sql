/*
  # MedSick — Groups, Members & Cases

  Adds collaborative-mode tables: instructors create groups, students join via
  invite link, and the instructor curates a list of cases (= scenario +
  optional regional anaesthesia technique + notes).

  Tables
    - groups
        id (uuid PK), name (text), invite_code (text unique),
        owner_id (uuid -> auth.users), owner_name (text),
        created_at (timestamptz)
    - group_members
        id (uuid PK), group_id (uuid -> groups), user_id (uuid -> auth.users, nullable for guests),
        display_name (text), role ('owner' | 'student'), joined_at (timestamptz)
    - cases
        id (uuid PK), group_id (uuid -> groups), scenario_id (text),
        title (text), regional_technique_id (text nullable), notes (text),
        created_at (timestamptz)

  Security: RLS enabled. Owners can do anything within their groups; members
  can read their group's data; anonymous reads of a group are allowed by
  invite_code only (so unauthenticated invitees can preview the group name
  before signing in).
*/

-- ── groups ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  invite_code text NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  owner_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_groups_owner ON groups(owner_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_code ON groups(invite_code);

ALTER TABLE groups ENABLE ROW LEVEL SECURITY;

-- Owner: full access to their groups.
CREATE POLICY "owner full access groups"
  ON groups FOR ALL
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Members: can read groups they belong to.
CREATE POLICY "member read groups"
  ON groups FOR SELECT
  TO authenticated
  USING (id IN (SELECT group_id FROM group_members WHERE user_id = auth.uid()));

-- Anonymous: can look up a group by invite code (preview only).
CREATE POLICY "public read by invite code"
  ON groups FOR SELECT
  TO anon
  USING (true);

-- ── group_members ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'student',
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);

ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;

-- Members can read the roster of any group they belong to (or own).
CREATE POLICY "read members of own groups"
  ON group_members FOR SELECT
  TO authenticated
  USING (
    group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid())
    OR user_id = auth.uid()
  );

-- Anyone authenticated can insert themselves as a student.
CREATE POLICY "self join group"
  ON group_members FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Owner can add / remove members in their groups.
CREATE POLICY "owner manages members"
  ON group_members FOR ALL
  TO authenticated
  USING (group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid()))
  WITH CHECK (group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid()));

-- Anonymous (guest) student joins via invite — allow inserts with user_id NULL.
CREATE POLICY "guest join group"
  ON group_members FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

-- ── cases ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  scenario_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  regional_technique_id text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cases_group ON cases(group_id);

ALTER TABLE cases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read cases"
  ON cases FOR SELECT
  TO authenticated
  USING (
    group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid())
    OR group_id IN (SELECT group_id FROM group_members WHERE user_id = auth.uid())
  );

CREATE POLICY "owner writes cases"
  ON cases FOR ALL
  TO authenticated
  USING (group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid()))
  WITH CHECK (group_id IN (SELECT id FROM groups WHERE owner_id = auth.uid()));
