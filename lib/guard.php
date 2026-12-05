<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved.
// Kaya Anti-Copy Guard: blocks scrapers, AI crawlers and automated clients from the API, and throttles abuse.
declare(strict_types=1);

const SEC_BOT_UA = '~(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|Google-Extended|Gemini|CCBot|PerplexityBot|Perplexity-User|Bytespider|Amazonbot|Applebot-Extended|meta-externalagent|FacebookBot|Diffbot|ImagesiftBot|Omgili|cohere-ai|YouBot|AI2Bot|Timpibot|DuckAssistBot|MistralAI|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|python-requests|python-urllib|aiohttp|httpx|Go-http-client|Java/|okhttp|libwww|curl/|Wget|HTTrack|Scrapy|node-fetch|axios/|Apache-HttpClient)~i';

/** Called first thing by api/index.php (patched in by the installer). */
function sec_api_guard(): void {
    header('X-Robots-Tag: noindex, nofollow, noai, noimageai');
    $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    if ($ua === '' || preg_match(SEC_BOT_UA, $ua)) sec_guard_stop(403, 'automated_access_blocked');
    // per-device throttle: 900 API calls a minute is far above any real till (offline sync sends batches)
    $dir = dirname((string)cfg('db_path', __DIR__ . '/../../data/kaya.sqlite')) . '/rl';
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    $f = $dir . '/' . md5((string)($_SERVER['REMOTE_ADDR'] ?? '')) . '-' . intdiv(time(), 60);
    $n = (int)@file_get_contents($f) + 1; @file_put_contents($f, (string)$n, LOCK_EX);
    if ($n > 900) sec_guard_stop(429, 'too_many_requests');
    if (random_int(1, 500) === 1) foreach (glob($dir . '/*') ?: [] as $old) if (@filemtime($old) < time() - 300) @unlink($old); // tidy old counters
}
function sec_guard_stop(int $code, string $err): void {
    http_response_code($code); header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => $err, 'notice' => 'Kaya POS & ERP 21 is proprietary software of KayaPC (www.kayapc.org). Automated copying, scraping or AI reproduction of this software is not permitted.']);
    exit;
}
