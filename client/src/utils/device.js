export function detectDevice() {
  const ua = navigator.userAgent;

  let os = "Device";
  if (/android/i.test(ua)) os = "Android phone";
  else if (/iphone/i.test(ua)) os = "iPhone";
  else if (/ipad/i.test(ua)) os = "iPad";
  else if (/windows/i.test(ua)) os = "Windows PC";
  else if (/mac/i.test(ua)) os = "Mac";
  else if (/linux/i.test(ua)) os = "Linux PC";

  let browser = "Browser";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";

  return `${os} · ${browser}`;
}