require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool, types } = require('pg');

types.setTypeParser(1082, (v) => v);            // DATE -> 'YYYY-MM-DD' string (no timezone shift)
types.setTypeParser(20, (v) => parseInt(v, 10)); // COUNT() bigint -> number

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));

// ---------- helpers ----------
const N8N = process.env.N8N_BASE_URL || 'http://localhost:5678/webhook';
const HOOK = { projectCreated: 'ae6a2', resourcesAllocated: 'ae6a3', missingDetails: 'ae6a4', signoff: 'ae6a5' };

// Fire-and-forget: the API never fails just because n8n is down.
function trigger(key, payload) {
  fetch(`${N8N}/${HOOK[key]}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
    .then((r) => { if (!r.ok) console.warn(`n8n ${key} -> HTTP ${r.status}`); })
    .catch((e) => console.warn(`n8n ${key} failed: ${e.message}`));
}

const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const toCamel = (o) =>
  Array.isArray(o) ? o.map(toCamel)
  : o && typeof o === 'object' && !(o instanceof Date)
    ? Object.fromEntries(Object.entries(o).map(([k, v]) => [camel(k), toCamel(v)]))
    : o;

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const httpErr = (status, message, extra = {}) => Object.assign(new Error(message), { status, extra });
const intParam = (v, name = 'id') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw httpErr(400, `Invalid ${name}`);
  return n;
};
const audit = (db, action, entityType, entityId, details) =>
  db.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, user_name, details) VALUES ($1,$2,$3,'api',$4)`,
    [action, entityType, entityId, details]
  );
async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}

const PROJECT_COLS = `id, project_code, description, client_name, client_address, client_email, partner_name,
  project_account_rep AS account_rep, project_start_date AS start_date, project_end_date AS end_date,
  status, scope, created_at, updated_at`;

const ONSHORE_ROLES = ['PMO', 'Offshore PM', 'Tech Lead', 'Tool Analyst', 'Developer', 'Tech Arch'];
const OFFSHORE_ROLES = ['PMO', 'Tech Lead', 'Tool Analyst', 'Developer'];
const PHASES = ['Analysis', 'Build', 'Validation', 'GoLive', 'GoSupport'];
const REQUIRED = [
  ['project_code', 'Project Code'], ['description', 'Description'], ['client_name', 'Client Name'],
  ['client_address', 'Client Address'], ['partner_name', 'Partner Name'], ['project_account_rep', 'Account Rep'],
  ['project_start_date', 'Start Date'], ['project_end_date', 'End Date'],
];

async function runValidation(db, projectId) {
  const p = (await db.query('SELECT * FROM projects WHERE id=$1', [projectId])).rows[0];
  if (!p) throw httpErr(404, 'Project not found');
  const missingFields = REQUIRED.filter(([k]) => !p[k]).map(([, label]) => label);
  const on = (await db.query('SELECT role FROM onshore_resources WHERE project_id=$1 AND first_name<>\'\'', [projectId])).rows.map((r) => r.role);
  const off = (await db.query('SELECT role FROM offshore_resources WHERE project_id=$1 AND first_name<>\'\'', [projectId])).rows.map((r) => r.role);
  const missingResources = {
    onshore: ONSHORE_ROLES.filter((r) => !on.includes(r)),
    offshore: OFFSHORE_ROLES.filter((r) => !off.includes(r)),
  };
  const valid = !missingFields.length && !missingResources.onshore.length && !missingResources.offshore.length;
  return { project: p, valid, missingFields, missingResources };
}

// ---------- health ----------
app.get('/health', wrap(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'OK', db: 'connected', timestamp: new Date() });
}));

// ---------- Persona 1: projects ----------
app.post('/api/projects', wrap(async (req, res) => {
  const b = req.body;
  if (!b.projectCode || !b.clientName) throw httpErr(400, 'projectCode and clientName are required');
  try {
    const r = await pool.query(
      `INSERT INTO projects (project_code, description, client_name, client_address, client_email, partner_name,
         project_account_rep, project_start_date, project_end_date, status, scope)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Initiated',$10) RETURNING ${PROJECT_COLS}`,
      [b.projectCode, b.description || null, b.clientName, b.clientAddress || null, b.clientEmail || null,
       b.partnerName || null, b.accountRep || null, b.startDate || null, b.endDate || null, b.scope || []]
    );
    const project = r.rows[0];
    await audit(pool, 'CREATE', 'project', project.id, `Project created: ${project.project_code}`);
    trigger('projectCreated', { projectId: project.id });
    res.status(201).json(toCamel(project));
  } catch (e) {
    if (e.code === '23505') throw httpErr(409, `Project code ${b.projectCode} already exists`);
    throw e;
  }
}));

app.get('/api/projects', wrap(async (_req, res) => {
  const r = await pool.query(`SELECT ${PROJECT_COLS} FROM projects ORDER BY created_at DESC`);
  res.json(toCamel(r.rows));
}));

app.get('/api/projects/:id', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const p = (await pool.query(`SELECT ${PROJECT_COLS} FROM projects WHERE id=$1`, [id])).rows[0];
  if (!p) throw httpErr(404, 'Project not found');
  const [on, off, phases, tasks, signoff, wsr, defects] = await Promise.all([
    pool.query('SELECT * FROM onshore_resources WHERE project_id=$1 ORDER BY id', [id]),
    pool.query('SELECT * FROM offshore_resources WHERE project_id=$1 ORDER BY id', [id]),
    pool.query('SELECT * FROM execution_phases WHERE project_id=$1 ORDER BY phase_number', [id]),
    pool.query('SELECT * FROM phase_tasks WHERE project_id=$1 ORDER BY phase_id, task_number', [id]),
    pool.query('SELECT * FROM project_signoffs WHERE project_id=$1 ORDER BY id DESC LIMIT 1', [id]),
    pool.query('SELECT * FROM weekly_status_reports WHERE project_id=$1 ORDER BY id', [id]),
    pool.query('SELECT * FROM validation_defects WHERE project_id=$1 ORDER BY id', [id]),
  ]);
  const withTasks = phases.rows.map((ph) => ({
    ...ph,
    tasks: tasks.rows.filter((t) => t.phase_id === ph.id),
    wsr: wsr.rows.filter((w) => w.phase_id === ph.id),
    defects: defects.rows.filter((d) => d.phase_id === ph.id),
  }));
  res.json(toCamel({ ...p, onshoreTeam: on.rows, offshoreTeam: off.rows, phases: withTasks, signoff: signoff.rows[0] || null }));
}));

app.put('/api/projects/:id', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE projects SET
       description=COALESCE($2,description), client_name=COALESCE($3,client_name),
       client_address=COALESCE($4,client_address), client_email=COALESCE($5,client_email),
       partner_name=COALESCE($6,partner_name), project_account_rep=COALESCE($7,project_account_rep),
       project_start_date=COALESCE($8,project_start_date), project_end_date=COALESCE($9,project_end_date),
       scope=COALESCE($10,scope), updated_at=CURRENT_TIMESTAMP
     WHERE id=$1 RETURNING ${PROJECT_COLS}`,
    [id, b.description ?? null, b.clientName ?? null, b.clientAddress ?? null, b.clientEmail ?? null,
     b.partnerName ?? null, b.accountRep ?? null, b.startDate ?? null, b.endDate ?? null, b.scope ?? null]
  );
  if (!r.rows[0]) throw httpErr(404, 'Project not found');
  await audit(pool, 'UPDATE', 'project', id, 'Project details updated');
  res.json(toCamel(r.rows[0]));
}));

// ---------- Persona 2: resources ----------
app.post('/api/resources/allocate', wrap(async (req, res) => {
  const { onshoreTeam = [], offshoreTeam = [] } = req.body;
  const projectId = intParam(req.body.projectId, 'projectId');
  const project = await tx(async (c) => {
    const p = (await c.query('SELECT id, project_code FROM projects WHERE id=$1 FOR UPDATE', [projectId])).rows[0];
    if (!p) throw httpErr(404, 'Project not found');
    await c.query('DELETE FROM onshore_resources WHERE project_id=$1', [projectId]);
    await c.query('DELETE FROM offshore_resources WHERE project_id=$1', [projectId]);
    for (const m of onshoreTeam)
      await c.query(`INSERT INTO onshore_resources (project_id, role, first_name, last_name, email_address) VALUES ($1,$2,$3,$4,$5)`,
        [projectId, m.role, m.firstName || '', m.lastName || '', m.email || '']);
    for (const m of offshoreTeam)
      await c.query(`INSERT INTO offshore_resources (project_id, role, first_name, last_name, email_address) VALUES ($1,$2,$3,$4,$5)`,
        [projectId, m.role, m.firstName || '', m.lastName || '', m.email || '']);
    await c.query(`UPDATE projects SET status='Resources Allocated', updated_at=CURRENT_TIMESTAMP
                   WHERE id=$1 AND status IN ('Initiated','Resources Allocated')`, [projectId]);
    await audit(c, 'ALLOCATE', 'project', projectId, `${onshoreTeam.length} onshore, ${offshoreTeam.length} offshore`);
    return p;
  });
  const pmo = onshoreTeam.find((m) => m.role === 'PMO');
  trigger('resourcesAllocated', {
    projectId, projectCode: project.project_code, onshoreCount: onshoreTeam.length, offshoreCount: offshoreTeam.length,
    pmoEmail: pmo?.email || 'pmo@company.com', pmoName: pmo?.firstName || 'PMO',
  });
  res.json({ message: 'Resources allocated successfully', projectId, onshoreCount: onshoreTeam.length, offshoreCount: offshoreTeam.length });
}));

app.get('/api/resources/:projectId', wrap(async (req, res) => {
  const id = intParam(req.params.projectId, 'projectId');
  const [on, off] = await Promise.all([
    pool.query('SELECT * FROM onshore_resources WHERE project_id=$1 ORDER BY id', [id]),
    pool.query('SELECT * FROM offshore_resources WHERE project_id=$1 ORDER BY id', [id]),
  ]);
  res.json(toCamel({ onshoreTeam: on.rows, offshoreTeam: off.rows }));
}));

// ---------- Persona 3: PMO ----------
app.post('/api/projects/:id/validate', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const v = await runValidation(pool, id);
  await pool.query(
    `INSERT INTO project_validations (project_id, validation_type, is_valid, comments) VALUES
       ($1,'project_details',$2,$3), ($1,'resources',$4,$5)`,
    [id, !v.missingFields.length, v.missingFields.length ? `Missing: ${v.missingFields.join(', ')}` : 'All details complete',
     !v.missingResources.onshore.length && !v.missingResources.offshore.length,
     `Missing onshore: ${v.missingResources.onshore.join(', ') || 'none'}; offshore: ${v.missingResources.offshore.join(', ') || 'none'}`]
  );
  if (!v.valid && req.body?.notify) {
    const missing = [...v.missingFields, ...v.missingResources.onshore.map((r) => `Onshore ${r}`), ...v.missingResources.offshore.map((r) => `Offshore ${r}`)];
    trigger('missingDetails', { projectCode: v.project.project_code, missingFields: missing.join(', ') });
  }
  res.json({ projectId: id, valid: v.valid, missingFields: v.missingFields, missingResources: v.missingResources });
}));

app.post('/api/projects/:id/signoff', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const { pmoId = 0, pmoName = null, pmoEmail = null } = req.body || {};
  const signoff = await tx(async (c) => {
    const v = await runValidation(c, id);
    if (!v.valid) throw httpErr(422, 'Cannot sign off: validation failed', { missingFields: v.missingFields, missingResources: v.missingResources });
    const existing = (await c.query('SELECT COUNT(*) AS n FROM execution_phases WHERE project_id=$1', [id])).rows[0].n;
    if (existing > 0) throw httpErr(409, 'Project is already signed off');
    const s = (await c.query(
      `INSERT INTO project_signoffs (project_id, pmo_id, pmo_name, pmo_email) VALUES ($1,$2,$3,$4) RETURNING *`,
      [id, pmoId, pmoName, pmoEmail])).rows[0];
    // 5 phases: Analysis starts immediately
    for (let i = 0; i < PHASES.length; i++)
      await c.query(
        `INSERT INTO execution_phases (project_id, phase_number, phase_name, status, start_date)
         VALUES ($1,$2,$3,$4, CASE WHEN $2=1 THEN CURRENT_DATE END)`,
        [id, i + 1, PHASES[i], i === 0 ? 'In Progress' : 'Pending']);
    // Build tasks: one per scope item
    const build = (await c.query(`SELECT id FROM execution_phases WHERE project_id=$1 AND phase_name='Build'`, [id])).rows[0];
    const scope = v.project.scope && v.project.scope.length ? v.project.scope : ['Build'];
    for (let i = 0; i < scope.length; i++)
      await c.query(`INSERT INTO phase_tasks (phase_id, project_id, task_number, task_name) VALUES ($1,$2,$3,$4)`, [build.id, id, i + 1, scope[i]]);
    await c.query(`UPDATE projects SET status='In Progress', updated_at=CURRENT_TIMESTAMP WHERE id=$1`, [id]);
    await audit(c, 'SIGNOFF', 'project', id, `Signed off by ${pmoName || 'PMO'}; phases initialised`);
    return s;
  });
  trigger('signoff', { projectId: id, pmoId, pmoName, pmoEmail });
  res.status(201).json(toCamel(signoff));
}));

// ---------- Persona 4: phases, tasks, WSR, defects ----------
app.get('/api/projects/:id/phases', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const [ph, tasks] = await Promise.all([
    pool.query('SELECT * FROM execution_phases WHERE project_id=$1 ORDER BY phase_number', [id]),
    pool.query('SELECT * FROM phase_tasks WHERE project_id=$1 ORDER BY phase_id, task_number', [id]),
  ]);
  res.json(toCamel(ph.rows.map((p) => ({ ...p, tasks: tasks.rows.filter((t) => t.phase_id === p.id) }))));
}));

app.post('/api/phases/:id/complete', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const out = await tx(async (c) => {
    const ph = (await c.query('SELECT * FROM execution_phases WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!ph) throw httpErr(404, 'Phase not found');
    if (ph.status !== 'In Progress') throw httpErr(409, `Phase is ${ph.status}, not In Progress`);
    if (ph.phase_name === 'Build') {
      const open = (await c.query('SELECT COUNT(*) AS n FROM phase_tasks WHERE phase_id=$1 AND NOT is_completed', [id])).rows[0].n;
      if (open > 0) throw httpErr(422, `${open} build task(s) still open`);
    }
    if (ph.phase_name === 'Validation') {
      const open = (await c.query(`SELECT COUNT(*) AS n FROM validation_defects WHERE phase_id=$1 AND status='Open'`, [id])).rows[0].n;
      if (open > 0) throw httpErr(422, `${open} defect(s) still open`);
    }
    await c.query(`UPDATE execution_phases SET status='Completed', completed_at=CURRENT_TIMESTAMP, end_date=CURRENT_DATE WHERE id=$1`, [id]);
    const next = (await c.query(
      `UPDATE execution_phases SET status='In Progress', start_date=CURRENT_DATE
       WHERE project_id=$1 AND phase_number=$2 RETURNING id, phase_name, status`, [ph.project_id, ph.phase_number + 1])).rows[0];
    if (!next) await c.query(`UPDATE projects SET status='Completed', updated_at=CURRENT_TIMESTAMP WHERE id=$1`, [ph.project_id]);
    await audit(c, 'COMPLETE', 'phase', id, `${ph.phase_name} completed`);
    return { message: 'Phase completed', completedPhaseId: id, completedPhaseName: ph.phase_name,
             nextPhaseId: next?.id ?? null, nextPhaseName: next?.phase_name ?? null, projectCompleted: !next };
  });
  res.json(out);
}));

app.patch('/api/phases/:id', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE execution_phases SET tool_analyst_name=COALESCE($2,tool_analyst_name),
       tool_analyst_email=COALESCE($3,tool_analyst_email), notes=COALESCE($4,notes),
       start_date=COALESCE($5,start_date), end_date=COALESCE($6,end_date) WHERE id=$1 RETURNING *`,
    [id, b.toolAnalystName ?? null, b.toolAnalystEmail ?? null, b.notes ?? null, b.startDate ?? null, b.endDate ?? null]);
  if (!r.rows[0]) throw httpErr(404, 'Phase not found');
  res.json(toCamel(r.rows[0]));
}));

app.patch('/api/tasks/:id', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const done = !!req.body.isCompleted;
  const r = await pool.query(
    `UPDATE phase_tasks SET is_completed=$2, completion_date=CASE WHEN $2 THEN CURRENT_TIMESTAMP END,
       notes=COALESCE($3,notes) WHERE id=$1 RETURNING *`, [id, done, req.body.notes ?? null]);
  if (!r.rows[0]) throw httpErr(404, 'Task not found');
  res.json(toCamel(r.rows[0]));
}));

app.get('/api/phases/:id/wsr', wrap(async (req, res) => {
  const r = await pool.query('SELECT * FROM weekly_status_reports WHERE phase_id=$1 ORDER BY id', [intParam(req.params.id)]);
  res.json(toCamel(r.rows));
}));

app.post('/api/phases/:id/wsr', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const ph = (await pool.query('SELECT project_id FROM execution_phases WHERE id=$1', [id])).rows[0];
  if (!ph) throw httpErr(404, 'Phase not found');
  const t = (await pool.query(
    'SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_completed) AS done FROM phase_tasks WHERE phase_id=$1', [id])).rows[0];
  const b = req.body;
  const pct = t.total ? Math.round((t.done / t.total) * 100) : 0;
  const r = await pool.query(
    `INSERT INTO weekly_status_reports (project_id, phase_id, report_week_date, status, completion_percentage,
       completed_tasks, total_tasks, blockers, risks, achievements, prepared_by)
     VALUES ($1,$2,CURRENT_DATE,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [ph.project_id, id, b.status || 'On Track', pct, t.done, t.total, b.blockers || null, b.risks || null,
     b.achievements || b.note || null, b.preparedBy || null]);
  res.status(201).json(toCamel(r.rows[0]));
}));

app.get('/api/phases/:id/defects', wrap(async (req, res) => {
  const r = await pool.query('SELECT * FROM validation_defects WHERE phase_id=$1 ORDER BY id', [intParam(req.params.id)]);
  res.json(toCamel(r.rows));
}));

app.post('/api/phases/:id/defects', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const ph = (await pool.query('SELECT project_id FROM execution_phases WHERE id=$1', [id])).rows[0];
  if (!ph) throw httpErr(404, 'Phase not found');
  const b = req.body;
  const r = await pool.query(
    `INSERT INTO validation_defects (project_id, phase_id, component, severity, description, assigned_to)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [ph.project_id, id, b.component || null, b.severity || 'Medium', b.description || null, b.assignedTo || null]);
  const d = (await pool.query(`UPDATE validation_defects SET defect_id='DEF-'||id WHERE id=$1 RETURNING *`, [r.rows[0].id])).rows[0];
  res.status(201).json(toCamel(d));
}));

app.patch('/api/defects/:id', wrap(async (req, res) => {
  const id = intParam(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE validation_defects SET status=COALESCE($2,status), resolution=COALESCE($3,resolution),
       root_cause=COALESCE($4,root_cause), assigned_to=COALESCE($5,assigned_to),
       fixed_date=CASE WHEN $2 IN ('Fixed','Closed') THEN CURRENT_TIMESTAMP ELSE fixed_date END
     WHERE id=$1 RETURNING *`,
    [id, b.status ?? null, b.resolution ?? null, b.rootCause ?? null, b.assignedTo ?? null]);
  if (!r.rows[0]) throw httpErr(404, 'Defect not found');
  res.json(toCamel(r.rows[0]));
}));

// ---------- notifications (queued by n8n) ----------
app.get('/api/notifications', wrap(async (req, res) => {
  const pid = req.query.projectId ? intParam(req.query.projectId, 'projectId') : null;
  const r = await pool.query(
    `SELECT id, project_id, notification_type, recipient_email, recipient_name, recipient_role, subject, is_sent, sent_via, sent_at
     FROM notifications WHERE ($1::int IS NULL OR project_id=$1) ORDER BY id DESC LIMIT 100`, [pid]);
  res.json(toCamel(r.rows));
}));

// ---------- errors ----------
app.use((req, res) => res.status(404).json({ error: `No route: ${req.method} ${req.path}` }));
app.use((err, _req, res, _next) => {
  if (err.status) return res.status(err.status).json({ error: err.message, ...err.extra });
  if (err.code === '22P02' || err.code === '22007') return res.status(400).json({ error: 'Invalid value in request' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
module.exports = app;
