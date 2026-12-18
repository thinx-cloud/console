// Decode-only JWT helper replacing vue-jwt-decode@0.1.0 (F9: no-repository package).
//
// Same semantics: header and payload merged into one object, plain atob (NOT base64url:
// the Cypress session stub forges plain-btoa tokens), JSON.parse throws on a malformed
// segment, so callers wrap it in try/catch as the Vue 2 code does. It never verifies a
// signature (the API does; the console reads claims for UX only) and never logs the token.
export function decode(jwt) {
  if (typeof jwt !== 'string') return null;
  const parts = jwt.split('.');
  if (parts.length < 2) return null;
  return Object.assign({}, JSON.parse(atob(parts[0])), JSON.parse(atob(parts[1])));
}
