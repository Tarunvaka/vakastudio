/**
 * Where the website's two forms and the invite lookup post (decision D9): Bowt's own API.
 * Nothing secret belongs here: no key of any kind, no admin URL (card S07-04 security 4).
 * The public routes need no token.
 *
 * PUBLISHED: stays empty here. scripts/fill-site.ts writes the production functions URL
 * (`api_origin` in web/site.config.json, followed by /functions/v1) into the published copy and
 * pins every page's CSP to that origin (U07). While it is empty, the forms show their error state
 * with the support address, and the invite page shows no name.
 */
const PUBLISHED_API_BASE = "https://kizwpoqjyspudchyryya.supabase.co/functions/v1";

/** The local stack of this worktree (backend/supabase/config.toml, api port). */
const LOCAL_API_BASE = "http://127.0.0.1:55321/functions/v1";

export function apiBase(hostname) {
  return hostname === "127.0.0.1" || hostname === "localhost" ? LOCAL_API_BASE : PUBLISHED_API_BASE;
}
