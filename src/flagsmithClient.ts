export interface Config {
  apiUrl: string;   // e.g. http://localhost:8000
  envKey: string;   // the environment api_key
  token: string;    // user token from /auth/login/
}

export interface Flag {
  featureId: number;
  name: string;
  enabled: boolean;
  value: string | number | boolean | null;
}

const adminHeaders = (c: Config) => ({
  Authorization: `Token ${c.token}`,
  "Content-Type": "application/json",
});

export async function login(apiUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${apiUrl}/api/v1/auth/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) { throw new Error(`Login failed (${res.status})`); }
  const data = (await res.json()) as { key: string };
  return data.key;
}

export async function fetchFlags(c: Config): Promise<Flag[]> {
  const res = await fetch(`${c.apiUrl}/api/v1/flags/`, {
    headers: { "X-Environment-Key": c.envKey },
  });
  if (!res.ok) { throw new Error(`Could not read flags (${res.status})`); }
const data = (await res.json()) as any[];
return data.map((f) => ({
  featureId: f.feature.id,
  name: f.feature.name,
  enabled: f.enabled,
  value: f.feature_state_value,
}));
}

export async function toggleFlag(c: Config, featureId: number, enabled: boolean): Promise<void> {
  const listRes = await fetch(`${c.apiUrl}/api/v1/environments/${c.envKey}/featurestates/`, {
    headers: adminHeaders(c),
  });
  if (!listRes.ok) { throw new Error(`Could not list feature states (${listRes.status})`); }
  const body: any = await listRes.json();
  const states: any[] = Array.isArray(body) ? body : body.results;
  const state = states.find((s) => (s.feature?.id ?? s.feature) === featureId);
  if (!state) { throw new Error("Feature state not found"); }

  const res = await fetch(
    `${c.apiUrl}/api/v1/environments/${c.envKey}/featurestates/${state.id}/`,
    { method: "PATCH", headers: adminHeaders(c), body: JSON.stringify({ enabled }) }
  );
  if (!res.ok) { throw new Error(`Toggle failed (${res.status})`); }
}