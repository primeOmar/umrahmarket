// JSON.stringify leaves "<" intact, so any string containing "</script" would
// close the tag and run as HTML. The escapes below parse to identical JSON.
export const safeJsonLd = (value) =>
  (JSON.stringify(value) ?? 'null')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
