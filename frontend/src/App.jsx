import { useState, useEffect, useCallback } from "react";

// ─── API LAYER ───────────────────────────────────────────────────────────────
const API = (import.meta.env && import.meta.env.VITE_API_URL) || "http://localhost:3001";

async function api(path, method = "GET", body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `HTTP ${res.status}`); e.data = data; throw e; }
  return data;
}

const groupTeam = (rows = []) => rows.reduce((acc, r) => {
  (acc[r.role] = acc[r.role] || []).push({ firstName: r.firstName || "", lastName: r.lastName || "", email: r.emailAddress || "" });
  return acc;
}, {});

// Backend project detail -> shape the UI components expect
function mapProject(d) {
  const ph = (n) => (d.phases || []).find((p) => p.phaseName === n);
  const A = ph("Analysis"), B = ph("Build"), V = ph("Validation"), G = ph("GoLive"), S = ph("GoSupport");
  const done = (p) => p?.status === "Completed";
  return {
    id: d.id, code: d.projectCode, description: d.description || "", clientName: d.clientName,
    clientAddress: d.clientAddress || "", partnerName: d.partnerName || "", accountRep: d.accountRep || "",
    startDate: d.startDate || "", endDate: d.endDate || "", status: d.status, scope: d.scope || [],
    resources: { onshore: groupTeam(d.onshoreTeam), offshore: groupTeam(d.offshoreTeam) },
    pmoSignedOff: (d.phases || []).length > 0,
    phases: {
      Analysis: { id: A?.id, toolAnalyst: A?.toolAnalystName || "", startDate: A?.startDate || "", complete: done(A) },
      Build: { id: B?.id, tasks: (B?.tasks || []).map((t) => ({ id: t.id, label: t.taskName, done: t.isCompleted })), wsr: (B?.wsr || []).map((w) => w.achievements || ""), complete: done(B) },
      Validation: { id: V?.id, defects: V?.defects || [], wsr: (V?.wsr || []).map((w) => w.achievements || ""), complete: done(V) },
      GoLive: { id: G?.id, date: G?.startDate || "", notes: G?.notes || "", complete: done(G) },
      GoSupport: { id: S?.id, notes: S?.notes || "", complete: done(S) },
    },
  };
}

// ─── DESIGN TOKENS ───────────────────────────────────────────────────────────
const C = {
  navy: "#0F2044", navyMid: "#1A3461", blue: "#2563EB", blueSoft: "#EFF6FF", teal: "#0D9488", tealSoft: "#F0FDFA",
  amber: "#D97706", amberSoft: "#FFFBEB", rose: "#E11D48", roseSoft: "#FFF1F2", green: "#16A34A", greenSoft: "#F0FDF4",
  purple: "#7C3AED", purpleSoft: "#F5F3FF", slate: "#64748B", slateLight: "#F1F5F9", border: "#E2E8F0", white: "#FFFFFF",
  text: "#0F172A", textMid: "#334155", textLight: "#64748B",
};
const SCOPES = ["S4", "HLR", "Security", "Decommissioning"];
const STATUSES = ["Initiated", "Resources Allocated", "PMO Workshop", "In Progress", "Completed"];
const PHASE_LABELS = ["Analysis", "Build", "Validation", "Go-Live", "Go-Support"];

const statusColor = (s) => ({
  "Initiated": [C.amber, C.amberSoft], "Resources Allocated": [C.teal, C.tealSoft], "PMO Workshop": [C.purple, C.purpleSoft],
  "In Progress": [C.blue, C.blueSoft], "Completed": [C.slate, C.slateLight],
}[s] || [C.slate, C.slateLight]);

// ─── SHARED UI ────────────────────────────────────────────────────────────────
const Badge = ({ text }) => {
  const [fg, bg] = statusColor(text);
  return <span style={{ background: bg, color: fg, border: `1px solid ${fg}30`, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, letterSpacing: 0.4 }}>{text}</span>;
};

const Btn = ({ children, onClick, variant = "primary", small, disabled }) => {
  const styles = {
    primary: { background: C.blue, color: C.white, border: "none" },
    success: { background: C.green, color: C.white, border: "none" },
    ghost: { background: "transparent", color: C.slate, border: `1.5px solid ${C.border}` },
    teal: { background: C.teal, color: C.white, border: "none" },
    amber: { background: C.amber, color: C.white, border: "none" },
    purple: { background: C.purple, color: C.white, border: "none" },
  };
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ ...styles[variant], padding: small ? "5px 14px" : "9px 20px", borderRadius: 8, fontSize: small ? 12 : 13, fontWeight: 600, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, fontFamily: "inherit" }}>
      {children}
    </button>
  );
};

const Field = ({ label, value, onChange, type = "text", required, placeholder, disabled }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
    <label style={{ fontSize: 12, fontWeight: 600, color: C.textMid }}>{label}{required && <span style={{ color: C.rose }}> *</span>}</label>
    <input type={type} value={value} onChange={(e) => onChange && onChange(e.target.value)} placeholder={placeholder} disabled={disabled}
      style={{ border: `1.5px solid ${C.border}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, color: C.text, background: disabled ? C.slateLight : C.white, fontFamily: "inherit", outline: "none" }} />
  </div>
);

const Card = ({ children, style }) => (
  <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: 24, boxShadow: "0 1px 6px rgba(0,0,0,.05)", ...style }}>{children}</div>
);

const SectionTitle = ({ icon, title, subtitle }) => (
  <div style={{ marginBottom: 20 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
      <span style={{ fontSize: 18 }}>{icon}</span>
      <h2 style={{ fontSize: 17, fontWeight: 700, color: C.navy, margin: 0 }}>{title}</h2>
    </div>
    {subtitle && <p style={{ fontSize: 13, color: C.textLight, margin: 0, marginLeft: 26 }}>{subtitle}</p>}
  </div>
);

const Toast = ({ t, onClose }) => t ? (
  <div style={{ position: "fixed", bottom: 28, right: 28, background: t.error ? C.rose : C.navy, color: C.white, padding: "14px 22px", borderRadius: 12, fontSize: 13, fontWeight: 500, boxShadow: "0 8px 24px rgba(0,0,0,.18)", zIndex: 9999, display: "flex", alignItems: "center", gap: 10, maxWidth: 380 }}>
    <span>{t.error ? "❌" : "✅"}</span> {t.msg}
    <button onClick={onClose} style={{ background: "none", border: "none", color: "#ddd", cursor: "pointer", fontSize: 16, marginLeft: 8 }}>×</button>
  </div>
) : null;

const inputStyle = { border: `1.5px solid ${C.border}`, borderRadius: 7, padding: "7px 10px", fontSize: 12, fontFamily: "inherit" };
const EmptyPick = ({ text }) => (
  <Card style={{ textAlign: "center", padding: 48 }}><div style={{ fontSize: 36 }}>👈</div><p style={{ color: C.textLight, fontSize: 14 }}>{text}</p></Card>
);
const ProjectPill = ({ proj, selected, color, onClick }) => (
  <div onClick={onClick} style={{ padding: "12px 16px", borderRadius: 10, border: `2px solid ${selected ? color : C.border}`, background: selected ? C.blueSoft : C.white, cursor: "pointer", marginBottom: 8 }}>
    <div style={{ fontWeight: 700, fontSize: 13, color: C.navy }}>{proj.code}</div>
    <div style={{ fontSize: 11, color: C.textLight, marginBottom: 4 }}>{proj.clientName}</div>
    <Badge text={proj.status} />
  </div>
);
const DoneBanner = ({ text, color = C.green, bg = C.greenSoft }) => (
  <div style={{ marginTop: 10, background: bg, borderRadius: 8, padding: "8px 14px", fontSize: 13, color, fontWeight: 600 }}>{text}</div>
);

// ─── PERSONA 1: SALES REP ─────────────────────────────────────────────────────
const emptyProject = () => ({ code: "", description: "", clientName: "", clientAddress: "", partnerName: "", accountRep: "", startDate: "", endDate: "", status: "Initiated", scope: [] });

const PersonaSalesRep = ({ projects, act }) => {
  const [form, setForm] = useState(emptyProject());
  const [mode, setMode] = useState("list");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleScope = (s) => set("scope", form.scope.includes(s) ? form.scope.filter((x) => x !== s) : [...form.scope, s]);

  const handleSave = async () => {
    if (!form.code || !form.clientName) return act(async () => { throw new Error("Project Code and Client Name are required."); });
    const body = {
      projectCode: form.code, description: form.description, clientName: form.clientName, clientAddress: form.clientAddress,
      partnerName: form.partnerName, accountRep: form.accountRep, startDate: form.startDate || null, endDate: form.endDate || null, scope: form.scope,
    };
    return act(async () => {
      if (form.id) await api(`/api/projects/${form.id}`, "PUT", body);
      else { const created = await api("/api/projects", "POST", body); setForm((f) => ({ ...f, id: created.id })); }
    }, form.id ? `Project ${form.code} updated.` : `Project ${form.code} created! Notification queued for Resource Manager.`);
  };
  const handleSaveExit = async () => { if (await handleSave()) { setMode("list"); setForm(emptyProject()); } };

  if (mode === "list") return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <SectionTitle icon="🏢" title="My Projects" subtitle="Sales Representative Dashboard" />
        <Btn onClick={() => { setForm(emptyProject()); setMode("create"); }}>+ New Project</Btn>
      </div>
      {projects.length === 0 ? (
        <Card style={{ textAlign: "center", padding: 48 }}><div style={{ fontSize: 40, marginBottom: 12 }}>📋</div><p style={{ color: C.textLight, fontSize: 14 }}>No projects yet. Create your first project.</p></Card>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {projects.map((p) => (
            <Card key={p.id}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, color: C.navy, fontSize: 15 }}>{p.code}</span><Badge text={p.status} />
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: C.textMid }}>{p.description}</p>
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: C.textLight }}>Client: {p.clientName} · Partner: {p.partnerName}</p>
                </div>
                <Btn small variant="ghost" onClick={() => { setForm(p); setMode("create"); }}>Edit</Btn>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <SectionTitle icon="📝" title={form.id ? `Edit Project: ${form.code}` : "Create New Project"} subtitle="Fill in all required fields and save" />
        <Btn variant="ghost" onClick={() => setMode("list")}>← Back</Btn>
      </div>
      <div style={{ display: "grid", gap: 20 }}>
        <Card>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 18, marginTop: 0 }}>Project Information</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Field label="Project Code" value={form.code} onChange={(v) => set("code", v)} required placeholder="e.g. PRJ-2026-001" disabled={!!form.id} />
            <Field label="Project Status" value={form.status} disabled />
            <div style={{ gridColumn: "1 / -1" }}><Field label="Project Description" value={form.description} onChange={(v) => set("description", v)} placeholder="Brief project description" /></div>
            <Field label="Client Name" value={form.clientName} onChange={(v) => set("clientName", v)} required placeholder="Client company name" />
            <Field label="Client Address" value={form.clientAddress} onChange={(v) => set("clientAddress", v)} placeholder="Full address" />
            <Field label="Partner Name" value={form.partnerName} onChange={(v) => set("partnerName", v)} placeholder="Partner organization" />
            <Field label="Project Account Rep" value={form.accountRep} onChange={(v) => set("accountRep", v)} placeholder="Rep name" />
            <Field label="Start Date" type="date" value={form.startDate} onChange={(v) => set("startDate", v)} />
            <Field label="End Date" type="date" value={form.endDate} onChange={(v) => set("endDate", v)} />
          </div>
        </Card>
        <Card>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 14, marginTop: 0 }}>Project Scope / Activities</h3>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {SCOPES.map((s) => (
              <label key={s} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", padding: "10px 18px", border: `2px solid ${form.scope.includes(s) ? C.blue : C.border}`, borderRadius: 10, background: form.scope.includes(s) ? C.blueSoft : C.white }}>
                <input type="checkbox" checked={form.scope.includes(s)} onChange={() => toggleScope(s)} style={{ width: 16, height: 16, accentColor: C.blue }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: form.scope.includes(s) ? C.blue : C.textMid }}>{s}</span>
              </label>
            ))}
          </div>
        </Card>
        <div style={{ display: "flex", gap: 12 }}>
          <Btn onClick={handleSave}>💾 Save</Btn>
          <Btn onClick={handleSaveExit} variant="success">✅ Save & Exit</Btn>
          <Btn onClick={() => { setForm(emptyProject()); setMode("list"); }} variant="ghost">✖ Exit Without Saving</Btn>
        </div>
      </div>
    </div>
  );
};

// ─── PERSONA 2: RESOURCE MANAGER ─────────────────────────────────────────────
const emptyResource = () => ({ firstName: "", lastName: "", email: "" });
const ONSHORE_ROLES = ["PMO", "Offshore PM", "Tech Lead", "Tool Analyst", "Developer", "Tech Arch"];
const OFFSHORE_ROLES = ["PMO", "Tech Lead", "Tool Analyst", "Developer"];

const ResourceTable = ({ title, roles, resources, setResources }) => {
  const get = (role, idx = 0) => (resources[role] || [])[idx] || emptyResource();
  const update = (role, idx, field, val) => {
    const arr = [...(resources[role] || [emptyResource()])];
    if (!arr[idx]) arr[idx] = emptyResource();
    arr[idx] = { ...arr[idx], [field]: val };
    setResources((r) => ({ ...r, [role]: arr }));
  };
  const addDev = () => setResources((r) => ({ ...r, Developer: [...(r.Developer || [emptyResource()]), emptyResource()] }));
  return (
    <div style={{ marginBottom: 24 }}>
      <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 12 }}>{title}</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: C.navy }}>{["Role", "First Name", "Last Name", "Email", "Action"].map((h) => <th key={h} style={{ padding: "10px 14px", color: C.white, fontWeight: 600, textAlign: "left", fontSize: 12 }}>{h}</th>)}</tr></thead>
          <tbody>
            {roles.map((role) => {
              const devs = role === "Developer" ? (resources.Developer || [emptyResource()]) : [get(role)];
              return devs.map((dev, idx) => (
                <tr key={`${role}-${idx}`} style={{ background: idx % 2 === 0 ? C.white : C.slateLight, borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: "10px 14px", fontWeight: 600, color: C.navyMid }}>{role}{role === "Developer" && devs.length > 1 ? ` ${idx + 1}` : ""}</td>
                  {["firstName", "lastName", "email"].map((f) => (
                    <td key={f} style={{ padding: "6px 10px" }}>
                      <input value={dev[f]} onChange={(e) => update(role, idx, f, e.target.value)} type={f === "email" ? "email" : "text"}
                        placeholder={f === "firstName" ? "First" : f === "lastName" ? "Last" : "email@domain.com"} style={{ ...inputStyle, width: "100%" }} />
                    </td>
                  ))}
                  <td style={{ padding: "6px 10px" }}>
                    {role === "Developer" && idx === devs.length - 1 ? <Btn small variant="teal" onClick={addDev}>+ Add</Btn> : <span style={{ fontSize: 11, color: C.green, fontWeight: 600 }}>●</span>}
                  </td>
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const flatTeam = (res) => Object.entries(res).flatMap(([role, arr]) => (arr || []).filter((m) => m.firstName).map((m) => ({ role, ...m })));

const PersonaResourceManager = ({ projects, act }) => {
  const [selId, setSelId] = useState(null);
  const [onshoreRes, setOnshoreRes] = useState({});
  const [offshoreRes, setOffshoreRes] = useState({});
  const load = (proj) => { setSelId(proj.id); setOnshoreRes(proj.resources.onshore || {}); setOffshoreRes(proj.resources.offshore || {}); };
  const p = projects.find((x) => x.id === selId);
  const pending = projects.filter((x) => ["Initiated", "Resources Allocated"].includes(x.status));

  const handleSave = () => act(
    () => api("/api/resources/allocate", "POST", { projectId: p.id, onshoreTeam: flatTeam(onshoreRes), offshoreTeam: flatTeam(offshoreRes) }),
    `Resources saved for ${p.code}! Notification queued for PMO.`
  );

  return (
    <div>
      <SectionTitle icon="👥" title="Resource Allocation" subtitle="Assign team members to initiated projects" />
      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 20 }}>
        <div>
          <p style={{ fontSize: 12, fontWeight: 600, color: C.textLight, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>Projects Awaiting Resources</p>
          {pending.map((x) => <ProjectPill key={x.id} proj={x} selected={selId === x.id} color={C.blue} onClick={() => load(x)} />)}
          {pending.length === 0 && <p style={{ fontSize: 12, color: C.textLight, fontStyle: "italic" }}>No projects pending allocation.</p>}
        </div>
        <div>
          {!p ? <EmptyPick text="Select a project to allocate resources" /> : (
            <div style={{ display: "grid", gap: 16 }}>
              <Card style={{ background: C.blueSoft, border: `1px solid ${C.blue}20` }}>
                <div style={{ display: "flex", gap: 24, fontSize: 13 }}>
                  <span><strong>Project:</strong> {p.code}</span><span><strong>Client:</strong> {p.clientName}</span><span><strong>Scope:</strong> {p.scope.join(", ")}</span>
                </div>
              </Card>
              <Card><ResourceTable title="🏢 Onshore Team" roles={ONSHORE_ROLES} resources={onshoreRes} setResources={setOnshoreRes} /></Card>
              <Card><ResourceTable title="🌏 Offshore Team" roles={OFFSHORE_ROLES} resources={offshoreRes} setResources={setOffshoreRes} /></Card>
              <div><Btn onClick={handleSave} variant="teal">💾 Save Allocation</Btn></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── PERSONA 3: PMO WORKSHOP ──────────────────────────────────────────────────
const REQUIRED_FIELDS = [
  { key: "code", label: "Project Code" }, { key: "description", label: "Description" }, { key: "clientName", label: "Client Name" },
  { key: "clientAddress", label: "Client Address" }, { key: "partnerName", label: "Partner Name" }, { key: "accountRep", label: "Account Rep" },
  { key: "startDate", label: "Start Date" }, { key: "endDate", label: "End Date" },
];

const TeamStatus = ({ title, roles, team }) => (
  <div>
    <p style={{ fontSize: 12, fontWeight: 700, color: C.navyMid, marginBottom: 8 }}>{title}</p>
    {roles.map((r) => {
      const res = team?.[r]?.[0];
      const ok = !!res?.firstName;
      return (
        <div key={r} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "6px 10px", background: ok ? C.greenSoft : C.roseSoft, borderRadius: 6, marginBottom: 4, border: `1px solid ${ok ? C.green : C.rose}30` }}>
          <span style={{ fontWeight: 600 }}>{r}</span><span style={{ color: ok ? C.green : C.rose }}>{ok ? `${res.firstName} ${res.lastName}` : "Not Assigned"}</span>
        </div>
      );
    })}
  </div>
);

const PersonaPMO = ({ projects, act }) => {
  const [selId, setSelId] = useState(null);
  const p = projects.find((x) => x.id === selId);
  const pmoProjects = projects.filter((x) => ["Resources Allocated", "PMO Workshop"].includes(x.status));

  const missingFields = p ? REQUIRED_FIELDS.filter((f) => !p[f.key]) : [];
  const has = (team, r) => !!team?.[r]?.[0]?.firstName;
  const missingOnshore = p ? ONSHORE_ROLES.filter((r) => !has(p.resources.onshore, r)) : [];
  const missingOffshore = p ? OFFSHORE_ROLES.filter((r) => !has(p.resources.offshore, r)) : [];
  const allResourcesOk = missingOnshore.length === 0 && missingOffshore.length === 0;

  const handleSignOff = () => {
    const pmo = p.resources.onshore.PMO?.[0];
    return act(
      () => api(`/api/projects/${p.id}/signoff`, "POST", { pmoName: `${pmo?.firstName || ""} ${pmo?.lastName || ""}`.trim() || null, pmoEmail: pmo?.email || null }),
      `PMO signed off on ${p.code}! Analysis phase started.`
    );
  };
  const notify = (msg) => act(() => api(`/api/projects/${p.id}/validate`, "POST", { notify: true }), msg);

  return (
    <div>
      <SectionTitle icon="🎯" title="PMO Workshop" subtitle="Review project details, resources, and sign off" />
      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 20 }}>
        <div>
          <p style={{ fontSize: 12, fontWeight: 600, color: C.textLight, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>Projects for Review</p>
          {pmoProjects.map((x) => <ProjectPill key={x.id} proj={x} selected={selId === x.id} color={C.purple} onClick={() => setSelId(x.id)} />)}
          {pmoProjects.length === 0 && <p style={{ fontSize: 12, color: C.textLight, fontStyle: "italic" }}>No projects awaiting PMO review.</p>}
        </div>
        <div>
          {!p ? <EmptyPick text="Select a project to review" /> : (
            <div style={{ display: "grid", gap: 16 }}>
              <Card>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 14, marginTop: 0 }}>Step 1 — Project Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 13, marginBottom: 14 }}>
                  {REQUIRED_FIELDS.map((f) => (
                    <div key={f.key} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: p[f.key] ? C.greenSoft : C.roseSoft, borderRadius: 8, border: `1px solid ${p[f.key] ? C.green : C.rose}40` }}>
                      <span style={{ color: C.textMid, fontWeight: 500 }}>{f.label}</span>
                      <span style={{ color: p[f.key] ? C.green : C.rose, fontWeight: 700 }}>{p[f.key] ? "✓" : "✗ Missing"}</span>
                    </div>
                  ))}
                </div>
                {missingFields.length > 0
                  ? <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: C.rose, fontWeight: 600, flex: 1 }}>Missing: {missingFields.map((f) => f.label).join(", ")}</span>
                      <Btn small variant="amber" onClick={() => notify("Alert queued for Sales Rep.")}>Alert Sales Rep</Btn>
                    </div>
                  : <DoneBanner text="✅ All project details are complete." />}
              </Card>

              <Card>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 14, marginTop: 0 }}>Step 2 — Allocated Resources</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 14 }}>
                  <TeamStatus title="Onshore" roles={ONSHORE_ROLES} team={p.resources.onshore} />
                  <TeamStatus title="Offshore" roles={OFFSHORE_ROLES} team={p.resources.offshore} />
                </div>
                {!allResourcesOk
                  ? <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: C.rose, fontWeight: 600, flex: 1 }}>Missing onshore: {missingOnshore.join(", ") || "none"} | offshore: {missingOffshore.join(", ") || "none"}</span>
                      <Btn small variant="amber" onClick={() => notify("Alert queued for Resource Manager.")}>Alert Resource Manager</Btn>
                    </div>
                  : <DoneBanner text="✅ All resources are allocated." />}
              </Card>

              <Card>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, margin: 0 }}>PMO Sign-Off</h3>
                    <p style={{ fontSize: 12, color: C.textLight, margin: "4px 0 0" }}>Sign off to start the Analysis phase</p>
                  </div>
                  <Btn variant="purple" onClick={handleSignOff} disabled={missingFields.length > 0 || !allResourcesOk}>✅ Sign Off & Proceed to Analysis</Btn>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── PERSONA 4: PROJECT PHASES ────────────────────────────────────────────────
const WSREntry = ({ entries, onAdd, disabled }) => {
  const [note, setNote] = useState("");
  return (
    <div style={{ marginTop: 16, background: C.amberSoft, border: `1px solid ${C.amber}30`, borderRadius: 10, padding: 14 }}>
      <h4 style={{ fontSize: 13, fontWeight: 700, color: C.amber, margin: "0 0 10px" }}>📊 Weekly Status Report (WSR)</h4>
      {entries.map((e, i) => <div key={i} style={{ fontSize: 12, padding: "6px 0", borderBottom: `1px solid ${C.border}`, color: C.textMid }}><span style={{ color: C.textLight, marginRight: 8 }}>W{i + 1}</span>{e}</div>)}
      {!disabled && (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add WSR note..." style={{ ...inputStyle, flex: 1 }} />
          <Btn small variant="amber" onClick={() => { if (note) { onAdd(note); setNote(""); } }}>Add WSR</Btn>
        </div>
      )}
    </div>
  );
};

const completePhase = (phase) => api(`/api/phases/${phase.id}/complete`, "POST", {});

const PhaseAnalysis = ({ project, act }) => {
  const phase = project.phases.Analysis;
  const [tool, setTool] = useState(phase.toolAnalyst);
  const [start, setStart] = useState(phase.startDate);
  const save = () => api(`/api/phases/${phase.id}`, "PATCH", { toolAnalystName: tool || null, startDate: start || null });
  return (
    <Card>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: C.navyMid, marginBottom: 16, marginTop: 0 }}>🔍 Analysis Phase</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 16 }}>
        <Field label="Tool Analyst Assigned" value={tool} onChange={setTool} disabled={phase.complete} placeholder={project.resources.onshore["Tool Analyst"]?.[0]?.firstName || "Name"} />
        <Field label="Analysis Start Date" type="date" value={start} onChange={setStart} disabled={phase.complete} />
      </div>
      {!phase.complete && (
        <div style={{ display: "flex", gap: 10 }}>
          <Btn variant="ghost" onClick={() => act(save, "Analysis details saved.")}>💾 Save</Btn>
          <Btn variant="success" onClick={() => act(async () => { await save(); await completePhase(phase); }, "Analysis complete! Proceeding to Build.")}>✅ Complete Analysis</Btn>
        </div>
      )}
      {phase.complete && <DoneBanner text="✅ Analysis Complete" />}
    </Card>
  );
};

const PhaseBuild = ({ project, act }) => {
  const phase = project.phases.Build;
  const allDone = phase.tasks.length > 0 && phase.tasks.every((t) => t.done);
  return (
    <Card>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: C.navyMid, marginBottom: 16, marginTop: 0 }}>🔧 Build Phase</h3>
      <p style={{ fontSize: 13, color: C.textMid, marginBottom: 10 }}>Track build tasks per scope. All tasks must be completed before proceeding.</p>
      {phase.tasks.map((t) => (
        <div key={t.id} onClick={() => !phase.complete && act(() => api(`/api/tasks/${t.id}`, "PATCH", { isCompleted: !t.done }))}
          style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", background: t.done ? C.greenSoft : C.white, border: `2px solid ${t.done ? C.green : C.border}`, borderRadius: 10, marginBottom: 8, cursor: phase.complete ? "default" : "pointer" }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: t.done ? C.green : C.slateLight, display: "flex", alignItems: "center", justifyContent: "center", color: t.done ? C.white : C.slate, fontWeight: 700, fontSize: 13 }}>{t.done ? "✓" : "·"}</div>
          <span style={{ fontWeight: 600, color: t.done ? C.green : C.textMid, fontSize: 13, textDecoration: t.done ? "line-through" : "none" }}>{t.label}</span>
          <span style={{ marginLeft: "auto", fontSize: 11, color: t.done ? C.green : C.textLight }}>{t.done ? "Done" : "Pending"}</span>
        </div>
      ))}
      <div style={{ marginTop: 10, background: C.blueSoft, borderRadius: 8, padding: "8px 14px", fontSize: 12, color: C.blue }}>
        Progress: {phase.tasks.filter((t) => t.done).length} / {phase.tasks.length} tasks complete{allDone && " — All tasks done! ✅"}
      </div>
      <WSREntry entries={phase.wsr} disabled={phase.complete} onAdd={(note) => act(() => api(`/api/phases/${phase.id}/wsr`, "POST", { achievements: note }), "WSR added.")} />
      {!phase.complete && (
        <div style={{ marginTop: 14 }}>
          <Btn variant="success" onClick={() => act(() => completePhase(phase), "Build phase complete! Proceeding to Validation.")} disabled={!allDone}>✅ Complete Build Phase</Btn>
          {!allDone && <span style={{ fontSize: 11, color: C.textLight, marginLeft: 10 }}>Complete all tasks to proceed</span>}
        </div>
      )}
      {phase.complete && <DoneBanner text="✅ Build Phase Complete" />}
    </Card>
  );
};

const PhaseValidation = ({ project, act }) => {
  const phase = project.phases.Validation;
  const comps = project.scope.length ? project.scope : SCOPES;
  const [d, setD] = useState({ component: comps[0], severity: "Medium", description: "" });
  const noneOpen = phase.defects.every((x) => x.status !== "Open");
  return (
    <Card>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: C.navyMid, marginBottom: 16, marginTop: 0 }}>🧪 Validation Phase</h3>
      {phase.defects.length > 0 && (
        <div style={{ overflowX: "auto", marginBottom: 12 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ background: C.navy }}>{["ID", "Scope", "Severity", "Defect", "Status"].map((h) => <th key={h} style={{ padding: "9px 12px", color: C.white, fontSize: 12, textAlign: "left", fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>
              {phase.defects.map((x, i) => (
                <tr key={x.id} style={{ background: x.status === "Open" ? C.white : C.greenSoft, borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: "8px 12px", fontWeight: 700, color: C.navyMid }}>{x.defectId}</td>
                  <td style={{ padding: "8px 12px" }}>{x.component}</td>
                  <td style={{ padding: "8px 12px" }}>{x.severity}</td>
                  <td style={{ padding: "8px 12px" }}>{x.description}</td>
                  <td style={{ padding: "6px 8px" }}>
                    <select value={x.status} disabled={phase.complete} onChange={(e) => act(() => api(`/api/defects/${x.id}`, "PATCH", { status: e.target.value }))} style={inputStyle}>
                      {["Open", "Fixed", "Closed", "Deferred"].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!phase.complete && (
        <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
          <select value={d.component} onChange={(e) => setD({ ...d, component: e.target.value })} style={inputStyle}>{comps.map((s) => <option key={s}>{s}</option>)}</select>
          <select value={d.severity} onChange={(e) => setD({ ...d, severity: e.target.value })} style={inputStyle}>{["Critical", "High", "Medium", "Low"].map((s) => <option key={s}>{s}</option>)}</select>
          <input value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="Describe defect..." style={{ ...inputStyle, flex: 1 }} />
          <Btn small variant="amber" onClick={() => { if (d.description) act(async () => { await api(`/api/phases/${phase.id}/defects`, "POST", d); setD({ ...d, description: "" }); }, "Defect logged."); }}>+ Log Defect</Btn>
        </div>
      )}
      {phase.defects.length === 0 && <p style={{ fontSize: 12, color: C.textLight, margin: "6px 0" }}>No defects logged. Log any found, or complete validation if none.</p>}
      <WSREntry entries={phase.wsr} disabled={phase.complete} onAdd={(note) => act(() => api(`/api/phases/${phase.id}/wsr`, "POST", { achievements: note }), "WSR added.")} />
      {!phase.complete && (
        <div style={{ marginTop: 14 }}>
          <Btn variant="success" onClick={() => act(() => completePhase(phase), "Validation complete!")} disabled={!noneOpen}>✅ Complete Validation</Btn>
          {!noneOpen && <span style={{ fontSize: 11, color: C.textLight, marginLeft: 10 }}>Resolve all open defects first</span>}
        </div>
      )}
      {phase.complete && <DoneBanner text="✅ Validation Complete" />}
    </Card>
  );
};

const PhaseGoLive = ({ project, act }) => {
  const phase = project.phases.GoLive;
  const [date, setDate] = useState(phase.date);
  const [notes, setNotes] = useState(phase.notes);
  return (
    <Card style={{ border: `2px solid ${C.green}` }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: C.green, marginBottom: 16, marginTop: 0 }}>🚀 Go-Live Phase</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
        <Field label="Go-Live Date" type="date" value={date} onChange={setDate} disabled={phase.complete} />
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: C.textMid }}>Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} disabled={phase.complete} placeholder="Go-live notes, sign-off checklist..." style={{ border: `1.5px solid ${C.border}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, fontFamily: "inherit", resize: "vertical" }} />
        </div>
      </div>
      {!phase.complete && <Btn variant="success" onClick={() => act(async () => { await api(`/api/phases/${phase.id}`, "PATCH", { startDate: date || null, notes: notes || null }); await completePhase(phase); }, "Go-Live confirmed! Entering Go-Support.")}>🚀 Confirm Go-Live</Btn>}
      {phase.complete && <DoneBanner text="✅ Project is Live!" />}
    </Card>
  );
};

const PhaseGoSupport = ({ project, act }) => {
  const phase = project.phases.GoSupport;
  const [notes, setNotes] = useState(phase.notes);
  return (
    <Card style={{ border: `2px solid ${C.teal}` }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: C.teal, marginBottom: 16, marginTop: 0 }}>🛡️ Go-Support Phase</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 14 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: C.textMid }}>Support Notes & Issues</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} disabled={phase.complete} placeholder="Document support activities, issues resolved, handover notes..." style={{ border: `1.5px solid ${C.border}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, fontFamily: "inherit", resize: "vertical" }} />
      </div>
      {!phase.complete && <Btn variant="teal" onClick={() => act(async () => { await api(`/api/phases/${phase.id}`, "PATCH", { notes: notes || null }); await completePhase(phase); }, "Project marked as Completed! 🎉")}>✅ Close Project</Btn>}
      {phase.complete && <DoneBanner text="✅ Project Successfully Closed." color={C.teal} bg={C.tealSoft} />}
    </Card>
  );
};

const PersonaProjectPhases = ({ projects, act }) => {
  const [selId, setSelId] = useState(null);
  const p = projects.find((x) => x.id === selId);
  const active = projects.filter((x) => x.pmoSignedOff);
  const order = ["Analysis", "Build", "Validation", "GoLive", "GoSupport"];
  const doneCount = p ? order.filter((n) => p.phases[n].complete).length : 0;

  return (
    <div>
      <SectionTitle icon="⚙️" title="Project Execution Phases" subtitle="Track Analysis → Build → Validation → Go-Live → Go-Support" />
      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 20 }}>
        <div>
          <p style={{ fontSize: 12, fontWeight: 600, color: C.textLight, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>Active Projects</p>
          {active.map((x) => <ProjectPill key={x.id} proj={x} selected={selId === x.id} color={C.blue} onClick={() => setSelId(x.id)} />)}
          {active.length === 0 && <p style={{ fontSize: 12, color: C.textLight, fontStyle: "italic" }}>No projects in execution yet.</p>}
        </div>
        <div>
          {!p ? <EmptyPick text="Select a project to manage phases" /> : (
            <div style={{ display: "grid", gap: 16 }}>
              <Card>
                <h3 style={{ fontSize: 13, fontWeight: 700, color: C.navyMid, marginBottom: 14, marginTop: 0 }}>Phase Progress — {p.code}</h3>
                <div style={{ display: "flex" }}>
                  {PHASE_LABELS.map((ph, i) => {
                    const done = i < doneCount, activeP = i === doneCount;
                    return (
                      <div key={ph} style={{ flex: 1, textAlign: "center" }}>
                        <div style={{ height: 6, background: done ? C.green : activeP ? C.blue : C.border, borderRadius: i === 0 ? "4px 0 0 4px" : i === 4 ? "0 4px 4px 0" : 0, marginBottom: 6 }} />
                        <span style={{ fontSize: 10, fontWeight: 600, color: done ? C.green : activeP ? C.blue : C.textLight }}>{ph}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
              <PhaseAnalysis key={`a${p.id}`} project={p} act={act} />
              {p.phases.Analysis.complete && <PhaseBuild key={`b${p.id}`} project={p} act={act} />}
              {p.phases.Build.complete && <PhaseValidation key={`v${p.id}`} project={p} act={act} />}
              {p.phases.Validation.complete && <PhaseGoLive key={`g${p.id}`} project={p} act={act} />}
              {p.phases.GoLive.complete && <PhaseGoSupport key={`s${p.id}`} project={p} act={act} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── NOTIFICATIONS (queued by n8n) ───────────────────────────────────────────
const Notifications = () => {
  const [rows, setRows] = useState([]);
  useEffect(() => { api("/api/notifications").then(setRows).catch(() => setRows([])); }, []);
  return (
    <div>
      <SectionTitle icon="🔔" title="Notifications" subtitle="Messages queued by the n8n automations" />
      <Card>
        {rows.length === 0 ? <p style={{ color: C.textLight, fontSize: 13, margin: 0 }}>No notifications yet.</p> : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ background: C.navy }}>{["#", "Type", "To", "Subject", "Status"].map((h) => <th key={h} style={{ padding: "10px 14px", color: C.white, fontSize: 12, textAlign: "left", fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((n, i) => (
                <tr key={n.id} style={{ background: i % 2 === 0 ? C.white : C.slateLight, borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: "10px 14px" }}>{n.id}</td><td style={{ padding: "10px 14px" }}>{n.notificationType}</td>
                  <td style={{ padding: "10px 14px" }}>{n.recipientRole || n.recipientEmail}</td><td style={{ padding: "10px 14px" }}>{n.subject}</td>
                  <td style={{ padding: "10px 14px" }}>{n.isSent ? "Sent" : "Queued"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
};

// ─── OVERVIEW ─────────────────────────────────────────────────────────────────
const Overview = ({ projects }) => {
  const counts = STATUSES.reduce((a, s) => ({ ...a, [s]: projects.filter((p) => p.status === s).length }), {});
  return (
    <div>
      <SectionTitle icon="📊" title="Project Overview" subtitle="Live data from PostgreSQL" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
        {[
          { label: "Total Projects", val: projects.length, color: C.navy, bg: C.slateLight },
          { label: "In Progress", val: counts["In Progress"], color: C.blue, bg: C.blueSoft },
          { label: "PMO Review", val: counts["Resources Allocated"] + counts["PMO Workshop"], color: C.purple, bg: C.purpleSoft },
          { label: "Completed", val: counts["Completed"], color: C.green, bg: C.greenSoft },
        ].map((s) => (
          <Card key={s.label} style={{ background: s.bg, border: `1px solid ${s.color}20`, textAlign: "center", padding: "20px 16px" }}>
            <div style={{ fontSize: 32, fontWeight: 800, color: s.color }}>{s.val}</div>
            <div style={{ fontSize: 12, color: s.color, fontWeight: 600, marginTop: 4 }}>{s.label}</div>
          </Card>
        ))}
      </div>
      {projects.length === 0 ? (
        <Card style={{ textAlign: "center", padding: 48 }}><div style={{ fontSize: 48, marginBottom: 12 }}>🚀</div><p style={{ color: C.textLight, fontSize: 15, fontWeight: 500 }}>No projects yet. Go to Sales Rep to create your first project.</p></Card>
      ) : (
        <Card>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: C.navyMid, marginBottom: 14, marginTop: 0 }}>All Projects</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ background: C.navy }}>{["Code", "Client", "Partner", "Dates", "Scope", "Status"].map((h) => <th key={h} style={{ padding: "10px 14px", color: C.white, fontSize: 12, textAlign: "left", fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>
              {projects.map((p, i) => (
                <tr key={p.id} style={{ background: i % 2 === 0 ? C.white : C.slateLight, borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: "10px 14px", fontWeight: 700, color: C.navy }}>{p.code}</td>
                  <td style={{ padding: "10px 14px", color: C.textMid }}>{p.clientName}</td>
                  <td style={{ padding: "10px 14px", color: C.textMid }}>{p.partnerName || "—"}</td>
                  <td style={{ padding: "10px 14px", color: C.textLight, fontSize: 12 }}>{p.startDate} → {p.endDate}</td>
                  <td style={{ padding: "10px 14px" }}><div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{p.scope.map((s) => <span key={s} style={{ background: C.blueSoft, color: C.blue, border: `1px solid ${C.blue}30`, padding: "2px 7px", borderRadius: 12, fontSize: 10, fontWeight: 600 }}>{s}</span>)}</div></td>
                  <td style={{ padding: "10px 14px" }}><Badge text={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
};

// ─── APP SHELL ────────────────────────────────────────────────────────────────
const PERSONAS = [
  { id: "overview", label: "Overview", icon: "📊", color: C.navy },
  { id: "sales", label: "Sales Rep", icon: "🏢", color: C.blue },
  { id: "rm", label: "Resource Manager", icon: "👥", color: C.teal },
  { id: "pmo", label: "PMO Workshop", icon: "🎯", color: C.purple },
  { id: "phases", label: "Project Phases", icon: "⚙️", color: C.green },
  { id: "notes", label: "Notifications", icon: "🔔", color: C.amber },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [projects, setProjects] = useState([]);
  const [apiError, setApiError] = useState("");
  const [toastObj, setToastObj] = useState(null);

  const toast = (msg, error = false) => { setToastObj({ msg, error }); setTimeout(() => setToastObj(null), 5000); };

  const refresh = useCallback(async () => {
    try {
      const list = await api("/api/projects");
      const details = await Promise.all(list.map((p) => api(`/api/projects/${p.id}`)));
      setProjects(details.map(mapProject));
      setApiError("");
    } catch (e) { setApiError(e.message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  // Run an API action, reload data, show a toast. Returns true on success.
  const act = async (fn, okMsg) => {
    try { await fn(); await refresh(); if (okMsg) toast(okMsg); return true; }
    catch (e) { toast(e.message, true); return false; }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC", fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>
      <div style={{ background: C.navy, color: C.white, padding: "0 28px", boxShadow: "0 2px 12px rgba(0,0,0,.18)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 60 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 34, height: 34, background: C.blue, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🗂️</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, letterSpacing: 0.3 }}>Project Dashboard</div>
              <div style={{ fontSize: 10, color: "#94A3B8", fontWeight: 500, letterSpacing: 0.5 }}>EXECUTION TRACKING</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 12, color: "#94A3B8" }}>
            <span>{apiError ? "🔴 API offline" : "🟢 API + PostgreSQL connected"}</span>
            <span style={{ background: C.blue, color: C.white, padding: "4px 12px", borderRadius: 20, fontWeight: 600 }}>{projects.length} Projects</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 2 }}>
          {PERSONAS.map((p) => (
            <button key={p.id} onClick={() => setActiveTab(p.id)}
              style={{ background: activeTab === p.id ? C.white : "transparent", color: activeTab === p.id ? p.color : "#94A3B8", border: "none", padding: "10px 18px", fontSize: 13, fontWeight: activeTab === p.id ? 700 : 500, cursor: "pointer", borderRadius: "8px 8px 0 0", display: "flex", alignItems: "center", gap: 6, fontFamily: "inherit" }}>
              <span>{p.icon}</span> {p.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "28px 24px" }}>
        {apiError && (
          <div style={{ background: C.roseSoft, border: `1px solid ${C.rose}40`, color: C.rose, padding: "12px 16px", borderRadius: 10, fontSize: 13, marginBottom: 18 }}>
            Cannot reach the API ({apiError}). Check the backend is running at {API}. <button onClick={refresh} style={{ marginLeft: 8, cursor: "pointer" }}>Retry</button>
          </div>
        )}
        {activeTab === "overview" && <Overview projects={projects} />}
        {activeTab === "sales" && <PersonaSalesRep projects={projects} act={act} />}
        {activeTab === "rm" && <PersonaResourceManager projects={projects} act={act} />}
        {activeTab === "pmo" && <PersonaPMO projects={projects} act={act} />}
        {activeTab === "phases" && <PersonaProjectPhases projects={projects} act={act} />}
        {activeTab === "notes" && <Notifications />}
      </div>
      <Toast t={toastObj} onClose={() => setToastObj(null)} />
    </div>
  );
}
