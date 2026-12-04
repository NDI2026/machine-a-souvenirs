# Vérifie la version terminal d'un site déployé depuis Windows, avec curl.exe
# (dans PowerShell, « curl » désigne Invoke-WebRequest : il faut curl.exe).
#
# Usage :
#   powershell -ExecutionPolicy Bypass -File verifier-curl.ps1 https://SITE
#   powershell -ExecutionPolicy Bypass -File verifier-curl.ps1 https://SITE -Seuil 0.8
#
# Mêmes contrôles que verifier-curl.sh : code HTTP, text/plain, temps < Seuil,
# lignes de 80 colonnes au plus (couleurs retirées). Ticket CURL-12.
# PowerShell 5.1 (Windows 10/11) ou 7+. N'écrit aucun fichier.

param(
  [Parameter(Mandatory = $true)][string]$Site,
  [double]$Seuil = 1.0
)

$ErrorActionPreference = 'Stop'
$Site = $Site.TrimEnd('/')
# Sans cela, PowerShell 5.1 décode la sortie de curl.exe en page de code OEM.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Esc = [char]27
# Toutes les séquences CSI : couleurs, et curseur de l'animation de la roulette.
$Ansi = "$Esc\[[0-9;?]*[A-Za-z]"
$Invariant = [Globalization.CultureInfo]::InvariantCulture
$script:Echecs = 0
$script:Total = 0

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
  Write-Error 'curl.exe est introuvable (Windows 10 1803 ou plus récent requis).'
  exit 2
}

function Lire([string]$Chemin, [string]$Formulaire = '') {
  $poster = if ($Formulaire) { @('-d', $Formulaire) } else { @() }
  $lignes = & curl.exe -sL --max-time 10 @poster -w "`n@@%{http_code} %{time_total} %{content_type}" "$Site$Chemin"
  $meta = ($lignes | Select-Object -Last 1) -replace '^@@', ''
  $corps = @($lignes | Select-Object -SkipLast 1)
  $parties = $meta.Split(' ', 3)
  [pscustomobject]@{
    Corps = $corps
    Code  = $parties[0]
    Temps = [double]::Parse($parties[1], $Invariant)
    Type  = if ($parties.Count -gt 2) { $parties[2] } else { '' }
  }
}

function Verifier([string]$Chemin, [string]$Attendu, [double]$SeuilRoute = $Seuil, [string]$Formulaire = '') {
  $r = Lire $Chemin $Formulaire
  $nom = if ($Formulaire) { "POST $Chemin ($Formulaire)" } else { $Chemin }
  $raisons = @()
  if ($r.Code -ne $Attendu) { $raisons += "HTTP $($r.Code) (attendu $Attendu)" }
  if ($r.Type -notlike 'text/plain*') { $raisons += "type « $($r.Type) »" }
  if ($r.Temps -ge $SeuilRoute) { $raisons += "$($r.Temps) s >= $SeuilRoute s" }
  $max = 0
  foreach ($ligne in $r.Corps) {
    $largeur = ($ligne -replace $Ansi, '').Length
    if ($largeur -gt $max) { $max = $largeur }
  }
  if ($max -gt 80) { $raisons += "ligne de $max colonnes" }

  $script:Total++
  $temps = $r.Temps.ToString('0.000', $Invariant)
  if ($raisons.Count -eq 0) {
    Write-Host ("OK    {0,7} s  {1,3} col  {2}" -f $temps, $max, $nom)
  } else {
    $script:Echecs++
    Write-Host ("ÉCHEC {0,7} s  {1,3} col  {2} : {3}" -f $temps, $max, $nom, ($raisons -join ', ')) -ForegroundColor Red
  }
}

function Cites([string[]]$Texte, [string]$Motif) {
  ($Texte -join "`n" | Select-String -Pattern $Motif -AllMatches).Matches |
    ForEach-Object { $_.Value } | Sort-Object -Unique
}

Write-Host "Site : $Site · seuil : $Seuil s · $((& curl.exe --version)[0])"
Write-Host ''

$accueil = (Lire '/?nocolor').Corps
if ($accueil.Count -eq 0) {
  Write-Error "L'accueil ne répond pas (réseau, DNS ou anti-bot ?)"
  exit 1
}
# Mêmes adresses que le site : les salles du plan, puis chaque œuvre (/salle/<id>?oeuvre=<id>).
$salles = @(Cites $accueil '/salle/[a-z0-9-]+')
$oeuvres = @()
foreach ($salle in $salles) {
  foreach ($oeuvre in @(Cites (Lire "${salle}?nocolor").Corps 'oeuvre=[a-z0-9-]+')) {
    $oeuvres += "${salle}?$oeuvre"
  }
}

foreach ($chemin in @('/', '/?nocolor') + $salles + $oeuvres + @('/manette.sh')) {
  Verifier $chemin '200'
}
# L'animation dure environ 6 s : le jury coupe à 10 s.
Verifier '/?roulette' '200' 8
Verifier '/?roulette=espace' '200' 8
Verifier '/' '200' $Seuil 'pari=espace'
# Répondre à Fortuna : juste, la roulette se lance (≈ 7,5 s en tout) ; fausse, verdict immédiat.
Verifier '/salle/espace' '200' 9 'oeuvre=trou-noir-2019&reponse=a'
Verifier '/salle/espace' '200' 9 'oeuvre=trou-noir-2019&reponse=b'
Verifier '/salle/Espace' '200'
Verifier '/page-qui-n-existe-pas' '404'
Verifier '/salle/espace?oeuvre=inconnue' '404'

Write-Host ''
Write-Host "$($script:Total - $script:Echecs) / $($script:Total) routes conformes."
Write-Host "Vérifiez aussi à l'œil : curl.exe -sL --max-time 10 $Site"
if ($script:Echecs -gt 0) { exit 1 }
