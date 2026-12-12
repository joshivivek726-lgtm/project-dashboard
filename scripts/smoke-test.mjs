// End-to-end check: API + database + (optionally) n8n.
//   node scripts/smoke-test.mjs
// API checks must pass. n8n checks are reported separately (they need the workflows Published).
import { API, call, fullTeam, sleep } from "./lib.mjs";

let failed = 0;
const check = (cond, label) => { console.log(`${cond ? "  PASS" : "  FAIL"}  ${label}`); if (!cond) failed++; };
const expectError = async (fn, status, label) => {
  try { await fn(); check(false, `${label} (expected HTTP ${status}, got success)`); }
  catch (e) { check(e.status === status, `${label} (HTTP ${e.status})`); }
};

console.log(`\nAPI checks against ${API}`);
const health = await call("GET", "/health");
check(health.db === "connected", "health: database connected");

const code = `SMOKE-${Date.now() % 100000}`;
const p = await call("POST", "/api/projects", {
  projectCode: code, description: "Smoke test project", clientName: "Test Client", clientAddress: "1 Test Street",
  partnerName: "Test Partner", accountRep: "Sam Test", startDate: "2026-12-10", endDate: "2027-03-31", scope: ["S4", "HLR"],
});
check(p.status === "Initiated" && p.scope.length === 2, `create project ${code} (status Initiated, scope saved)`);
await expectError(() => call("POST", "/api/projects", { projectCode: code, clientName: "Dup" }), 409, "duplicate project code rejected");

const v1 = await call("POST", `/api/projects/${p.id}/validate`, { notify: true });
check(v1.valid === false && v1.missingResources.onshore.length === 6, "validate before allocation reports missing resources");
await expectError(() => call("POST", `/api/projects/${p.id}/signoff`, {}), 422, "sign-off blocked until validation passes");

await call("POST", "/api/resources/allocate", { projectId: p.id, ...fullTeam() });
let d = await call("GET", `/api/projects/${p.id}`);
check(d.status === "Resources Allocated" && d.onshoreTeam.length === 6 && d.offshoreTeam.length === 4, "allocation saved, status Resources Allocated");

const v2 = await call("POST", `/api/projects/${p.id}/validate`, {});
check(v2.valid === true, "validate after allocation passes");

await call("POST", `/api/projects/${p.id}/signoff`, { pmoName: "Avery Stone", pmoEmail: "avery.stone@example.com" });
d = await call("GET", `/api/projects/${p.id}`);
check(d.status === "In Progress" && d.phases.length === 5, "sign-off: In Progress, 5 phases created");
const ph = (n) => d.phases.find((x) => x.phaseName === n);
check(ph("Build").tasks.length === 2, "Build tasks created from scope");

await call("PATCH", `/api/phases/${ph("Analysis").id}`, { toolAnalystName: "Casey Kim" });
await call("POST", `/api/phases/${ph("Analysis").id}/complete`, {});
await expectError(() => call("POST", `/api/phases/${ph("Build").id}/complete`, {}), 422, "Build cannot complete with open tasks");
for (const t of ph("Build").tasks) await call("PATCH", `/api/tasks/${t.id}`, { isCompleted: true });
await call("POST", `/api/phases/${ph("Build").id}/wsr`, { achievements: "Smoke test WSR" });
await call("POST", `/api/phases/${ph("Build").id}/complete`, {});

const defect = await call("POST", `/api/phases/${ph("Validation").id}/defects`, { component: "S4", severity: "High", description: "Sample defect" });
await expectError(() => call("POST", `/api/phases/${ph("Validation").id}/complete`, {}), 422, "Validation cannot complete with open defect");
await call("PATCH", `/api/defects/${defect.id}`, { status: "Fixed", resolution: "Patched" });
await call("POST", `/api/phases/${ph("Validation").id}/complete`, {});
await call("POST", `/api/phases/${ph("GoLive").id}/complete`, {});
const last = await call("POST", `/api/phases/${ph("GoSupport").id}/complete`, {});
d = await call("GET", `/api/projects/${p.id}`);
check(last.projectCompleted === true && d.status === "Completed", "final phase completes the project");
check(d.phases.find((x) => x.phaseName === "Build").wsr.length === 1, "status report stored");

console.log("\nn8n checks (workflows must be Published; waiting 5s for them to run)");
await sleep(5000);
const notes = await call("GET", `/api/notifications?projectId=${p.id}`);
d = await call("GET", `/api/projects/${p.id}`);
const has = (s) => notes.some((n) => (n.subject || "").includes(s));
const n8n = [
  [has("New Project Created"), "workflow 1: Resource Manager notification queued"],
  [has("Missing project details"), "workflow 3: missing-details alert queued"],
  [has("Resources Allocated"), "workflow 2: PMO notification queued"],
  [!!d.signoff?.draftEmailContent, "workflow 5: client email draft stored on sign-off"],
];
let n8nFail = 0;
for (const [ok, label] of n8n) { console.log(`${ok ? "  PASS" : "  WARN"}  ${label}`); if (!ok) n8nFail++; }
if (n8nFail) console.log("  -> WARN means that workflow is not Published/active in n8n (or n8n is down). The API itself still works.");

console.log(`\n${failed ? `${failed} API check(s) FAILED` : "All API checks passed"}${n8nFail ? `, ${n8nFail} n8n check(s) need attention` : ", all n8n checks passed"}`);
process.exit(failed ? 1 : 0);
