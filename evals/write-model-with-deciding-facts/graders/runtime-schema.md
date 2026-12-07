---
type: regex
pattern: "runtime['\"]?\\s*:\\s*['\"]schema"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
