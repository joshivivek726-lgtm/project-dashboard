-- ============================================================================
-- PROJECT EXECUTION DASHBOARD - POSTGRESQL SCHEMA
-- ============================================================================
-- This schema supports all 4 personas: Sales Rep, Resource Manager, PMO, and Execution

-- ============================================================================
-- TABLE 1: PROJECTS (Persona 1: Sales Rep)
-- ============================================================================
CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  project_code VARCHAR(50) UNIQUE NOT NULL,
  description TEXT,
  client_name VARCHAR(255) NOT NULL,
  client_address TEXT,
  client_email VARCHAR(255),
  partner_name VARCHAR(255),
  project_account_rep VARCHAR(255),
  project_start_date DATE,
  project_end_date DATE,
  status VARCHAR(50) DEFAULT 'Initiated', -- Initiated, In Progress, On Hold, Completed
  scope TEXT[], -- Array: ['S4', 'HLR', 'Security', 'Decommissioning']
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by_user_id INT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by_user_id INT
);

-- ============================================================================
-- TABLE 2: PROJECT STATUS TRACKING
-- ============================================================================
CREATE TABLE project_status_history (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status VARCHAR(50),
  status_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  comments TEXT
);

-- ============================================================================
-- TABLE 3: RESOURCES - ONSHORE (Persona 2: Resource Manager)
-- ============================================================================
CREATE TABLE onshore_resources (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role VARCHAR(100) NOT NULL, -- PMO, Offshore PM, Tech Lead, Tool Analyst, Developer, Tech Arch
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email_address VARCHAR(255),
  allocation_date DATE DEFAULT CURRENT_DATE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 4: RESOURCES - OFFSHORE (Persona 2: Resource Manager)
-- ============================================================================
CREATE TABLE offshore_resources (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role VARCHAR(100) NOT NULL, -- PMO, Tech Lead, Tool Analyst, Developer
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email_address VARCHAR(255),
  allocation_date DATE DEFAULT CURRENT_DATE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 5: PROJECT VALIDATION (Persona 3: PMO)
-- ============================================================================
CREATE TABLE project_validations (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  validation_type VARCHAR(100), -- 'project_details', 'client_info', 'resources', 'dates'
  is_valid BOOLEAN DEFAULT FALSE,
  comments TEXT,
  validated_by_user_id INT,
  validated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 6: PROJECT SIGN-OFF (Persona 3: PMO)
-- ============================================================================
CREATE TABLE project_signoffs (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  pmo_id INT NOT NULL,
  pmo_name VARCHAR(255),
  pmo_email VARCHAR(255),
  signoff_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  draft_email_content TEXT,
  draft_reviewed_by VARCHAR(255),
  draft_review_date TIMESTAMP,
  is_approved BOOLEAN DEFAULT FALSE,
  approval_notes TEXT
);

-- ============================================================================
-- TABLE 7: EXECUTION PHASES (Persona 4: Project Execution)
-- ============================================================================
CREATE TABLE execution_phases (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase_number INT,
  phase_name VARCHAR(100) NOT NULL, -- Analysis, Build, S4, HLR, Security, Decommissioning, Validation, GoLive, GoSupport
  status VARCHAR(50) DEFAULT 'Pending', -- Pending, In Progress, Completed
  start_date DATE,
  end_date DATE,
  tool_analyst_name VARCHAR(255),
  tool_analyst_email VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP
);

-- ============================================================================
-- TABLE 8: PHASE TASKS (FOR BUILD AND VALIDATION PHASES)
-- ============================================================================
CREATE TABLE phase_tasks (
  id SERIAL PRIMARY KEY,
  phase_id INT NOT NULL REFERENCES execution_phases(id) ON DELETE CASCADE,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_number INT,
  task_name VARCHAR(255) NOT NULL, -- S4 Config, HLR Setup, Security, Decommissioning
  is_completed BOOLEAN DEFAULT FALSE,
  completion_date TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 9: WEEKLY STATUS REPORTS (FOR BUILD AND VALIDATION PHASES)
-- ============================================================================
CREATE TABLE weekly_status_reports (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase_id INT NOT NULL REFERENCES execution_phases(id) ON DELETE CASCADE,
  report_week_date DATE,
  status VARCHAR(50), -- On Track, At Risk, Off Track
  completion_percentage INT, -- 0-100
  completed_tasks INT,
  total_tasks INT,
  blockers TEXT,
  risks TEXT,
  achievements TEXT,
  prepared_by VARCHAR(255),
  prepared_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  submitted_to_client BOOLEAN DEFAULT FALSE
);

-- ============================================================================
-- TABLE 10: DEFECTS/EFFECTS (FOR VALIDATION PHASE)
-- ============================================================================
CREATE TABLE validation_defects (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase_id INT NOT NULL REFERENCES execution_phases(id) ON DELETE CASCADE,
  defect_id VARCHAR(50),
  component VARCHAR(100), -- S4, HLR, Security, Decommissioning
  severity VARCHAR(20), -- Critical, High, Medium, Low
  description TEXT,
  status VARCHAR(50) DEFAULT 'Open', -- Open, Fixed, Closed, Deferred
  assigned_to VARCHAR(255),
  fixed_date TIMESTAMP,
  root_cause TEXT,
  resolution TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 11: AUDIT LOG
-- ============================================================================
CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  action VARCHAR(100),
  entity_type VARCHAR(50),
  entity_id INT,
  user_id INT,
  user_name VARCHAR(255),
  details TEXT,
  action_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE 12: NOTIFICATIONS & COMMUNICATIONS
-- ============================================================================
CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  notification_type VARCHAR(100), -- 'email', 'slack', 'internal'
  recipient_email VARCHAR(255),
  recipient_name VARCHAR(255),
  recipient_role VARCHAR(100),
  subject VARCHAR(255),
  message TEXT,
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_sent BOOLEAN DEFAULT FALSE,
  sent_via VARCHAR(50) -- 'email', 'slack', 'system'
);

-- ============================================================================
-- TABLE 13: USERS & ROLES
-- ============================================================================
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  role VARCHAR(50), -- 'sales_rep', 'resource_manager', 'pmo', 'execution_lead', 'admin'
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_projects_client_name ON projects(client_name);
CREATE INDEX idx_projects_start_date ON projects(project_start_date);
CREATE INDEX idx_projects_end_date ON projects(project_end_date);

CREATE INDEX idx_onshore_resources_project_id ON onshore_resources(project_id);
CREATE INDEX idx_offshore_resources_project_id ON offshore_resources(project_id);

CREATE INDEX idx_execution_phases_project_id ON execution_phases(project_id);
CREATE INDEX idx_execution_phases_status ON execution_phases(status);

CREATE INDEX idx_phase_tasks_phase_id ON phase_tasks(phase_id);
CREATE INDEX idx_phase_tasks_project_id ON phase_tasks(project_id);

CREATE INDEX idx_weekly_status_reports_project_id ON weekly_status_reports(project_id);
CREATE INDEX idx_weekly_status_reports_phase_id ON weekly_status_reports(phase_id);

CREATE INDEX idx_validation_defects_project_id ON validation_defects(project_id);
CREATE INDEX idx_validation_defects_status ON validation_defects(status);

CREATE INDEX idx_notifications_project_id ON notifications(project_id);
CREATE INDEX idx_notifications_sent ON notifications(is_sent);

-- ============================================================================
-- VIEWS FOR REPORTING
-- ============================================================================

-- View: Project Summary for Dashboard
CREATE VIEW project_summary AS
SELECT 
  p.id,
  p.project_code,
  p.client_name,
  p.status,
  p.project_start_date,
  p.project_end_date,
  (SELECT COUNT(*) FROM onshore_resources WHERE project_id = p.id) AS onshore_count,
  (SELECT COUNT(*) FROM offshore_resources WHERE project_id = p.id) AS offshore_count,
  (SELECT COUNT(*) FROM execution_phases WHERE project_id = p.id AND status = 'Completed') AS completed_phases,
  (SELECT COUNT(*) FROM execution_phases WHERE project_id = p.id) AS total_phases
FROM projects p;

-- View: Project Execution Progress
CREATE VIEW project_execution_progress AS
SELECT 
  p.id,
  p.project_code,
  ep.phase_name,
  ep.status,
  (SELECT COUNT(*) FROM phase_tasks WHERE phase_id = ep.id AND is_completed = true) AS completed_tasks,
  (SELECT COUNT(*) FROM phase_tasks WHERE phase_id = ep.id) AS total_tasks,
  ROUND(
    CASE 
      WHEN (SELECT COUNT(*) FROM phase_tasks WHERE phase_id = ep.id) > 0 
      THEN (SELECT COUNT(*) FROM phase_tasks WHERE phase_id = ep.id AND is_completed = true)::numeric / 
           (SELECT COUNT(*) FROM phase_tasks WHERE phase_id = ep.id) * 100
      ELSE 0
    END, 2
  ) AS completion_percentage
FROM projects p
JOIN execution_phases ep ON p.id = ep.project_id
ORDER BY p.id, ep.phase_number;

-- View: Resource Allocation Summary
CREATE VIEW resource_allocation_summary AS
SELECT 
  p.id,
  p.project_code,
  p.client_name,
  'Onshore' AS team_type,
  (SELECT COUNT(*) FROM onshore_resources WHERE project_id = p.id) AS resource_count
FROM projects p
UNION ALL
SELECT 
  p.id,
  p.project_code,
  p.client_name,
  'Offshore' AS team_type,
  (SELECT COUNT(*) FROM offshore_resources WHERE project_id = p.id) AS resource_count
FROM projects p;

-- ============================================================================
-- SAMPLE DATA FOR TESTING (Optional - Comment out for production)
-- ============================================================================

-- Insert sample users
INSERT INTO users (username, email, first_name, last_name, role) VALUES
  ('sales_rep_1', 'john.sales@company.com', 'John', 'Smith', 'sales_rep'),
  ('resource_mgr_1', 'jane.resources@company.com', 'Jane', 'Doe', 'resource_manager'),
  ('pmo_1', 'mike.pmo@company.com', 'Mike', 'Johnson', 'pmo'),
  ('exec_lead_1', 'sarah.exec@company.com', 'Sarah', 'Williams', 'execution_lead');

-- Insert sample project
INSERT INTO projects 
  (project_code, description, client_name, client_address, client_email, partner_name, 
   project_account_rep, project_start_date, project_end_date, status, scope, created_by_user_id)
VALUES 
  ('PROJ-001', 'Enterprise S4 Implementation', 'Acme Corporation', '123 Business St, Tech City', 
   'contact@acme.com', 'Global Solutions Inc', 'John Smith', '2024-06-01', '2024-12-31', 
   'Initiated', ARRAY['S4', 'HLR', 'Security'], 1);

-- ============================================================================
-- STORED PROCEDURES (Optional - For Advanced Operations)
-- ============================================================================

-- Procedure: Create new project with initial setup
CREATE OR REPLACE FUNCTION create_new_project(
  p_code VARCHAR,
  p_client VARCHAR,
  p_partner VARCHAR,
  p_start_date DATE,
  p_end_date DATE,
  p_created_by INT
)
RETURNS INT AS $$
DECLARE
  v_project_id INT;
BEGIN
  INSERT INTO projects 
    (project_code, client_name, partner_name, project_start_date, project_end_date, status, created_by_user_id)
  VALUES (p_code, p_client, p_partner, p_start_date, p_end_date, 'Initiated', p_created_by)
  RETURNING id INTO v_project_id;

  -- Log audit
  INSERT INTO audit_logs (action, entity_type, entity_id, user_id, details)
  VALUES ('CREATE', 'project', v_project_id, p_created_by, 'New project created: ' || p_code);

  RETURN v_project_id;
END;
$$ LANGUAGE plpgsql;

-- Procedure: Mark phase as complete
CREATE OR REPLACE FUNCTION complete_phase(
  p_phase_id INT,
  p_user_id INT
)
RETURNS BOOLEAN AS $$
BEGIN
  UPDATE execution_phases 
  SET status = 'Completed', completed_at = CURRENT_TIMESTAMP
  WHERE id = p_phase_id;

  INSERT INTO audit_logs (action, entity_type, entity_id, user_id, details)
  VALUES ('COMPLETE', 'phase', p_phase_id, p_user_id, 'Phase marked as completed');

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PERMISSIONS (Adjust based on your security requirements)
-- ============================================================================
-- GRANT SELECT ON projects TO read_only_user;
-- GRANT SELECT, INSERT, UPDATE ON projects TO editor_user;
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO admin_user;
