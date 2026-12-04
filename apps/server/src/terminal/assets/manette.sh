#!/usr/bin/env bash
# Manette de la Machine à Souvenirs : le musée au clavier, dans le terminal.
#
# Ce script ne fait que des requêtes « curl » (GET) vers :
#   __SITE__
# Il n'utilise ni eval ni sudo, et n'écrit aucun fichier.
#
# Le lire avant de le lancer :
#   curl -sL __SITE__/manette.sh
# Le lancer :
#   curl -sL __SITE__/manette.sh | bash
#
# Touches : ↑ ↓ défiler · ← → choisir un lien · Entrée ouvrir
#           b retour · q quitter
# bash 3.2 ou plus (macOS, Linux). Sous Windows : WSL ou Git Bash.

SITE='__SITE__'
ESC=$(printf '\033')
LIGNES=()      # la page affichée, ligne par ligne
LIENS=()       # les adresses citées dans la page (/salle/…, /?roulette…)
HISTORIQUE=()  # les pages précédentes, pour « b »
CHEMIN=/
DECALAGE=0
CHOIX=0
ETAT_TTY=

restaurer() {
  printf '%s[0m%s[?25h%s[?1049l' "$ESC" "$ESC" "$ESC"
  if [[ -n "$ETAT_TTY" ]]; then stty "$ETAT_TTY"; fi
}

# Garde une adresse du musée, les mêmes que celles du site, et rien d'autre.
lien_valide() {
  case "$1" in
    / | /salle/* | '/?roulette' | '/?roulette='*) ;;
    *) return 1 ;;
  esac
  case "$1" in
    *[!a-z0-9/?=-]*) return 1 ;;
  esac
  return 0
}

# Les liens de la page, un par ligne, couleurs retirées :
# - les adresses nues du plan de la rotonde (« /salle/espace » dans une boîte) ;
# - les commandes, sous la forme « curl -sL URL » ; « curl -sLG URL \ » suivie
#   de « -d param » est recollée en URL?param, comme le fait curl -G.
commandes() {
  local propre
  propre=$(printf '%s\n' "$1" | sed "s/$ESC\[[0-9;]*m//g")
  printf '%s\n' "$propre" | grep -v 'curl' | grep -o '/salle/[a-z0-9-]*'
  printf '%s\n' "$propre" |
    sed -e ':a' -e '/\\$/N' -e 's/ *\\\n */ /' -e 'ta' |
    sed 's#curl -sLG \([^ ]*\) -d \([^ ]*\)#curl -sL \1?\2#' |
    grep -o 'curl -sL "\{0,1\}[^ "]*'
}

charger() {
  local texte ligne lien deja vu
  texte=$(curl -sL --max-time 10 "$SITE$1" 2>/dev/null) ||
    texte="Impossible de joindre $SITE$1 (réseau ?)"
  LIGNES=()
  while IFS= read -r ligne; do
    LIGNES[${#LIGNES[@]}]=$ligne
  done <<FIN
$texte
FIN
  LIENS=()
  while IFS= read -r lien; do
    lien=${lien#curl -sL }
    lien=${lien#\"}
    lien=${lien#"$SITE"}
    lien_valide "$lien" || continue
    deja=0
    for vu in "${LIENS[@]}"; do
      if [[ "$vu" = "$lien" ]]; then deja=1; fi
    done
    if [[ "$deja" = 0 ]]; then LIENS[${#LIENS[@]}]=$lien; fi
  done <<FIN
$(commandes "$texte")
FIN
  CHEMIN=$1
  DECALAGE=0
  CHOIX=0
}

# L'animation est un flux : curl l'écrit directement dans le terminal.
jouer_roulette() {
  printf '%s[H%s[2J' "$ESC" "$ESC"
  curl -sL --max-time 10 "$SITE$1"
  printf '\n  Une touche pour revenir…'
  IFS= read -rsn1 _
  printf '%s[?25l' "$ESC"
}

dessiner() {
  local taille hauteur zone i lien
  taille=$(stty size 2>/dev/null)
  hauteur=${taille%% *}
  case "$hauteur" in '' | *[!0-9]*) hauteur=24 ;; esac
  zone=$((hauteur - 2))
  printf '%s[H%s[2J' "$ESC" "$ESC"
  i=$DECALAGE
  while [[ "$i" -lt $((DECALAGE + zone)) ]] && [[ "$i" -lt ${#LIGNES[@]} ]]; do
    printf '%s\n' "${LIGNES[$i]}"
    i=$((i + 1))
  done
  lien=${LIENS[$CHOIX]:-aucun}
  printf '%s[%d;1H%s[7m ← → lien : %-36s Entrée : ouvrir %s[0m\n' \
    "$ESC" $((hauteur - 1)) "$ESC" "$lien" "$ESC"
  printf ' ↑ ↓ défiler · b retour · q quitter · page %s' "$CHEMIN"
}

manette() {
  local touche suite dernier
  ETAT_TTY=$(stty -g)
  trap restaurer EXIT
  trap 'exit 130' INT TERM
  stty -echo -icanon min 1 time 0
  printf '%s[?1049h%s[?25l' "$ESC" "$ESC"
  charger /
  while :; do
    dessiner
    IFS= read -rsn1 touche || break
    if [[ "$touche" = "$ESC" ]]; then
      IFS= read -rsn2 -t 1 suite
      touche=$ESC$suite
    fi
    case "$touche" in
      "$ESC[A" | "${ESC}OA" | k)
        if [[ "$DECALAGE" -gt 0 ]]; then DECALAGE=$((DECALAGE - 1)); fi ;;
      "$ESC[B" | "${ESC}OB" | j | ' ')
        if [[ "$DECALAGE" -lt $((${#LIGNES[@]} - 1)) ]]; then
          DECALAGE=$((DECALAGE + 1))
        fi ;;
      "$ESC[C" | "${ESC}OC" | l)
        if [[ ${#LIENS[@]} -gt 0 ]]; then
          CHOIX=$(((CHOIX + 1) % ${#LIENS[@]}))
        fi ;;
      "$ESC[D" | "${ESC}OD" | h)
        if [[ ${#LIENS[@]} -gt 0 ]]; then
          CHOIX=$(((CHOIX + ${#LIENS[@]} - 1) % ${#LIENS[@]}))
        fi ;;
      '')
        case "${LIENS[$CHOIX]:-}" in
          '') ;;
          '/?roulette'*) jouer_roulette "${LIENS[$CHOIX]}" ;;
          *)
            HISTORIQUE[${#HISTORIQUE[@]}]=$CHEMIN
            charger "${LIENS[$CHOIX]}" ;;
        esac ;;
      b | B)
        if [[ ${#HISTORIQUE[@]} -gt 0 ]]; then
          dernier=$((${#HISTORIQUE[@]} - 1))
          charger "${HISTORIQUE[$dernier]}"
          unset "HISTORIQUE[$dernier]"
        fi ;;
      q | Q) return 0 ;;
    esac
  done
}

# Bloc lu en entier avant de s'exécuter : avec « | bash », le script arrive par
# l'entrée standard, que l'on remplace ensuite par le clavier (/dev/tty).
{
  if ! command -v curl >/dev/null 2>&1; then
    echo "La manette a besoin de curl." >&2
    exit 1
  fi
  if ! { : </dev/tty; } 2>/dev/null; then
    echo "Pas de clavier (/dev/tty) : lancez la manette dans un terminal." >&2
    exit 1
  fi
  exec </dev/tty
  manette
  exit $?
}
