// Generated from TypeScript by npm run build.

// src/shared/host.ts
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function validId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 384;
}
export {
  object,
  validId
};
