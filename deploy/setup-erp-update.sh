#!/usr/bin/env bash
# =============================================================================
# Mise en place de erp-update.revaw.fr sur le VPS apps — UNE SEULE FOIS, avec sudo :
#     sudo bash setup-erp-update.sh
# (nginx-erp-update.conf doit être à côté de ce script)
#
# - crée /var/www/erp-update (propriétaire revaw, groupe www-data, comme /var/www/ota),
# - y COPIE le contenu actuel de /var/www/ota/erp (lecture seule : rien n'est modifié
#   dans /var/www/ota, qui appartient au chantier OTA des appareils),
# - active le site nginx et demande le certificat.
#
# Relançable : chaque étape vérifie si elle est déjà faite.
# =============================================================================
set -euo pipefail

DOMAIN="erp-update.revaw.fr"
DIR="/var/www/erp-update"
OLD="/var/www/ota/erp"
OWNER="revaw"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

step() { echo; echo "━━ $*"; }
ok()   { echo "   ✓ $*"; }

[ "$(id -u)" -eq 0 ] || { echo "À lancer avec sudo : sudo bash $0"; exit 1; }
[ -f "$SCRIPT_DIR/nginx-erp-update.conf" ] || { echo "nginx-erp-update.conf introuvable à côté du script."; exit 1; }

step "1. Dossier $DIR"
install -d -m 2775 -o "$OWNER" -g www-data "$DIR"
ok "$DIR (revaw:www-data, 2775)"

step "2. Copie des fichiers actuels depuis $OLD (sans rien y modifier)"
if [ -z "$(ls -A "$DIR")" ]; then
  cp -p "$OLD"/* "$DIR"/
  chown "$OWNER:www-data" "$DIR"/*
  chmod 664 "$DIR"/*
fi
ls -la "$DIR"
( cd "$OLD" && sha256sum -- * ) > /tmp/erp-update.ref
( cd "$DIR" && sha256sum -c --quiet /tmp/erp-update.ref ) && ok "empreintes identiques à $OLD"
rm -f /tmp/erp-update.ref

step "3. nginx ($DOMAIN)"
if [ ! -f "/etc/nginx/sites-available/$DOMAIN" ]; then
  install -m 644 "$SCRIPT_DIR/nginx-erp-update.conf" "/etc/nginx/sites-available/$DOMAIN"
fi
ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
nginx -t -q && systemctl reload nginx
ok "vhost actif"

step "4. Certificat HTTPS"
if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  MY_IP=$(curl -4 -fsS https://api.ipify.org || true)
  DNS_IP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
  [ -n "$DNS_IP" ] && [ "$DNS_IP" = "$MY_IP" ] || { echo "Le DNS de $DOMAIN ne pointe pas ici (DNS : ${DNS_IP:-aucun}, VPS : $MY_IP)."; exit 1; }
  certbot --nginx -d "$DOMAIN" --redirect --non-interactive --agree-tos --keep-until-expiring
fi
ok "https://$DOMAIN/latest.json"
