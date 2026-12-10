export const API = process.env.API_URL || "http://localhost:3001";

export async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(`${method} ${path} -> ${res.status} ${data.error || ""}`);
    e.status = res.status;
    throw e;
  }
  return data;
}

const ONSHORE = ["PMO", "Offshore PM", "Tech Lead", "Tool Analyst", "Developer", "Tech Arch"];
const OFFSHORE = ["PMO", "Tech Lead", "Tool Analyst", "Developer"];
const FIRST = ["Avery", "Jordan", "Riley", "Morgan", "Taylor", "Casey", "Quinn", "Parker", "Reese", "Skyler"];
const LAST = ["Stone", "Rivera", "Nguyen", "Patel", "Kim", "Brooks", "Okafor", "Silva", "Meyer", "Haddad"];

// Fictional full team (6 onshore + 4 offshore) so a project is ready for PMO sign-off
export function fullTeam() {
  const mk = (role, i, domain) => ({
    role, firstName: FIRST[i % 10], lastName: LAST[(i * 3) % 10],
    email: `${FIRST[i % 10]}.${LAST[(i * 3) % 10]}@${domain}`.toLowerCase(),
  });
  return {
    onshoreTeam: ONSHORE.map((r, i) => mk(r, i, "example.com")),
    offshoreTeam: OFFSHORE.map((r, i) => mk(r, i + 4, "example.org")),
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
