#!/usr/bin/env bash
# Vérifie la version terminal d'un site déployé, comme le jury du défi
# « curl-moi ça » : curl -sL --max-time 10, sans navigateur.
#
# Usage :  apps/server/scripts/verifier-curl.sh https://SITE
#          SEUIL=0.8 apps/server/scripts/verifier-curl.sh https://SITE
#
# Pour chaque route (accueil, plan, salles et œuvres trouvées dans les pages,
# manette, page inconnue), il contrôle :
#   - le code HTTP (200, ou 404 pour la page inconnue) et le type text/plain ;
#   - le temps total de la requête, sous SEUIL secondes (1 s par défaut),
#     et sous 8 s pour l'animation /roulette/live ;
#   - chaque ligne, couleurs retirées : au plus 80 colonnes.
#
# Ticket CURL-12 : lancez-le depuis un autre réseau que le serveur, en partage
# de connexion 4G (le Wi-Fi coupé), puis sous Windows avec verifier-curl.ps1.
# Compatible bash 3.2 (macOS). N'écrit aucun fichier.

set -u
SITE=${1:?"usage : $0 https://SITE"}
SITE=${SITE%/}
SEUIL=${SEUIL:-1.0}
COLONNES=80
ESC=$(printf '\033')
ECHECS=0
TOTAL=0

# ${#ligne} compte des caractères seulement dans une locale UTF-8.
for locale in "${LC_ALL:-}" "${LANG:-}" C.UTF-8 en_US.UTF-8; do
  case "$locale" in *UTF-8* | *utf8*) export LC_ALL=$locale && break ;; esac
done

# $1 chemin, $2 code HTTP attendu, $3 seuil (SEUIL par défaut).
verifier() {
  local seuil=${3:-$SEUIL}
  local reponse corps meta code temps type ligne large max=0 raisons=
  reponse=$(curl -sL --max-time 10 \
    -w "$(printf '\n@@')%{http_code} %{time_total} %{content_type}" \
    "$SITE$1")
  corps=${reponse%$'\n'@@*}
  meta=${reponse##*@@}
  code=${meta%% *}
  temps=${meta#* }
  temps=${temps%% *}
  type=${meta#* * }

  [ "$code" = "$2" ] || raisons="$raisons HTTP $code (attendu $2)"
  case "$type" in text/plain*) ;; *) raisons="$raisons type « $type »" ;; esac
  awk -v t="$temps" -v s="$seuil" 'BEGIN { exit !(t < s) }' ||
    raisons="$raisons ${temps} s ≥ ${seuil} s"

  while IFS= read -r ligne; do
    large=${#ligne}
    [ "$large" -gt "$max" ] && max=$large
  done <<FIN
$(printf '%s\n' "$corps" | sed "s/$ESC\[[0-9;?]*[A-Za-z]//g")
FIN
  [ "$max" -le "$COLONNES" ] || raisons="$raisons ligne de $max colonnes"

  TOTAL=$((TOTAL + 1))
  if [ -z "$raisons" ]; then
    printf 'OK    %6s s  %3s col  %s\n' "$temps" "$max" "$1"
  else
    ECHECS=$((ECHECS + 1))
    printf 'ÉCHEC %6s s  %3s col  %s :%s\n' "$temps" "$max" "$1" "$raisons"
  fi
}

# Chemins des salles et des œuvres cités dans un texte.
chemins_cites() {
  printf '%s\n' "$1" | grep -oE '/(salle|oeuvre)/[a-z0-9-]+' | sort -u
}

if ! command -v curl >/dev/null 2>&1; then
  echo "curl est introuvable." >&2
  exit 2
fi
echo "Site : $SITE · seuil : $SEUIL s · $(curl --version | head -n 1)"
echo

accueil=$(curl -sL --max-time 10 "$SITE/?nocolor")
if [ -z "$accueil" ]; then
  echo "ÉCHEC : l'accueil ne répond pas (réseau, DNS ou anti-bot ?)" >&2
  exit 1
fi
plan=$(curl -sL --max-time 10 "$SITE/plan?nocolor")
salles=$(chemins_cites "$accueil$plan" | grep '^/salle/')
pages_salles=
for salle in $salles; do
  pages_salles="$pages_salles$(curl -sL --max-time 10 "$SITE$salle?nocolor")"
done
oeuvres=$(chemins_cites "$accueil$pages_salles" | grep '^/oeuvre/')

for chemin in / "/?nocolor" /plan $salles $oeuvres /roulette /manette.sh; do
  verifier "$chemin" 200
done
verifier /roulette/live 200 8
verifier /roulette/live/espace 200 8
verifier /page-qui-n-existe-pas 404

echo
echo "$((TOTAL - ECHECS)) / $TOTAL routes conformes."
[ "$ECHECS" -eq 0 ]
