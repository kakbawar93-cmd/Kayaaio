<?php
/**
 * Kaya POS & ERP 21 AIO — licence guard
 * © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org
 * Proprietary software. All rights reserved. Unauthorized copying, redistribution,
 * resale, reverse engineering or hosting of this software is strictly prohibited.
 *
 * The API only answers on licensed hosts: *.kayapc.org, local development hosts and the
 * domains KayaPC adds for a customer in config.php → 'license_domains' => ['shop.example.com'].
 */
declare(strict_types=1);

const KAYA_OWNER = 'KayaPC Team · Ibrahim Qandily · www.kayapc.org';

function kaya_licensed_host(): bool {
    $host = strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? '')));
    if ($host === '' || PHP_SAPI === 'cli') return true;
    if (in_array($host, ['localhost', '127.0.0.1', '::1', '[::1]'], true)) return true;
    $roots = array_merge([base64_decode('a2F5YXBjLm9yZw==')], array_map('strtolower', (array)cfg('license_domains', [])));
    foreach ($roots as $r) { $r = ltrim(trim((string)$r), '.*'); if ($r !== '' && ($host === $r || str_ends_with($host, '.' . $r))) return true; }
    return false;
}

function kaya_license_gate(): void {
    header('X-Powered-By: Kaya POS & ERP 21 (c) KayaPC');
    header('X-Kaya-Owner: KayaPC Team - www.kayapc.org');
    if (kaya_licensed_host()) return;
    http_response_code(451);
    echo json_encode(['ok' => false, 'error' => 'unlicensed_copy', 'owner' => KAYA_OWNER,
        'message' => 'This copy of Kaya POS & ERP 21 is not licensed for this domain. Contact KayaPC: www.kayapc.org'], JSON_UNESCAPED_UNICODE);
    exit;
}
