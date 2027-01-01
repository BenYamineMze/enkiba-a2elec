#!/bin/sh
# Met le site en ligne sur un VPS : web/deploy/deploy.sh utilisateur@serveur reseau_docker
# N'écrit que dans /opt/enkiba. Le Caddy public du serveur se règle à part (voir README).
set -eu
SERVER=${1:?serveur, ex. root@vps.exemple.net}
NETWORK=${2:?réseau Docker du Caddy public, ex. tracker_front}
cd "$(dirname "$0")/.."

npm ci --no-fund --no-audit
npm test
npm run build

ssh "$SERVER" 'mkdir -p /opt/enkiba/site /opt/enkiba/caddy'
# Les fichiers au nom unique d'abord, puis les pages : jamais une page sans ses fichiers
COPYFILE_DISABLE=1 tar -C dist --no-xattrs -cf - assets | ssh "$SERVER" 'tar -C /opt/enkiba/site -xf - --no-same-owner'
COPYFILE_DISABLE=1 tar -C dist --no-xattrs -cf - index.html favicon.svg app | ssh "$SERVER" 'tar -C /opt/enkiba/site -xf - --no-same-owner'
scp -q deploy/Caddyfile "$SERVER:/opt/enkiba/caddy/Caddyfile"
scp -q deploy/compose.yml "$SERVER:/opt/enkiba/compose.yml"
ssh "$SERVER" "cd /opt/enkiba && echo 'PROXY_NETWORK=$NETWORK' > .env && chmod -R a+rX site caddy && docker compose up -d && docker compose restart web"
