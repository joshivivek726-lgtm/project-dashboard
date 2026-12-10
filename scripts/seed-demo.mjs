// Creates four fictional projects in different stages - ideal for screenshots / a demo video.
//   node scripts/seed-demo.mjs
import { call, fullTeam, sleep } from "./lib.mjs";

const mk = (code, client, partner, rep, desc, scope) => ({
  projectCode: code, description: desc, clientName: client, clientAddress: "100 Example Avenue",
  partnerName: partner, accountRep: rep, startDate: "2026-12-15", endDate: "2027-06-30", scope,
});
const exists = async (code) => (await call("GET", "/api/projects")).some((p) => p.projectCode === code);
const phase = (d, n) => d.phases.find((x) => x.phaseName === n);
const finishPhases = async (id, names) => {
  for (const n of names) {
    const d = await call("GET", `/api/projects/${id}`);
    const ph = phase(d, n);
    if (n === "Build") for (const t of ph.tasks) await call("PATCH", `/api/tasks/${t.id}`, { isCompleted: true });
    await call("POST", `/api/phases/${ph.id}/complete`, {});
  }
};

// 1) Just created
if (!(await exists("DEMO-101"))) {
  await call("POST", "/api/projects", mk("DEMO-101", "Harbor Logistics", "Nimbus Consulting", "Jamie Cole", "Warehouse platform migration", ["S4", "HLR"]));
  console.log("created DEMO-101 (Initiated)");
}
// 2) Team allocated, waiting for PMO sign-off
if (!(await exists("DEMO-102"))) {
  const p = await call("POST", "/api/projects", mk("DEMO-102", "Brightside Retail", "Nimbus Consulting", "Jamie Cole", "Store systems consolidation", ["S4", "Security"]));
  await call("POST", "/api/resources/allocate", { projectId: p.id, ...fullTeam() });
  console.log("created DEMO-102 (Resources Allocated - ready for PMO)");
}
// 3) In execution: Analysis done, Build half done, with status reports
if (!(await exists("DEMO-103"))) {
  const p = await call("POST", "/api/projects", mk("DEMO-103", "Summit Energy", "Globex Partners", "Priya Shah", "Grid reporting upgrade", ["S4", "HLR", "Security", "Decommissioning"]));
  await call("POST", "/api/resources/allocate", { projectId: p.id, ...fullTeam() });
  await call("POST", `/api/projects/${p.id}/signoff`, { pmoName: "Avery Stone", pmoEmail: "avery.stone@example.com" });
  await finishPhases(p.id, ["Analysis"]);
  const d = await call("GET", `/api/projects/${p.id}`);
  const build = phase(d, "Build");
  for (const t of build.tasks.slice(0, 2)) await call("PATCH", `/api/tasks/${t.id}`, { isCompleted: true });
  await call("POST", `/api/phases/${build.id}/wsr`, { achievements: "S4 and HLR configuration complete; security build starting" });
  console.log("created DEMO-103 (In Progress - Build 2 of 4 tasks)");
}
// 4) Finished end to end
if (!(await exists("DEMO-104"))) {
  const p = await call("POST", "/api/projects", mk("DEMO-104", "Pinecrest Health", "Globex Partners", "Priya Shah", "Compliance tooling rollout", ["S4", "HLR"]));
  await call("POST", "/api/resources/allocate", { projectId: p.id, ...fullTeam() });
  await call("POST", `/api/projects/${p.id}/signoff`, { pmoName: "Avery Stone", pmoEmail: "avery.stone@example.com" });
  await finishPhases(p.id, ["Analysis", "Build", "Validation", "GoLive", "GoSupport"]);
  console.log("created DEMO-104 (Completed)");
}
await sleep(1000);
console.log("Done. Refresh the dashboard.");
