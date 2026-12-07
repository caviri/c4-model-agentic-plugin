---
type: regex
pattern: "type['\"]?\\s*:\\s*['\"]ext['\"][^}]*DHL|DHL[^}]*type['\"]?\\s*:\\s*['\"]ext['\"]"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
