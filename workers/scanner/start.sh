#!/bin/sh
# Starts ClamAV, then the worker (D-062). The image already holds signatures
# from when it was built; they are refreshed here and then kept up to date.
set -e
freshclam --config-file=/etc/clamav/freshclam.conf --quiet \
  || echo "freshclam: keeping the signatures in the image for now"
freshclam --config-file=/etc/clamav/freshclam.conf --daemon --quiet
clamd --config-file=/etc/clamav/clamd.conf
exec node /app/worker.ts
