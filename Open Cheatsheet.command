#!/bin/bash
# Double-click: serves the app on http://localhost:8765 and opens it.
# In Chrome/Edge click the "Install" icon in the address bar to get it as an offline app.
cd "$(dirname "$0")"
open "http://localhost:8765/" &
python3 -m http.server 8765
