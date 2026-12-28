# Einmalig je Rechner: Programme installieren, Ordner und Cloudflare-Schlüssel festlegen. Noch einmal starten ändert die Angaben.
param([switch]$Kirche)
$ErrorActionPreference = 'Stop'
$ablage = Join-Path $env:LOCALAPPDATA 'KKH-Ton'; $datei = Join-Path $ablage 'einstellungen.json'; [void][IO.Directory]::CreateDirectory($ablage)
$alt = $null; if (Test-Path -LiteralPath $datei) { $alt = Get-Content -LiteralPath $datei -Raw -Encoding UTF8 | ConvertFrom-Json }
Write-Host ''; Write-Host 'KKH Ton: Einrichten'; Write-Host ''

function Pfade { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
foreach ($p in @(@('ffmpeg', 'Gyan.FFmpeg'), @('rclone', 'Rclone.Rclone'))) {
  Pfade; if (Get-Command $p[0] -CommandType Application -ErrorAction SilentlyContinue) { Write-Host ($p[0] + ' ist da.'); continue }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Write-Host ($p[0] + ' fehlt, und winget gibt es hier nicht. Bitte melden.'); exit 1 }
  Write-Host ($p[0] + ' wird installiert ...'); winget install --id $p[1] -e --source winget --accept-package-agreements --accept-source-agreements
  Pfade; if (-not (Get-Command $p[0] -CommandType Application -ErrorAction SilentlyContinue)) { Write-Host ($p[0] + ' wurde nicht gefunden. Bitte dieses Fenster schließen und "1 Einrichten" noch einmal starten.'); exit 1 }
}

$vorgabe = 'C:\dev\ai\KKH-Ton'; if ($Kirche) { $vorgabe = 'C:\KKH-Ton' }; if ($alt) { $vorgabe = $alt.ordner }
Write-Host ''; $ordner = (Read-Host ('Ordner für die Videos (Enter für ' + $vorgabe + ')')).Trim().Trim('"').TrimEnd('\'); if (-not $ordner) { $ordner = $vorgabe }
if ($ordner -notmatch '^[A-Za-z]:\\.+') { Write-Host 'Bitte einen eigenen Ordner mit Laufwerk angeben, zum Beispiel D:\KKH-Ton.'; exit 1 }
[void][IO.Directory]::CreateDirectory($ordner)

Write-Host ''; Write-Host 'Cloudflare: Schlüssel nur für kkh-eingang. Ohne Schlüssel einfach dreimal Enter drücken, dann bleibt der Ton auf diesem Rechner.'
$konto = ''; $id = ''; $geheim = ''; if ($alt) { $konto = $alt.konto; $id = $alt.schluesselId; $geheim = $alt.geheim; if ($konto) { Write-Host 'Es ist schon ein Schlüssel gespeichert. Enter behält ihn.' } }
$k = (Read-Host 'Account ID').Trim(); $i = (Read-Host 'Access Key ID').Trim(); $s = Read-Host 'Secret Access Key (wird nicht angezeigt)' -AsSecureString
if ($k) { if ($k -match '([0-9a-fA-F]{32})') { $konto = $Matches[1].ToLower() } else { Write-Host 'Die Account ID hat 32 Zeichen (0-9, a-f). Bitte noch einmal.'; exit 1 } }
if ($i) { $id = $i }; if ($s.Length) { $klar = (New-Object Net.NetworkCredential('', $s)).Password.Trim(); $geheim = ConvertTo-SecureString $klar -AsPlainText -Force | ConvertFrom-SecureString } # verschlüsselt, nur dieser Windows-Benutzer kann ihn lesen
if (($konto -or $id -or $geheim) -and -not ($konto -and $id -and $geheim)) { Write-Host 'Es fehlt noch eine der drei Angaben. Bitte noch einmal starten.'; exit 1 }

$e = @{ ordner = $ordner; quelle = 'takeout'; videoTage = 0; mindestMinuten = 20; konto = $konto; schluesselId = $id; geheim = $geheim }
if ($Kirche) { $e.quelle = 'kirche'; $e.videoTage = 28 }
[IO.File]::WriteAllText($datei, (ConvertTo-Json $e), (New-Object Text.UTF8Encoding $false))
Write-Host ''; Write-Host ('Fertig. Jetzt "2 Starten" öffnen und Videos in diesen Ordner legen: ' + $ordner)
