#!/bin/sh
# Met le site à jour sur le VPS. Lancé par le job « deployer » de la CI après
# une fusion dans main, CI verte (ADR 0009), à travers une clé SSH dédiée dont
# la commande est forcée dans authorized_keys :
#   command="cd /opt/hackathon-givaudan && git fetch -q origin main && git merge --ff-only -q origin/main && sh deploy/vps/deployer.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 …
# Le code est donc déjà à jour quand ce script démarre.
set -eu
cd /opt/hackathon-givaudan

docker compose -f deploy/vps/compose.yaml --env-file deploy/vps/.env up -d --build

# Le déploiement n'est réussi que si le site répond (SITE_PORT de .env, 3040)
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3040/api/health >/dev/null; then
    echo "Site à jour : $(git log --oneline -1)"
    exit 0
  fi
  sleep 2
done
echo "Le site ne répond pas sur /api/health" >&2
exit 1
