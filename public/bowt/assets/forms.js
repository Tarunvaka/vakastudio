/**
 * The two web forms' rules (card S07-04, decision D9). The server checks the same limits
 * again in `backend/supabase/functions/_shared/web/web_requests.ts`; these only spare a round
 * trip and give the inline messages of W04 "Validation errors". Lengths count UTF-16 units,
 * as the server's schema does. Pure: no DOM.
 */

export const LIMITS = Object.freeze({
  nameMax: 80,
  emailMin: 3,
  emailMax: 254,
  messageMax: 1000,
});

// Control characters (C0, DEL, C1) are removed before any check, as on the server.
// deno-lint-ignore no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
// deno-lint-ignore no-control-regex
const CONTROL_SINGLE_LINE = /[\u0000-\u001f\u007f-\u009f]/g;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// LLD 44.8: 3 to 20 characters from a-z, 0-9, _ and . (compared in lower case).
const USERNAME = /^[a-z0-9_.]{3,20}$/;

export const MESSAGES = Object.freeze({
  nameMissing: "Enter your name.",
  nameLong: `Keep your name to ${LIMITS.nameMax} characters.`,
  emailInvalid: "Enter an email address like name@example.com.",
  messageMissing: "Write your message.",
  messageLong: `Keep your message to ${LIMITS.messageMax.toLocaleString("en-US")} characters.`,
  usernameInvalid: "Usernames are 3 to 20 letters, numbers, dots or underscores.",
});

/** Trimmed, with control characters removed; a message keeps its line breaks and tabs. */
export function clean(value, multiline = false) {
  const text = typeof value === "string" ? value : "";
  return text.replace(multiline ? CONTROL : CONTROL_SINGLE_LINE, "").trim();
}

function length(text) {
  return text.length;
}

function checkEmail(email, errors) {
  if (length(email) < LIMITS.emailMin || length(email) > LIMITS.emailMax || !EMAIL.test(email)) {
    errors.email = MESSAGES.emailInvalid;
  }
}

function checkUsername(username, errors) {
  if (username !== "" && !USERNAME.test(username.toLowerCase())) {
    errors.username = MESSAGES.usernameInvalid;
  }
}

/** W04: `{ values, errors }`; `errors` is empty when the form may be sent. */
export function validateSupport(input) {
  const values = {
    name: clean(input.name),
    email: clean(input.email),
    message: clean(input.message, true),
    username: clean(input.username),
  };
  const errors = {};
  if (values.name === "") errors.name = MESSAGES.nameMissing;
  else if (length(values.name) > LIMITS.nameMax) errors.name = MESSAGES.nameLong;
  checkEmail(values.email, errors);
  if (values.message === "") errors.message = MESSAGES.messageMissing;
  else if (length(values.message) > LIMITS.messageMax) errors.message = MESSAGES.messageLong;
  checkUsername(values.username, errors);
  return { values, errors };
}

/** W05: `{ values, errors }`. */
export function validateDeletion(input) {
  const values = { email: clean(input.email), username: clean(input.username) };
  const errors = {};
  checkEmail(values.email, errors);
  checkUsername(values.username, errors);
  return { values, errors };
}

/** The request body: optional fields left out when empty; the honeypot is sent as typed. */
export function requestBody(values, honeypot) {
  const body = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== "") body[key] = key === "username" ? value.toLowerCase() : value;
  }
  if (typeof honeypot === "string" && honeypot !== "") body.website = honeypot;
  return body;
}

/** A server-made invite code: 22 base64url characters (LLD 20.4, 44.8). */
export function isInviteCode(text) {
  return typeof text === "string" && /^[A-Za-z0-9_-]{22}$/.test(text);
}

/**
 * The code in an invite page path, `/i/<code>` with an optional trailing slash, or null. The site
 * may live in a folder of another site (`/bowt/i/<code>`, base_path in web/site.config.json).
 */
export function inviteCodeFromPath(pathname) {
  const match = /^(?:\/[a-z0-9-]+)*\/i\/([^/]+)\/?$/.exec(pathname);
  return match !== null && isInviteCode(match[1]) ? match[1] : null;
}

/** An avatar path as the lookup returns it (`<user id>/<uuid>.jpg`, D34), or null. */
export function safePhotoPath(path) {
  const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return typeof path === "string" && new RegExp(`^${uuid}/${uuid}\\.jpg$`).test(path) ? path : null;
}

/** "iphone", "android" or "desktop" from a user agent (iPad counts as an iPhone visitor). */
export function platformOf(userAgent, maxTouchPoints = 0) {
  const ua = typeof userAgent === "string" ? userAgent : "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPod|iPad/.test(ua)) return "ios";
  // iPadOS asks for the desktop site but reports touch points.
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return "ios";
  return "desktop";
}
