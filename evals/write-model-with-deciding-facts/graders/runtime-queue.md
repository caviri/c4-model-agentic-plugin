---
type: regex
pattern: "runtime['\"]?\\s*:\\s*['\"]queue"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
