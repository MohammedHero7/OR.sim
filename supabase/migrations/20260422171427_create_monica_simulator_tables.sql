
/*
  # Project Monica - Anesthesia OR Simulator Schema

  1. New Tables
    - `sim_sessions` - Stores simulation session data
      - `id` (uuid, primary key)
      - `scenario_id` (text) - which scenario is active
      - `scenario_name` (text)
      - `started_at` (timestamptz)
      - `ended_at` (timestamptz, nullable)
      - `patient_state` (jsonb) - full physiological state snapshot
      - `outcome` (text) - 'success', 'failure', 'in_progress'
    - `sim_action_logs` - Timestamped ledger of all interventions
      - `id` (uuid, primary key)
      - `session_id` (uuid, fk to sim_sessions)
      - `elapsed_seconds` (integer)
      - `action_type` (text) - 'medication', 'airway', 'positioning', 'monitoring', 'system'
      - `description` (text)
      - `details` (jsonb)
      - `created_at` (timestamptz)
  2. Security
    - RLS enabled on both tables
    - Public read/insert for sim purposes (no auth required for simulator)
*/

CREATE TABLE IF NOT EXISTS sim_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id text NOT NULL DEFAULT '',
  scenario_name text NOT NULL DEFAULT '',
  started_at timestamptz DEFAULT now(),
  ended_at timestamptz,
  patient_state jsonb DEFAULT '{}',
  outcome text DEFAULT 'in_progress',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sim_action_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES sim_sessions(id) ON DELETE CASCADE,
  elapsed_seconds integer DEFAULT 0,
  action_type text NOT NULL DEFAULT 'system',
  description text NOT NULL DEFAULT '',
  details jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE sim_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sim_action_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read sim_sessions"
  ON sim_sessions FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert sim_sessions"
  ON sim_sessions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public update sim_sessions"
  ON sim_sessions FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public read sim_action_logs"
  ON sim_action_logs FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert sim_action_logs"
  ON sim_action_logs FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_sim_action_logs_session_id ON sim_action_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_sim_action_logs_created_at ON sim_action_logs(created_at);
