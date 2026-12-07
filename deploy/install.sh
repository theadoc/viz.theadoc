#!/usr/bin/env bash
# Run as root on the VPS. deploy/deploy.sh uploads a release and calls this to switch to it.
set -euo pipefail

usage="Usage: bash install.sh RELEASE HOST"
release=${1:?$usage}
host=${2:?$usage}
[[ $release =~ ^[0-9]{8}T[0-9]{6}Z$ ]]
[[ $host =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$ ]]
[[ -d /etc/caddy/sites ]] || { echo "Prepare the host with theadoc-infra first." >&2; exit 1; }
[[ -f /srv/viz/releases/$release/index.html ]]

# Switch atomically: requests see either the old or the new release.
ln -sfn "releases/$release" /srv/viz/current.new
mv -T /srv/viz/current.new /srv/viz/current

# Bundled assets carry a content hash in their names, so they never change.
cat >/etc/caddy/sites/viz.caddy <<CADDY
$host {
    encode zstd gzip
    root * /srv/viz/current
    @hashed path /_astro/*
    header @hashed Cache-Control "public, max-age=31536000, immutable"
    file_server
}
CADDY
caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile
systemctl reload caddy

# Keep the live release and the two before it for a quick rollback.
cd /srv/viz/releases
ls -1 | sort -r | tail -n +4 | { grep -vx "$release" || true; } | xargs -r rm -rf
