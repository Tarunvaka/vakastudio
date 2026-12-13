/**
 * The website's only script (card S07-04, decision D25). Every page reads fully without
 * it; it adds the platform notes, the two forms and the invite page's lookup. It sets no
 * cookie, uses no storage and talks only to Bowt's own API (config.js).
 */

import { apiBase } from "./config.js";
import {
  inviteCodeFromPath,
  MESSAGES,
  platformOf,
  requestBody,
  safePhotoPath,
  validateDeletion,
  validateSupport,
} from "./forms.js";
import { encodeQr, qrSvgPath } from "./qr.js";

const REQUEST_TIMEOUT_MS = 15000;
const root = document.documentElement;
const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints);
root.classList.add("js", `platform-${platform}`);

const api = apiBase(location.hostname);

async function post(route, body) {
  if (api === "") throw new Error("no api");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${api}/v1/public/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    let json = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }
    return { status: response.status, json };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// W04 and W05 forms
// ---------------------------------------------------------------------------

const FORMS = {
  support: {
    route: "support_request",
    validate: validateSupport,
    sent: "Thanks. We'll reply by email.",
    tone: "ok",
    failed: (address) => `Couldn't send that. Email us at ${address}.`,
  },
  deletion: {
    route: "deletion_request",
    validate: validateDeletion,
    sent: "If an account matches, we'll email the next step.",
    // Neutral, never a tick: nothing is confirmed (W05 "Form sent" and "Account not found").
    tone: "neutral",
    // W-019: a visitor without the app has no other way forward, so the error names the address.
    failed: (address) => `Couldn't send that. Try again, or email us at ${address}.`,
  },
};

const SERVER_FIELD_MESSAGES = {
  name: "Check your name.",
  email: MESSAGES.emailInvalid,
  message: "Check your message.",
  username: MESSAGES.usernameInvalid,
};

function showErrors(form, errors) {
  let first = null;
  for (const input of form.querySelectorAll("[data-field]")) {
    const name = input.dataset.field;
    const message = errors[name] ?? "";
    const slot = form.querySelector(`#${input.id}-error`);
    if (slot !== null) slot.textContent = message;
    if (message === "") {
      input.removeAttribute("aria-invalid");
    } else {
      input.setAttribute("aria-invalid", "true");
      first ??= input;
    }
  }
  first?.focus();
  return first === null;
}

function setSending(button, sending) {
  const label = button.querySelector(".label");
  const spinner = button.querySelector(".spinner");
  const fields = button.form?.querySelector("fieldset");
  button.disabled = sending;
  button.setAttribute("aria-busy", sending ? "true" : "false");
  // W04 "Sending": the fields lock while the request is out; what was typed stays.
  if (fields) fields.disabled = sending;
  if (spinner !== null) spinner.hidden = !sending;
  if (label !== null) {
    label.textContent = sending ? "Sending…" : button.dataset.label;
    label.classList.toggle("label-busy", sending);
  }
}

function wireForm(form) {
  const spec = FORMS[form.dataset.form];
  if (spec === undefined) return;
  const status = form.querySelector(".form-status");
  const button = form.querySelector("button[type=submit]");
  const address = document.querySelector("[data-support-email]")?.textContent?.trim() ?? "";
  button.dataset.label = button.querySelector(".label")?.textContent ?? "Send";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    status.textContent = "";
    status.className = "form-status";
    const input = Object.fromEntries(
      [...form.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el.value]),
    );
    const { values, errors } = spec.validate(input);
    if (!showErrors(form, errors)) return;

    setSending(button, true);
    let outcome = "failed";
    try {
      const honeypot = form.querySelector("[name=website]")?.value ?? "";
      const { status: code, json } = await post(spec.route, requestBody(values, honeypot));
      if (code >= 200 && code < 300) {
        outcome = "sent";
      } else if (json?.error?.code === "VALIDATION_FAILED") {
        // The server's own limits (D9) refused a field the page let through. Its field
        // names match the form's; anything else falls through to the error state.
        const fields = Array.isArray(json.error.details?.fields) ? json.error.details.fields : [];
        const named = {};
        for (const problem of fields) {
          const field = problem?.field;
          if (typeof field === "string" && Object.hasOwn(SERVER_FIELD_MESSAGES, field)) {
            named[field] = SERVER_FIELD_MESSAGES[field];
          }
        }
        if (Object.keys(named).length > 0) {
          setSending(button, false);
          showErrors(form, named);
          return;
        }
      }
    } catch {
      outcome = "failed";
    }
    setSending(button, false);
    if (outcome === "sent") {
      form.reset();
      for (const el of form.querySelectorAll(".field, .intro, button[type=submit]")) el.hidden = true;
      status.textContent = spec.sent;
      status.classList.add(spec.tone);
    } else {
      status.textContent = spec.failed(address);
      status.classList.add("fail");
    }
    status.focus();
  });
}

for (const form of document.querySelectorAll("form[data-form]")) wireForm(form);

// ---------------------------------------------------------------------------
// W06 invite landing
// ---------------------------------------------------------------------------

function show(selector, visible) {
  for (const el of document.querySelectorAll(selector)) el.hidden = !visible;
}

function renderQr(target, text) {
  const { path, size } = qrSvgPath(encodeQr(text));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "A code to scan with your iPhone's camera");
  svg.setAttribute("shape-rendering", "crispEdges");
  const rect = document.createElementNS(ns, "rect");
  rect.setAttribute("width", String(size));
  rect.setAttribute("height", String(size));
  rect.setAttribute("fill", "#ffffff");
  const dots = document.createElementNS(ns, "path");
  dots.setAttribute("d", path);
  dots.setAttribute("fill", "#000000");
  svg.append(rect, dots);
  target.replaceChildren(svg);
}

function expired() {
  show("[data-invite=valid]", false);
  show("[data-invite=generic]", false);
  show("[data-invite=expired]", true);
  document.querySelector("main.invite")?.classList.add("is-expired");
  const stamp = document.querySelector("[data-invite-stamp]");
  if (stamp !== null) stamp.textContent = "Expired";
}

async function invitePage() {
  const code = inviteCodeFromPath(location.pathname);
  if (code === null) {
    expired();
    return;
  }
  show("[data-invite=valid]", true);
  show("[data-invite=generic]", false);
  for (const link of document.querySelectorAll("[data-open-app]")) link.href = `bowt://invite/${code}`;
  const qr = document.querySelector("[data-qr]");
  if (qr !== null && platform === "desktop") renderQr(qr, `${location.origin}${location.pathname.replace(/\/$/, "")}`);

  let result;
  try {
    result = await post("invite", { code });
  } catch {
    return; // Offline or no API yet: the invite stays unnamed, never "expired".
  }
  const data = result.json?.ok === true ? result.json.data : null;
  if (data !== null && typeof data?.username === "string") {
    // W06 shows at most the inviter's username and photo (card security 6).
    document.querySelector("[data-inviter]").textContent = `${data.username} invited you to Bowt`;
    // The invite card prints the inviter on its chalk side: initial (or photo) and name.
    const name = document.querySelector("[data-inviter-name]");
    if (name !== null) name.textContent = data.username;
    const disc = document.querySelector("[data-avatar-disc]");
    const initial = document.querySelector("[data-initial]");
    if (disc !== null && initial !== null && data.username !== "") {
      initial.textContent = data.username.charAt(0).toUpperCase();
      disc.classList.remove("unknown");
    }
    document.querySelector("[data-invite-card]")?.setAttribute("aria-label", `An invite to Bowt from ${data.username}`);
    const path = safePhotoPath(data.photo_path);
    const avatar = document.querySelector("[data-avatar]");
    if (path !== null && avatar !== null) {
      // The photo replaces the initial only once it has loaded: a deleted photo or a storage
      // error keeps the initial, never a broken image (W-007).
      avatar.addEventListener("load", () => {
        avatar.alt = `${data.username}'s photo`;
        avatar.hidden = false;
        if (initial !== null) initial.hidden = true;
      }, { once: true });
      avatar.addEventListener("error", () => {
        avatar.hidden = true;
        avatar.removeAttribute("src");
        if (initial !== null) initial.hidden = false;
      }, { once: true });
      avatar.src = `${new URL(api).origin}/storage/v1/object/public/avatars/${path}`;
    }
  } else if (result.json?.error?.code === "INVITE_INVALID") {
    expired();
  }
}

if (document.body.dataset.page === "invite") invitePage();

// ---------------------------------------------------------------------------
// W02, W03 Print button (shown only when this script runs)
// ---------------------------------------------------------------------------

for (const button of document.querySelectorAll("[data-print]")) {
  button.addEventListener("click", () => globalThis.print());
}

// ---------------------------------------------------------------------------
// W01 hero: the scores count up once the plates meet (skipped with reduced motion).
// The page's HTML holds the final numbers, so it reads the same without this.
// ---------------------------------------------------------------------------

const scores = [...document.querySelectorAll("[data-count]")];
if (scores.length > 0 && !globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const targets = scores.map((el) => Number(el.textContent));
  for (const el of scores) el.textContent = "0.0";
  setTimeout(() => {
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 600);
      const eased = 1 - Math.pow(1 - p, 3);
      scores.forEach((el, i) => (el.textContent = (targets[i] * eased).toFixed(1)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, 620);
}
