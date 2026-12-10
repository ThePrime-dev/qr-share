// One helper that does fetch, reads JSON, and throws a readable error
async function request(path, { method = "GET", headers = {}, body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

// Which secret key to send depends on who we are
const authHeader = (role, key) =>
  role === "host" ? { "x-host-key": key } : { "x-device-key": key };

export const createSession = () =>
  request("/api/sessions", { method: "POST" });

export const getSession = (token) => request(`/api/sessions/${token}`);

export const joinSession = (token, deviceName) =>
  request(`/api/sessions/${token}/join`, { method: "POST", body: { deviceName } });

export const approveSession = (token, hostKey) =>
  request(`/api/sessions/${token}/approve`, {
    method: "POST",
    headers: authHeader("host", hostKey),
  });

export const denySession = (token, hostKey) =>
  request(`/api/sessions/${token}/deny`, {
    method: "POST",
    headers: authHeader("host", hostKey),
  });

export const endSession = (token, role, key) =>
  request(`/api/sessions/${token}`, {
    method: "DELETE",
    headers: authHeader(role, key),
  });