<?php
// One-time server-side installer for the Kaya Security Layer. Runs only from the command line (cron), never from the web.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$root = dirname(__DIR__);
require $root . '/api/lib/core.php';
foreach (['license', 'engine', 'reports', 'schema'] as $l) if (is_file("$root/api/lib/$l.php")) require_once "$root/api/lib/$l.php";
require __DIR__ . '/lib/sec.php';
require __DIR__ . '/lib/install.php';
try {
    if (function_exists('migrate')) migrate();
    sec_tables(); sec_key();
    $r = sec_install();
    $out = ['ok' => true, 'at' => gmdate('c'), 'result' => $r];
} catch (Throwable $e) { $out = ['ok' => false, 'at' => gmdate('c'), 'error' => $e->getMessage()]; }
file_put_contents(dirname((string)cfg('db_path', "$root/data/kaya.sqlite")) . '/sec-install.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo json_encode($out), "\n";
