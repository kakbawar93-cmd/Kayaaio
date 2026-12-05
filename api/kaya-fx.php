<?php
/*! Kaya POS & ERP 21.9 — live US dollar market rate for Kurdistan/Iraq (parallel market, IQD per $100).
 * GET api/kaya-fx.php → {"ok":true,"data":{"rate100":167350,"source":"…","at":"…","stale":false}}
 * Cached for 20 minutes in data/fx_live.json, so every user can call it freely; outside sites are asked at most 3×/hour.
 * Public market information only — no login, no database, nothing written except the cache file. */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$dir = dirname(__DIR__) . '/data';
$cache = $dir . '/fx_live.json';
$TTL = 1200;
$MIN = 120000; $MAX = 260000; // sanity range for IQD per $100

function out($d, $ok = true) { echo json_encode($ok ? ['ok' => true, 'data' => $d] : ['ok' => false, 'error' => $d], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function grab($url) {
  if (!function_exists('curl_init')) { $c = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 8, 'header' => "User-Agent: Mozilla/5.0 (KayaPOS; +https://www.kayapc.org)\r\nAccept-Language: en\r\n"]])); return $c ?: ''; }
  $h = curl_init($url);
  curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 KayaPOS', CURLOPT_HTTPHEADER => ['Accept-Language: en']]);
  $b = curl_exec($h); $code = curl_getinfo($h, CURLINFO_HTTP_CODE); curl_close($h);
  return ($b && $code < 400) ? $b : '';
}
$n = fn($s) => (float)str_replace([',', ' '], '', $s);

$old = is_file($cache) ? json_decode((string)@file_get_contents($cache), true) : null;
$force = isset($_GET['force']) && (!$old || time() - (int)($old['ts'] ?? 0) > 120); // a manual refresh, at most every 2 minutes
if ($old && !$force && time() - (int)($old['ts'] ?? 0) < $TTL) { $old['stale'] = false; $old['cached'] = true; unset($old['ts']); out($old); }

$SOURCES = [
  // parallel-market USD→IQD (the rate exchange shops in Erbil / Sulaymaniyah / Baghdad use)
  ['AlanChand', 'https://alanchand.com/en/exchange-rates/usd-iqd', function ($h) use ($n) {
    if (preg_match('~>100 US Dollar</th>\s*<td>([\d,\.]+)\s*Iraqi Dinar~i', $h, $m)) return $n($m[1]);
    if (preg_match('~1 US Dollar\s*=\s*([\d,\.]+)\s*Iraqi Dinar~i', $h, $m)) return $n($m[1]) * 100;
    return 0; }],
  ['AlanChand', 'https://alanchand.com/exchange-rates/usd-iqd', function ($h) use ($n) {
    if (preg_match('~>100 (?:US Dollar|USD)</th>\s*<td>([\d,\.]+)~i', $h, $m)) return $n($m[1]);
    if (preg_match('~1 (?:US Dollar|USD)\s*=\s*([\d,\.]+)\s*(?:Iraqi Dinar|IQD)~i', $h, $m)) return $n($m[1]) * 100;
    return 0; }],
];
$got = null; $errs = [];
foreach ($SOURCES as [$name, $url, $parse]) {
  $h = grab($url);
  if (!$h) { $errs[] = "$name: no answer"; continue; }
  $r = round($parse($h));
  if ($r >= $MIN && $r <= $MAX) { $got = ['rate100' => $r, 'source' => $name, 'url' => $url]; break; }
  $errs[] = "$name: rate not found";
}
if ($got) {
  $prev = $old ? (float)($old['rate100'] ?? 0) : 0;
  $d = $got + ['at' => gmdate('c'), 'prev' => $prev ?: null, 'ts' => time()];
  if (!is_dir($dir)) @mkdir($dir, 0755, true);
  @file_put_contents($cache, json_encode($d), LOCK_EX);
  unset($d['ts']); $d['stale'] = false; out($d);
}
if ($old) { unset($old['ts']); $old['stale'] = true; $old['errors'] = $errs; out($old); }
out('fx_unavailable', false);
