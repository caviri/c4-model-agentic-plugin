---
type: regex
pattern: "classifiedBy['\"]?\\s*:\\s*['\"](human-role|ownership|runs-separately|holds-data|behind-interface)"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
