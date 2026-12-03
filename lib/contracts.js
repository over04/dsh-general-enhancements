// Generated from TypeScript by npm run build.
export function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function validId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 384;
}
