# Modgeto's virus scanner (Phase 10c, D-062): ClamAV and the worker in one
# container, run as a Vercel Daemon. Build context: workers/scanner/.
FROM node:26-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates clamav-daemon clamav-freshclam \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /var/run/clamav /var/log/clamav \
  && chown -R clamav:clamav /var/run/clamav /var/log/clamav /var/lib/clamav

COPY clamd.conf freshclam.conf /etc/clamav/

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY clamd.ts file-checks.ts worker.ts start.sh ./

# Everything runs as the unprivileged clamav user.
USER clamav
# Signatures in the image, so a new instance can scan straight away.
RUN freshclam --config-file=/etc/clamav/freshclam.conf --foreground --stdout

ENV NODE_ENV=production
CMD ["sh", "/app/start.sh"]
