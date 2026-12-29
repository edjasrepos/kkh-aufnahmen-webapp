# Überwacht einen Ordner: neues Video -> Ton herausziehen -> in "ton" ablegen -> in den Eingang bei Cloudflare laden.
# Dasselbe Skript für Takeout-Videos am eigenen Rechner und für die OBS-Aufnahmen in der Kirche. Plan: docs/PLAN-TON.md
# Läuft mit dem Windows PowerShell 5.1, das in Windows enthalten ist. Eingerichtet wird es mit einrichten.ps1.
param(
  [string]$Einstellungen = '',   # Datei von einrichten.ps1; leer: die übliche Stelle
  [string]$Datei = '',           # nur dieses eine Video, das Original bleibt, wo es ist; zusammen mit -Als (von gottesdienst.js)
  [string]$Als = '',             # Kennung, zum Beispiel ton20230319
  [string]$Zeichen = '',          # von block.js: das ganze Video -Datei hochladen, danach diese kleine Datei als Zeichen, dass es vollständig ist
  [switch]$Nachsehen,            # von block.js: liegt das Video -Als noch im Eingang? Antwort: DA oder FORT
  [switch]$Einmal,               # einmal durchgehen und aufhören
  [int]$RuheSekunden = 120,      # so lange muss eine Datei unverändert sein
  [int]$TaktSekunden = 30
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
if ($Datei) { try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch { } } # gottesdienst.js liest mit
$BUCKET = 'kkh-eingang'; $ENDUNGEN = '.mkv', '.mp4', '.mov', '.m4v', '.webm', '.flv', '.ts'
$TON_TAGE = 14; $MAX_BYTES = 500MB; $MAX_AM_TAG = 20; $NEUER_VERSUCH = 300

if (-not $Einstellungen) { $Einstellungen = Join-Path $env:LOCALAPPDATA 'KKH-Ton\einstellungen.json' }
if (-not (Test-Path -LiteralPath $Einstellungen)) { Write-Host 'Noch nicht eingerichtet. Bitte zuerst "1 Einrichten" starten.'; exit 1 }
$CFG = Get-Content -LiteralPath $Einstellungen -Raw -Encoding UTF8 | ConvertFrom-Json
$ORDNER = $CFG.ordner; # Achtung: PowerShell unterscheidet nicht zwischen groß und klein, $e ist hier immer ein Eintrag der Liste, nie die Einstellungen
$TON = Join-Path $ORDNER 'ton'; $FERTIG = Join-Path $ORDNER 'fertig'; $FEHLER = Join-Path $ORDNER 'fehler'; $KURZ = Join-Path $ORDNER 'kurz'; $PROTOKOLL = Join-Path $ORDNER 'protokoll'
foreach ($o in $ORDNER, $TON, $FERTIG, $FEHLER, $KURZ, $PROTOKOLL) { if (-not (Test-Path -LiteralPath $o)) { [void][IO.Directory]::CreateDirectory($o) } }
$STAND = Join-Path $PROTOKOLL 'stand.json'

function Jetzt { [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }
function Schreibe([string]$text) {
  $z = (Get-Date -Format 'dd.MM.yyyy HH:mm:ss') + '  ' + $text; Write-Host $z
  try { [IO.File]::AppendAllText((Join-Path $PROTOKOLL ((Get-Date -Format 'yyyy-MM') + '.txt')), $z + "`r`n", (New-Object Text.UTF8Encoding $true)) } catch { }
}

# ---------- Hilfsprogramme ----------
function Finde([string]$name) {
  $hier = Join-Path $PSScriptRoot (Join-Path 'programme' ($name + '.exe')); if (Test-Path -LiteralPath $hier) { return $hier }
  $c = @(Get-Command $name -CommandType Application -ErrorAction SilentlyContinue); if ($c.Count) { return $c[0].Path }
  return ''
}
# Gibt { Code, Aus, Fehler } zurück. Eigene Anführungszeichen, weil 5.1 keine ArgumentList kennt; Dateinamen können unter Windows kein " enthalten.
function Starte([string]$programm, [string[]]$argumente, [hashtable]$umgebung = @{}) {
  $i = New-Object Diagnostics.ProcessStartInfo; $i.FileName = $programm; $i.Arguments = (@($argumente | ForEach-Object { '"' + $_ + '"' }) -join ' ')
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true; $i.RedirectStandardInput = $true
  $i.StandardOutputEncoding = [Text.Encoding]::UTF8; $i.StandardErrorEncoding = [Text.Encoding]::UTF8
  foreach ($k in $umgebung.Keys) { $i.EnvironmentVariables[$k] = [string]$umgebung[$k] }
  $p = [Diagnostics.Process]::Start($i); $p.StandardInput.Close(); $f = $p.StandardError.ReadToEndAsync(); $a = $p.StandardOutput.ReadToEnd(); $p.WaitForExit()
  $r = New-Object psobject -Property @{ Code = $p.ExitCode; Aus = $a; Fehler = $f.Result }; $p.Dispose(); return $r
}
$FFMPEG = Finde 'ffmpeg'; $FFPROBE = Finde 'ffprobe'; $RCLONE = Finde 'rclone'
if (-not $FFMPEG -or -not $FFPROBE) { Schreibe 'ffmpeg fehlt. Bitte "1 Einrichten" noch einmal starten.'; exit 1 }

# ---------- Cloudflare ----------
$NETZ = $null
if ($CFG.konto -and $CFG.schluesselId -and $CFG.geheim) {
  if (-not $RCLONE) { Schreibe 'rclone fehlt. Bitte "1 Einrichten" noch einmal starten.'; exit 1 }
  try { $g = (New-Object Net.NetworkCredential('', (ConvertTo-SecureString $CFG.geheim))).Password } catch { Schreibe 'Der Schlüssel lässt sich nicht lesen. Er gilt nur für den Windows-Benutzer, der ihn eingerichtet hat.'; exit 1 }
  $adresse = 'https://' + $CFG.konto + '.eu.r2.cloudflarestorage.com'; if ($CFG.PSObject.Properties['adresse'] -and $CFG.adresse) { $adresse = $CFG.adresse }
  # nur über die Umgebung: steht so in keiner Datei und in keiner Befehlszeile
  $NETZ = @{ RCLONE_CONFIG_KKH_TYPE = 's3'; RCLONE_CONFIG_KKH_PROVIDER = 'Cloudflare'; RCLONE_CONFIG_KKH_REGION = 'auto'; RCLONE_CONFIG_KKH_ENDPOINT = $adresse; RCLONE_CONFIG_KKH_ACCESS_KEY_ID = $CFG.schluesselId; RCLONE_CONFIG_KKH_SECRET_ACCESS_KEY = $g; RCLONE_CONFIG_KKH_NO_CHECK_BUCKET = 'true' }
}
function Rclone([string[]]$argumente) { Starte $RCLONE (@('--config', '', '--retries', '2', '--low-level-retries', '3', '--contimeout', '15s') + $argumente) $NETZ }

# ---------- Stand ----------
# Je Tondatei: quelle (Name beim Hineinlegen), video (Name in "fertig"), bytes des Videos, verschoben, hochgeladen (Zeitpunkt oder 0)
$script:liste = @()
function LiesStand {
  if (-not (Test-Path -LiteralPath $STAND)) { return }
  try { $script:liste = @((Get-Content -LiteralPath $STAND -Raw -Encoding UTF8 | ConvertFrom-Json).dateien | Where-Object { $_ }) }
  catch { Copy-Item -LiteralPath $STAND ($STAND + '.defekt') -Force; Schreibe 'Der gemerkte Stand war beschädigt und wird neu angelegt. Es wird nichts gelöscht.'; $script:liste = @() }
}
function SichereStand {
  $neu = $STAND + '.neu'; [IO.File]::WriteAllText($neu, (ConvertTo-Json @{ dateien = @($script:liste) } -Depth 4), (New-Object Text.UTF8Encoding $false)); [IO.File]::Copy($neu, $STAND, $true); [IO.File]::Delete($neu)
}
function Eintrag([string]$ton, [string]$quelle, [string]$video, [long]$bytes) { New-Object psobject -Property @{ ton = $ton; quelle = $quelle; video = $video; bytes = $bytes; verschoben = $false; hochgeladen = [long]0 } }
# Name ohne Endung, der noch nirgends vorkommt
function FreierName([string]$name) {
  for ($n = 1; ; $n++) {
    $x = $name; if ($n -gt 1) { $x = $name + ' (' + $n + ')' }
    if (Test-Path -LiteralPath (Join-Path $TON ($x + '.m4a'))) { continue }
    if (@($script:liste | Where-Object { $_.ton -eq ($x + '.m4a') }).Count) { continue }
    if (@(Get-ChildItem -LiteralPath $FERTIG -File | Where-Object { $_.BaseName -eq $x }).Count) { continue }
    return $x
  }
}
function Lege([string]$datei, [string]$ordner) { # verschieben, ohne etwas zu überschreiben
  $name = [IO.Path]::GetFileNameWithoutExtension($datei); $endung = [IO.Path]::GetExtension($datei); $ziel = Join-Path $ordner ($name + $endung)
  for ($n = 2; Test-Path -LiteralPath $ziel; $n++) { $ziel = Join-Path $ordner ($name + ' (' + $n + ')' + $endung) }
  [IO.File]::Move($datei, $ziel); return $ziel
}
function Aussortieren([string]$datei, [string]$grund) {
  $ziel = Lege $datei $FEHLER; [IO.File]::WriteAllText($ziel + '.txt', $grund + "`r`n", (New-Object Text.UTF8Encoding $true)); Schreibe ('FEHLER: ' + [IO.Path]::GetFileName($datei) + ': ' + $grund)
}

# ---------- Ist die Datei fertig? ----------
$gesehen = @{}
function Offen([string]$datei) { try { $f = [IO.File]::Open($datei, 'Open', 'Read', 'None'); $f.Dispose(); return $false } catch { return $true } } # OBS und das Kopieren halten sie offen, auch bei angehaltener Aufnahme
function Fertig($d) {
  $merk = [string]$d.Length + '|' + $d.LastWriteTimeUtc.Ticks; $s = $gesehen[$d.FullName]
  if (-not $s -or $s.merk -ne $merk) { $gesehen[$d.FullName] = @{ merk = $merk; seit = (Jetzt) }; if ($RuheSekunden -gt 0) { return $false } }
  return $d.Length -gt 0 -and ((Jetzt) - $gesehen[$d.FullName].seit) -ge $RuheSekunden -and -not (Offen $d.FullName)
}

# ---------- Ton ----------
function Ansehen([string]$datei) { # { Codec, Dauer }; Codec leer: kein Ton oder nicht lesbar
  $r = Starte $FFPROBE @('-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name:format=duration', '-of', 'json', $datei); $codec = ''; $dauer = [double]0
  try { $j = $r.Aus | ConvertFrom-Json; if ($j.PSObject.Properties['streams'] -and @($j.streams).Count) { $codec = [string]@($j.streams)[0].codec_name }
    if ($j.PSObject.Properties['format'] -and $j.format.PSObject.Properties['duration']) { $dauer = [double]::Parse($j.format.duration, [Globalization.CultureInfo]::InvariantCulture) } } catch { }
  return New-Object psobject -Property @{ Codec = $codec; Dauer = $dauer }
}
function Zeit([double]$s) { $t = [TimeSpan]::FromSeconds([Math]::Round($s)); '{0}:{1:00}:{2:00}' -f [Math]::Floor($t.TotalHours), $t.Minutes, $t.Seconds }
# Holt den Ton heraus: { Grund, Dauer }; Grund leer: hat geklappt
function Ziehe([string]$quelle, $v, [string]$teil) {
  if (Test-Path -LiteralPath $teil) { [IO.File]::Delete($teil) }; Schreibe ('Ton wird herausgezogen: ' + [IO.Path]::GetFileName($quelle))
  $wie = @('-c:a', 'copy'); if ($v.Codec -ne 'aac') { $wie = @('-c:a', 'aac', '-b:a', '128k'); Schreibe ('  Ton liegt als ' + $v.Codec + ' vor und wird umgewandelt.') }
  $r = Starte $FFMPEG (@('-v', 'error', '-nostdin', '-y', '-i', $quelle, '-map', '0:a:0', '-vn') + $wie + @('-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'ipod', $teil))
  $a = $null; if (Test-Path -LiteralPath $teil) { $a = Ansehen $teil }; $grund = ''; $dauer = [double]0; if ($a) { $dauer = $a.Dauer }
  if ($r.Code -ne 0 -or -not $a -or -not $a.Codec) { $grund = 'Der Ton ließ sich nicht herausziehen. ' + (@($r.Fehler.Trim() -split "`n")[-1]) }
  elseif ($v.Dauer -gt 0 -and [Math]::Abs($v.Dauer - $a.Dauer) -gt 10) { $grund = 'Video und Ton sind verschieden lang: ' + (Zeit $v.Dauer) + ' und ' + (Zeit $a.Dauer) + '.' }
  if ($grund -and (Test-Path -LiteralPath $teil)) { [IO.File]::Delete($teil) }
  return New-Object psobject -Property @{ Grund = $grund; Dauer = $dauer }
}
function Verarbeite($d) {
  $da = @($script:liste | Where-Object { $_.quelle -eq $d.Name -and $_.bytes -eq $d.Length -and -not $_.verschoben -and $_.video })
  if ($da.Count -and (Test-Path -LiteralPath (Join-Path $TON $da[0].ton))) { [IO.File]::Move($d.FullName, (Join-Path $FERTIG $da[0].video)); $da[0].verschoben = $true; SichereStand; return } # beim letzten Mal kurz vor dem Verschieben unterbrochen
  $v = Ansehen $d.FullName; if (-not $v.Codec) { Aussortieren $d.FullName 'Die Datei enthält keinen Ton oder ist nicht lesbar.'; return }
  $name = FreierName $d.BaseName; $teil = Join-Path $TON ($name + '.teil'); $a = Ziehe $d.FullName $v $teil; if ($a.Grund) { Aussortieren $d.FullName $a.Grund; return }
  if ($a.Dauer -lt $CFG.mindestMinuten * 60) { [IO.File]::Delete($teil); [void](Lege $d.FullName $KURZ); Schreibe ('  Nur ' + (Zeit $a.Dauer) + ' lang, also kein Gottesdienst: nach "kurz" verschoben.'); return }
  $e = Eintrag ($name + '.m4a') $d.Name ($name + $d.Extension) $d.Length; $script:liste += $e; SichereStand
  [IO.File]::Move($teil, (Join-Path $TON $e.ton)); [IO.File]::Move($d.FullName, (Join-Path $FERTIG $e.video)); $e.verschoben = $true; SichereStand
  Schreibe ('  Fertig: ton\' + $e.ton + ', ' + (Zeit $a.Dauer) + ', ' + [Math]::Round((Get-Item -LiteralPath (Join-Path $TON $e.ton)).Length / 1MB) + ' MB')
}

# ---------- Hochladen ----------
$script:pauseBis = 0; $script:grenzeGemeldet = ''
function LadeHoch([string]$nur = '') {
  if (-not $NETZ -or (Jetzt) -lt $script:pauseBis) { return }
  foreach ($t in @(Get-ChildItem -LiteralPath $TON -File | Where-Object { $_.Extension -eq '.m4a' } | Sort-Object LastWriteTimeUtc)) {
    $e = @($script:liste | Where-Object { $_.ton -eq $t.Name }) | Select-Object -First 1; if ($e -and $e.hochgeladen) { continue }
    if ($t.Length -gt $MAX_BYTES) { if (-not $gesehen['gross|' + $t.Name]) { $gesehen['gross|' + $t.Name] = 1; Schreibe ('Zu groß zum Hochladen (über 500 MB): ' + $t.Name) }; continue }
    $heute = @($script:liste | Where-Object { $_.hochgeladen -gt (Jetzt) - 86400 }).Count
    if ($heute -ge $MAX_AM_TAG) { $tag = Get-Date -Format 'yyyy-MM-dd'; if ($script:grenzeGemeldet -ne $tag) { $script:grenzeGemeldet = $tag; Schreibe ($MAX_AM_TAG.ToString() + ' Dateien in 24 Stunden sind die Grenze. Der Rest folgt später von selbst.') }; return }
    if ($nur -and $t.Name -ne $nur) { continue }
    $wohin = $CFG.quelle; if ($t.BaseName -match '^(ton|to[2-9])\d{8}$') { $wohin = 'ton' }; $ziel = 'kkh:' + $BUCKET + '/' + $wohin + '/' + $t.Name; Schreibe ('Wird hochgeladen: ' + $t.Name)
    $r = Rclone @('copyto', $t.FullName, $ziel); $da = -1
    if ($r.Code -eq 0) { $p = Rclone @('lsjson', '--stat', $ziel); if ($p.Code -eq 0) { try { $da = [long]($p.Aus | ConvertFrom-Json).Size } catch { } }; $r = $p }
    if ($da -ne $t.Length) {
      $script:pauseBis = (Jetzt) + $NEUER_VERSUCH; $grund = @($r.Fehler.Trim() -split "`n")[-1]
      if ($r.Fehler -match 'AccessDenied|InvalidAccessKeyId|SignatureDoesNotMatch|Forbidden|Unauthorized') { $grund = 'Cloudflare lehnt den Schlüssel ab. Bitte Account ID und Schlüssel prüfen.' }
      elseif ($r.Fehler -match 'NoSuchBucket') { $grund = 'Den Speicher ' + $BUCKET + ' gibt es dort nicht. Wurde er mit "European Union" angelegt?' }
      Schreibe ('Hochladen hat nicht geklappt, neuer Versuch in 5 Minuten. ' + $grund); $script:fehlgeschlagen = $true; return
    }
    if (-not $e) { $e = Eintrag $t.Name '' '' 0; $script:liste += $e }; $e.hochgeladen = Jetzt; SichereStand; Schreibe '  Vollständig angekommen.'
  }
}

# ---------- Aufräumen: nur, was nachweislich hochgeladen ist ----------
function RaeumeAuf {
  foreach ($e in @($script:liste | Where-Object { $_.hochgeladen })) {
    $alter = ((Jetzt) - $e.hochgeladen) / 86400; $t = Join-Path $TON $e.ton
    if ($alter -gt $TON_TAGE -and (Test-Path -LiteralPath $t)) { [IO.File]::Delete($t); Schreibe ('Nach 14 Tagen gelöscht: ton\' + $e.ton) }
    if ($CFG.videoTage -gt 0 -and $alter -gt $CFG.videoTage -and $e.video -and $e.verschoben) { $v = Join-Path $FERTIG $e.video; if ((Test-Path -LiteralPath $v) -and (Get-Item -LiteralPath $v).Length -eq $e.bytes) { [IO.File]::Delete($v); Schreibe ('Nach ' + $CFG.videoTage + ' Tagen gelöscht: fertig\' + $e.video) } }
  }
}

# Ein einzelnes Video unter fester Kennung: Original nicht bewegen, Ton nach "ton", hochladen. Letzte Zeile für gottesdienst.js: LAENGE Sekunden
function NurDieses {
  if ($Als -notmatch '^(ton|to[2-9])\d{8}$') { Schreibe 'Die Kennung ist ungültig.'; return $false }
  $name = $Als + '.m4a'; $ziel = Join-Path $TON $name
  if (-not (Test-Path -LiteralPath $ziel)) {
    if (-not (Test-Path -LiteralPath $Datei)) { Schreibe ('Nicht gefunden: ' + $Datei); return $false }
    $v = Ansehen $Datei; if (-not $v.Codec) { Schreibe 'FEHLER: Die Datei enthält keinen Ton oder ist nicht lesbar.'; return $false }
    $teil = Join-Path $TON ($Als + '.teil'); $a = Ziehe $Datei $v $teil; if ($a.Grund) { Schreibe ('FEHLER: ' + $a.Grund); return $false }
    $script:liste = @($script:liste | Where-Object { $_.ton -ne $name }); [IO.File]::Move($teil, $ziel); SichereStand
  }
  if (-not $NETZ) { Schreibe 'Kein Cloudflare-Schlüssel eingerichtet, der Ton wurde nicht hochgeladen.'; return $false }
  LadeHoch $name; if (-not @($script:liste | Where-Object { $_.ton -eq $name -and $_.hochgeladen }).Count) { return $false }
  Write-Host ('LAENGE ' + [Math]::Floor((Ansehen $ziel).Dauer)); return $true
}

# Für laptop/block.js: Das Video wird nur gelesen. Letzte Zeile: HOCHGELADEN, DA oder FORT
function LiegtDa([string]$pfad) { $r = Rclone @('lsf', '-R', '--files-only', ('kkh:' + $BUCKET), '--include', ('/' + $pfad)); if ($r.Code -ne 0) { throw ('Cloudflare antwortet nicht. ' + @($r.Fehler.Trim() -split "`n")[-1]) }; return $r.Aus.Trim() -eq $pfad }
function GanzesVideo {
  if ($Als -notmatch '^(ton|to[2-9])\d{8}$') { throw 'Die Kennung ist ungültig.' }; if (-not $NETZ) { throw 'Kein Cloudflare-Schlüssel eingerichtet.' }
  $f = 'video/' + $Als + '.fertig'; if ($Nachsehen) { if (LiegtDa $f) { Write-Host 'DA' } else { Write-Host 'FORT' }; return }
  $g = (Get-Item -LiteralPath $Datei).Length; if ($g -gt 3GB) { throw 'Das Video ist über 3 GB groß.' }; $ziel = 'kkh:' + $BUCKET + '/video/' + $Als + '.webm'
  $r = Rclone @('copyto', $Datei, $ziel); $da_ = -1; if ($r.Code -eq 0) { $r = Rclone @('lsjson', '--stat', $ziel); if ($r.Code -eq 0) { try { $da_ = [long]($r.Aus | ConvertFrom-Json).Size } catch { } } }
  if ($da_ -ne $g) { throw ('Das Hochladen hat nicht geklappt. ' + @($r.Fehler.Trim() -split "`n")[-1]) }
  $r = Rclone @('copyto', '--ignore-times', $Zeichen, ('kkh:' + $BUCKET + '/' + $f)); if ($r.Code -ne 0) { throw ('Das Hochladen hat nicht geklappt. ' + @($r.Fehler.Trim() -split "`n")[-1]) }; Write-Host 'HOCHGELADEN'
}
if ($Nachsehen -or $Zeichen) { try { GanzesVideo; exit 0 } catch { Write-Host ('FEHLER: ' + $_.Exception.Message); exit 2 } }

# ---------- Los ----------
$script:fehlgeschlagen = $false; $sperre = $null
try { $sperre = [IO.File]::Open((Join-Path $PROTOKOLL 'laeuft'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { Write-Host 'Das Skript läuft schon in einem anderen Fenster.'; exit 1 }
try {
  LiesStand; if ($Datei) { if (NurDieses) { exit 0 }; exit 2 }
  Schreibe ('Überwacht wird: ' + $ORDNER); if (-not $NETZ) { Schreibe 'Kein Cloudflare-Schlüssel eingerichtet: Der Ton bleibt in "ton" und wird später nachgeholt.' }
  for (;;) {
    try {
      $videos = @(Get-ChildItem -LiteralPath $ORDNER -File | Where-Object { $ENDUNGEN -contains $_.Extension.ToLower() } | Sort-Object LastWriteTimeUtc); $bereit = @($videos | Where-Object { Fertig $_ })
      # In der Kirche ruht alles, solange OBS aufnimmt: Die Übertragung geht vor
      $aufnahme = $CFG.quelle -eq 'kirche' -and @($videos | Where-Object { Offen $_.FullName }).Count -gt 0
      if (-not $aufnahme) { foreach ($d in $bereit) { try { Verarbeite $d } catch { Schreibe ('Unerwarteter Fehler bei ' + $d.Name + ': ' + $_.Exception.Message); $script:fehlgeschlagen = $true } }; LadeHoch; RaeumeAuf }
    } catch { Schreibe ('Unerwarteter Fehler: ' + $_.Exception.Message); $script:fehlgeschlagen = $true }
    if ($Einmal) { break }; Start-Sleep -Seconds $TaktSekunden
  }
} finally { $sperre.Dispose() }
if ($script:fehlgeschlagen) { exit 2 }
