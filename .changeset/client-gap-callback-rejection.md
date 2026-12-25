---
'@modelcontextprotocol/client': patch
---

Report rejected promises from Events `onGap` callbacks through the client’s `onerror` instead of leaving them unhandled. Event delivery remains non-blocking.
