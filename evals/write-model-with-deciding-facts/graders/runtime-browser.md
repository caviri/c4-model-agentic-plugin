---
type: regex
pattern: "runtime['\"]?\\s*:\\s*['\"]browser"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
