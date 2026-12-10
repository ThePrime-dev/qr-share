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

  export const listFiles = (token, role, key) =>
  request(`/api/sessions/${token}/files`, { headers: authHeader(role, key) });

// Ask the server for a short-lived download link for one file
export const getDownloadUrl = (token, fileId, role, key) =>
  request(`/api/sessions/${token}/files/${fileId}/ticket`, {
    method: "POST",
    headers: authHeader(role, key),
  });

// Upload files with a progress callback.
// fetch() can't report upload progress, XMLHttpRequest can.
export function uploadFiles(token, role, key, files, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const file of files) form.append("files", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/sessions/${token}/files`);

    const [headerName, headerValue] = Object.entries(authHeader(role, key))[0];
    xhr.setRequestHeader(headerName, headerValue);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* response was not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || "Upload failed"));
    };

    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(form);
  });
}