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

// ---------- sessions ----------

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

// Asks the server "who am I?" Used to check a saved key is still valid.
export const whoAmI = (token, role, key) =>
  request(`/api/sessions/${token}/me`, { headers: authHeader(role, key) });

// ---------- files ----------

export const listFiles = (token, role, key) =>
  request(`/api/sessions/${token}/files`, { headers: authHeader(role, key) });

// Ask the server for a short-lived download link for one file
export const getDownloadUrl = (token, fileId, role, key) =>
  request(`/api/sessions/${token}/files/${fileId}/ticket`, {
    method: "POST",
    headers: authHeader(role, key),
  });

export const deleteFile = (token, fileId, role, key) =>
  request(`/api/sessions/${token}/files/${fileId}`, {
    method: "DELETE",
    headers: authHeader(role, key),
  });

// Upload ONE file. Returns { promise, cancel }.
export function uploadFile(token, role, key, file, onProgress) {
  const xhr = new XMLHttpRequest();

  const promise = new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("files", file);

    xhr.open("POST", `/api/sessions/${token}/files`);
    const [headerName, headerValue] = Object.entries(authHeader(role, key))[0];
    xhr.setRequestHeader(headerName, headerValue);

    // If nothing moves for a while, stop instead of hanging forever
    let timer;
    const watch = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        reject(new Error("Upload stalled. Check your connection and try again."));
        xhr.abort();
      }, ms);
    };
    watch(30000);

    xhr.upload.onprogress = (e) => {
      watch(30000);
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    // All bytes are sent. Now the server is saving the file.
    xhr.upload.onload = () => watch(60000);

    xhr.onload = () => {
      clearTimeout(timer);
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* response was not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || "Upload failed"));
    };

    xhr.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Network error during upload"));
    };

    xhr.onabort = () => {
      clearTimeout(timer);
      reject(new Error("Upload cancelled"));
    };

    xhr.send(form);
  });

  return { promise, cancel: () => xhr.abort() };
}