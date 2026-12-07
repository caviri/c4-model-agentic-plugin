---
type: regex
pattern: "tech['\"]?\\s*:\\s*['\"][^'\"]*(JSON|HTTPS|HTTP|AMQP|JDBC|SQL)"
match: contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
