---
type: regex
pattern: "name['\"]?\\s*:\\s*['\"](RabbitMQ|PostgreSQL)( (server|cluster|broker|database))?['\"]"
flags: i
match: not_contains
target: {source: file, path: communications/architecture-explorer/model.js}
---
