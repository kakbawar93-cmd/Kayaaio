<?php
/**
 * Kaya Plus (kx) — server extension shared by Kaya POS & ERP 21 AIO, Shova and Kaya Gold.
 *  - Electronic payments: FIB (First Iraqi Bank), FastPay (QR vending), ZainCash, QiCard — QR / code / link requests,
 *    live status (always re-checked with the provider), cancel, refund, callbacks; one settings screen for all of them
 *  - Customer statement links: read-only, time-limited public statements to send by WhatsApp
 * Secrets (client secrets, store passwords) never leave the server. Every action checks permissions.
 * © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary, all rights reserved.
 */
declare(strict_types=1);

const KX_VERSION = '1.1.0';

function kx_schema(): void {
    static $done = false; if ($done) return; $done = true;
    if (val("SELECT 1 FROM meta WHERE k='kx_schema_1'")) return;
    q('CREATE TABLE IF NOT EXISTS kx_fib (id VARCHAR(64) PRIMARY KEY, company_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, amount DECIMAL(18,2) NOT NULL, data TEXT, created_at VARCHAR(32) NOT NULL, updated_at VARCHAR(32) NOT NULL)');
    q('CREATE TABLE IF NOT EXISTS kx_links (token_hash VARCHAR(64) PRIMARY KEY, company_id VARCHAR(64) NOT NULL, party_id VARCHAR(64) NOT NULL, expires_at VARCHAR(32) NOT NULL, created_by VARCHAR(64), created_at VARCHAR(32) NOT NULL)');
    ins('meta', ['k' => 'kx_schema_1', 'v' => now()]);
}
function kx_schema2(): void {
    static $done = false; if ($done) return; $done = true; kx_schema();
    if (val("SELECT 1 FROM meta WHERE k='kx_schema_2'")) return;
    q('CREATE TABLE IF NOT EXISTS kx_pay (id VARCHAR(64) PRIMARY KEY, provider VARCHAR(16) NOT NULL, ext_id VARCHAR(128), company_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, amount DECIMAL(18,2) NOT NULL, data TEXT, created_at VARCHAR(32) NOT NULL, updated_at VARCHAR(32) NOT NULL)');
    foreach (all('SELECT * FROM kx_fib') as $r) { // move Kaya Plus 1.0 FIB rows into the shared table
        if (val('SELECT 1 FROM kx_pay WHERE id=?', [$r['id']])) continue;
        ins('kx_pay', ['id' => $r['id'], 'provider' => 'fib', 'ext_id' => $r['id'], 'company_id' => $r['company_id'], 'status' => $r['status'], 'amount' => $r['amount'], 'data' => $r['data'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at']]);
    }
    foreach (all("SELECT k, v FROM meta WHERE k LIKE 'kx_fib_cfg:%'") as $m) { $co = substr($m['k'], 11); if (val('SELECT 1 FROM meta WHERE k=?', ['kx_pay_cfg:' . $co . ':fib']) === null) ins('meta', ['k' => 'kx_pay_cfg:' . $co . ':fib', 'v' => $m['v']]); }
    ins('meta', ['k' => 'kx_schema_2', 'v' => now()]);
}
function kx_meta_get(string $k, $def = null) { $v = val('SELECT v FROM meta WHERE k=?', [$k]); return $v === null ? $def : jdec((string)$v, $def); }
function kx_meta_set(string $k, $v): void {
    if (val('SELECT 1 FROM meta WHERE k=?', [$k]) !== null) q('UPDATE meta SET v=? WHERE k=?', [jd($v), $k]); else ins('meta', ['k' => $k, 'v' => jd($v)]);
}
function kx_site(): string {
    $https = (($_SERVER['HTTPS'] ?? '') && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = preg_replace('/[^a-z0-9.\-:]/i', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $dir = rtrim(str_replace('\\', '/', dirname(dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')))), '/');
    return ($https ? 'https' : 'http') . '://' . $host . $dir;
}

function kx_http(string $method, string $url, array $headers, ?string $body): array {
    if (!function_exists('curl_init')) fail('pay_curl_missing', 500);
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_HTTPHEADER => $headers, CURLOPT_FOLLOWLOCATION => false]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($res === false) fail('pay_network:' . mb_substr($err, 0, 120), 502);
    return [$code, (string)$res];
}

/* ------------------------------------------------------------------ payment providers ------------------------------------------------------------------ */
const KX_PROVIDERS = [
    'fib' => ['name' => 'FIB · First Iraqi Bank', 'envs' => ['stage' => 'Stage (تاقیکردنەوە)', 'prod' => 'Production (ڕاستەقینە)'], 'fields' => ['client_id' => 'Client ID', 'client_secret' => 'Client Secret'], 'secret' => ['client_secret'], 'min' => 250, 'refund' => true, 'cancel' => true],
    'fastpay' => ['name' => 'FastPay', 'envs' => ['staging' => 'Staging (تاقیکردنەوە)', 'production' => 'Production (ڕاستەقینە)'], 'fields' => ['store_id' => 'Store ID', 'store_password' => 'Store Password'], 'secret' => ['store_password'], 'min' => 1000, 'refund' => true, 'cancel' => false],
    'zaincash' => ['name' => 'ZainCash', 'envs' => ['test' => 'Test (تاقیکردنەوە)', 'live' => 'Live (ڕاستەقینە)'], 'fields' => ['msisdn' => 'Wallet number (MSISDN)', 'merchant_id' => 'Merchant ID', 'secret' => 'Secret'], 'secret' => ['secret'], 'min' => 250, 'refund' => false, 'cancel' => false],
    'qicard' => ['name' => 'QiCard (Visa / Mastercard / Qi)', 'envs' => ['sandbox' => 'Sandbox (تاقیکردنەوە)', 'prod' => 'Production (ڕاستەقینە)'], 'fields' => ['username' => 'Username', 'password' => 'Password', 'terminal_id' => 'Terminal ID', 'base_url' => 'Production API URL'], 'secret' => ['password'], 'min' => 1000, 'refund' => true, 'cancel' => true],
];
function kx_prov(string $p): array { if (!isset(KX_PROVIDERS[$p])) fail('pay_provider_unknown'); return KX_PROVIDERS[$p]; }
function kx_cfg(string $co, string $p): array {
    $def = ['enabled' => false, 'env' => array_key_first(kx_prov($p)['envs']), 'cashbox_id' => ''];
    foreach (kx_prov($p)['fields'] as $f => $_) $def[$f] = '';
    $c = kx_meta_get('kx_pay_cfg:' . $co . ':' . $p, []);
    return (is_array($c) ? $c : []) + $def;
}
function kx_cfg_public(string $co, string $p): array {
    $c = kx_cfg($co, $p); $P = kx_prov($p); $o = ['provider' => $p, 'name' => $P['name'], 'envs' => $P['envs'], 'fields' => $P['fields'], 'secret_fields' => $P['secret'], 'enabled' => (bool)$c['enabled'], 'env' => $c['env'], 'cashbox_id' => $c['cashbox_id'],
        'min' => $P['min'], 'refund' => $P['refund'], 'cancel' => $P['cancel'], 'callback' => kx_site() . '/api/index.php?r=kx_pub_pay_cb&p=' . $p, 'ready' => true, 'tested_at' => $c['tested_at'] ?? ''];
    foreach ($P['fields'] as $f => $_) { if (in_array($f, $P['secret'], true)) $o['has_' . $f] = ($c[$f] ?? '') !== ''; else $o[$f] = $c[$f] ?? ''; if ($f !== 'base_url' && ($c[$f] ?? '') === '') $o['ready'] = false; }
    if ($p === 'qicard' && $c['env'] === 'prod' && ($c['base_url'] ?? '') === '') $o['ready'] = false;
    return $o;
}
function kx_jwt(array $payload, string $secret): string {
    $b = fn(string $s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    $h = $b(json_encode(['alg' => 'HS256', 'typ' => 'JWT'])); $pl = $b(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    return "$h.$pl." . $b(hash_hmac('sha256', "$h.$pl", $secret, true));
}
function kx_jwt_payload(string $jwt): array { $p = explode('.', $jwt); if (count($p) < 2) return []; return json_decode((string)base64_decode(strtr($p[1], '-_', '+/')), true) ?: []; }
function kx_new_id(): string { return 'KX' . strtoupper(bin2hex(random_bytes(11))); } // 24 alphanumeric chars: valid order id for every provider

/* ---------- FIB ---------- */
function kx_fib_base(array $c): string { return (string)(cfg('kx_fib_base_' . $c['env'], '') ?: ($c['env'] === 'prod' ? 'https://fib.prod.fib.iq' : 'https://fib-stage.fib.iq')); }
function kx_fib_token(string $co, array $c): string {
    if ($c['client_id'] === '' || $c['client_secret'] === '') fail('pay_not_configured');
    $k = 'kx_tok:' . $co . ':fib'; $cache = kx_meta_get($k, []);
    if (!empty($cache['t']) && ($cache['exp'] ?? 0) > time() + 30 && ($cache['sig'] ?? '') === md5($c['env'] . $c['client_id'] . $c['client_secret'])) return $cache['t'];
    [$code, $res] = kx_http('POST', kx_fib_base($c) . '/auth/realms/fib-online-shop/protocol/openid-connect/token', ['Content-Type: application/x-www-form-urlencoded'],
        http_build_query(['grant_type' => 'client_credentials', 'client_id' => $c['client_id'], 'client_secret' => $c['client_secret']]));
    $j = json_decode($res, true) ?: [];
    if ($code >= 300 || empty($j['access_token'])) fail('pay_auth_failed:' . $code, 502);
    kx_meta_set($k, ['t' => $j['access_token'], 'exp' => time() + (int)($j['expires_in'] ?? 60), 'sig' => md5($c['env'] . $c['client_id'] . $c['client_secret'])]);
    return $j['access_token'];
}
function kx_fib_call(string $co, array $c, string $method, string $path, ?array $body = null): array {
    $tok = kx_fib_token($co, $c);
    $h = ['Authorization: Bearer ' . $tok, 'Accept: application/json', 'X-Application-Type: 3rd-party', 'X-Application-Platform: php'];
    if ($body !== null) $h[] = 'Content-Type: application/json';
    [$code, $res] = kx_http($method, kx_fib_base($c) . $path, $h, $body === null ? null : json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    if ($code === 401) q('DELETE FROM meta WHERE k=?', ['kx_tok:' . $co . ':fib']);
    if ($code >= 300) { $j = json_decode($res, true); fail('pay_error:' . $code . (is_array($j) && isset($j['errors'][0]['title']) ? ':' . mb_substr((string)$j['errors'][0]['title'], 0, 80) : ''), 502); }
    return json_decode($res, true) ?: [];
}
/* ---------- FastPay (QR vending) ---------- */
function kx_fp_call(array $c, string $path, array $body): array {
    if ($c['store_id'] === '' || $c['store_password'] === '') fail('pay_not_configured');
    $base = (string)(cfg('kx_fastpay_base_' . $c['env'], '') ?: ($c['env'] === 'production' ? 'https://qr.fast-pay.iq' : 'https://staging-qr.fast-pay.iq'));
    [$code, $res] = kx_http('POST', $base . $path, ['Content-Type: application/json', 'Accept: application/json'], json_encode(['storeId' => $c['store_id'], 'storePassword' => $c['store_password']] + $body, JSON_UNESCAPED_SLASHES));
    $j = json_decode($res, true) ?: []; $jc = (int)($j['code'] ?? $code);
    if ($code >= 300 || $jc !== 200) fail('pay_error:' . $jc . (!empty($j['messages']) ? ':' . mb_substr(implode(' ', array_map('strval', (array)$j['messages'])), 0, 100) : ''), 502);
    return (array)($j['data'] ?? []);
}
/* ---------- ZainCash (merchant API v1, JWT) ---------- */
function kx_zc_base(array $c): string { return (string)(cfg('kx_zaincash_base_' . $c['env'], '') ?: ($c['env'] === 'live' ? 'https://api.zaincash.iq' : 'https://test.zaincash.iq')); }
function kx_zc_call(array $c, string $path, array $claims): array {
    if ($c['msisdn'] === '' || $c['merchant_id'] === '' || $c['secret'] === '') fail('pay_not_configured');
    $tok = kx_jwt($claims + ['iat' => time(), 'exp' => time() + 4 * 3600], $c['secret']);
    [$code, $res] = kx_http('POST', kx_zc_base($c) . $path, ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json'], http_build_query(['token' => $tok, 'merchantId' => $c['merchant_id'], 'lang' => 'ar']));
    $j = json_decode($res, true);
    if ($code >= 300 || !is_array($j)) fail('pay_error:' . $code, 502);
    if (!empty($j['err'])) fail('pay_error:' . mb_substr((string)($j['err']['msg'] ?? json_encode($j['err'])), 0, 100), 502);
    return $j;
}
/* ---------- QiCard (payment gateway, hosted card form) ---------- */
function kx_qi_call(array $c, string $method, string $path, ?array $body = null): array {
    if ($c['username'] === '' || $c['password'] === '' || $c['terminal_id'] === '') fail('pay_not_configured');
    $base = rtrim((string)(cfg('kx_qicard_base_' . $c['env'], '') ?: ($c['env'] === 'prod' ? $c['base_url'] : 'https://uat-sandbox-3ds-api.qi.iq/api/v1')), '/');
    if ($base === '') fail('pay_not_configured');
    $h = ['Authorization: Basic ' . base64_encode($c['username'] . ':' . $c['password']), 'X-Terminal-Id: ' . $c['terminal_id'], 'Accept: application/json'];
    if ($body !== null) $h[] = 'Content-Type: application/json';
    [$code, $res] = kx_http($method, $base . $path, $h, $body === null ? null : json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $j = json_decode($res, true) ?: [];
    if ($code === 401 || $code === 403) fail('pay_auth_failed:' . $code, 502);
    if ($code >= 300) fail('pay_error:' . $code . (isset($j['error']['message']) ? ':' . mb_substr((string)$j['error']['message'], 0, 100) : ''), 502);
    return $j;
}

/** create a payment with the provider; returns [ext_id, display data] */
function kx_pay_open(string $co, string $p, array $c, string $id, float $amt, string $desc, int $mins): array {
    $cb = kx_site() . '/api/index.php?r=kx_pub_pay_cb&p=' . $p . '&ref=' . $id; $done = kx_site() . '/pay-done.html';
    switch ($p) {
        case 'fib':
            $r = kx_fib_call($co, $c, 'POST', '/protected/v1/payments', ['monetaryValue' => ['amount' => number_format($amt, 2, '.', ''), 'currency' => 'IQD'], 'statusCallbackUrl' => $cb, 'description' => $desc, 'expiresIn' => 'PT' . $mins . 'M', 'refundableFor' => 'P7D']);
            if (empty($r['paymentId'])) fail('pay_error:no_id', 502);
            return [(string)$r['paymentId'], ['qr_img' => $r['qrCode'] ?? '', 'code' => $r['readableCode'] ?? '', 'valid_until' => $r['validUntil'] ?? '', 'app_link' => $r['personalAppLink'] ?? '', 'business_link' => $r['businessAppLink'] ?? '']];
        case 'fastpay':
            $r = kx_fp_call($c, '/api/v1/public/vending/qr', ['orderId' => $id, 'billAmount' => (int)round($amt), 'currency' => 'IQD']);
            return [$id, ['qr_text' => $r['qrText'] ?? '', 'qr_img' => $r['qrUrl'] ?? '', 'code' => $id, 'valid_until' => gmdate('c', time() + 15 * 60)]];
        case 'zaincash':
            $r = kx_zc_call($c, '/transaction/init', ['amount' => (int)round($amt), 'serviceType' => $desc, 'msisdn' => $c['msisdn'], 'orderId' => $id, 'redirectUrl' => $done]);
            if (empty($r['id'])) fail('pay_error:no_id', 502);
            return [(string)$r['id'], ['pay_url' => kx_zc_base($c) . '/transaction/pay?id=' . rawurlencode((string)$r['id']), 'code' => (string)$r['id'], 'valid_until' => gmdate('c', time() + 4 * 3600)]];
        case 'qicard':
            $r = kx_qi_call($c, 'POST', '/payment', ['requestId' => $id, 'amount' => round($amt, 2), 'currency' => 'IQD', 'locale' => 'ar_IQ', 'finishPaymentUrl' => $done, 'notificationUrl' => $cb, 'additionalInfo' => ['description' => $desc]]);
            if (empty($r['paymentId'])) fail('pay_error:no_id', 502);
            return [(string)$r['paymentId'], ['pay_url' => $r['formUrl'] ?? '', 'code' => mb_substr((string)$r['paymentId'], 0, 8), 'valid_until' => gmdate('c', time() + 30 * 60)]];
    }
    fail('pay_provider_unknown');
}
/** ask the provider for the real status; returns [status, extra data] — never trusts a callback body */
function kx_pay_check(string $co, string $p, array $c, array $row): array {
    switch ($p) {
        case 'fib':
            $s = kx_fib_call($co, $c, 'GET', '/protected/v1/payments/' . rawurlencode($row['ext_id']) . '/status');
            $st = strtoupper((string)($s['status'] ?? 'UNPAID')); $st = $st === 'REFUND_REQUESTED' ? 'PAID' : $st;
            return [in_array($st, ['PAID', 'UNPAID', 'DECLINED', 'REFUNDED'], true) ? $st : 'UNPAID', ['paid_at' => $s['paidAt'] ?? null, 'paid_by' => $s['paidBy']['name'] ?? null, 'declining_reason' => $s['decliningReason'] ?? null]];
        case 'fastpay':
            $s = kx_fp_call($c, '/api/v1/public/vending/status', ['orderId' => $row['ext_id']]);
            $st = strtoupper((string)($s['payment_status'] ?? 'UNPAID')); $paid = $st === 'PAID' || $st === 'SUCCESS';
            if ($paid && empty($row['data']['validated'])) { try { kx_fp_call($c, '/api/v1/public/vending/validate', ['orderId' => $row['ext_id']]); } catch (Throwable $e) {} }
            $clean = fn($v) => ($v === null || $v === '' || $v === 'N/A') ? null : $v;
            return [$paid ? 'PAID' : (in_array($st, ['FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED', 'REJECTED'], true) ? 'DECLINED' : 'UNPAID'),
                ['paid_at' => $clean($s['received_at'] ?? null), 'paid_by' => $clean($s['customer_name'] ?? null), 'payer_phone' => $clean($s['customer_mobile_number'] ?? null), 'txn' => $clean($s['transaction_id'] ?? null), 'validated' => $paid ? true : null]];
        case 'zaincash':
            $s = kx_zc_call($c, '/transaction/get', ['id' => $row['ext_id'], 'msisdn' => $c['msisdn']]);
            $st = strtolower((string)($s['status'] ?? 'pending'));
            return [in_array($st, ['success', 'completed'], true) ? 'PAID' : (in_array($st, ['failed', 'cancel', 'canceled', 'cancelled', 'expired'], true) ? 'DECLINED' : 'UNPAID'),
                ['paid_by' => $s['from'] ?? null, 'paid_at' => in_array($st, ['success', 'completed'], true) ? gmdate('c') : null, 'declining_reason' => in_array($st, ['failed', 'cancel', 'canceled', 'cancelled', 'expired'], true) ? strtoupper($st) : null]];
        case 'qicard':
            $s = kx_qi_call($c, 'GET', '/payment/' . rawurlencode($row['ext_id']) . '/status');
            $st = strtoupper((string)($s['status'] ?? 'CREATED'));
            return [$st === 'SUCCESS' ? 'PAID' : (in_array($st, ['FAILED', 'AUTHENTICATION_FAILED', 'ERROR', 'EXPIRED', 'CANCELED', 'CANCELLED', 'DECLINED'], true) ? 'DECLINED' : 'UNPAID'),
                ['paid_by' => $s['details']['maskedPan'] ?? null, 'paid_at' => $st === 'SUCCESS' ? gmdate('c') : null, 'declining_reason' => $st === 'SUCCESS' ? null : $st]];
    }
    fail('pay_provider_unknown');
}
function kx_row(string $id, ?string $co = null): array {
    $r = $co === null ? one('SELECT * FROM kx_pay WHERE id=?', [$id]) : one('SELECT * FROM kx_pay WHERE id=? AND company_id=?', [$id, $co]);
    if (!$r) fail('pay_not_found', 404);
    $r['data'] = jdec($r['data'], []); $r['amount'] = (float)$r['amount']; return $r;
}
function kx_row_save(array $r): void { q('UPDATE kx_pay SET status=?, data=?, updated_at=? WHERE id=?', [$r['status'], jd($r['data']), now(), $r['id']]); }
function kx_refresh(array $r): array {
    if (in_array($r['status'], ['PAID', 'DECLINED', 'REFUNDED'], true)) return $r;
    [$st, $extra] = kx_pay_check($r['company_id'], $r['provider'], kx_cfg($r['company_id'], $r['provider']), $r);
    // fallback for older FIB rows whose display fields used FIB names
    $r['status'] = $st; foreach ($extra as $k => $v) if ($v !== null) $r['data'][$k] = $v;
    kx_row_save($r); return $r;
}
function kx_public_row(array $r): array {
    $d = $r['data'];
    return ['id' => $r['id'], 'provider' => $r['provider'], 'provider_name' => KX_PROVIDERS[$r['provider']]['name'] ?? $r['provider'], 'status' => $r['status'], 'amount' => $r['amount'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'],
        'code' => $d['code'] ?? ($d['readableCode'] ?? ''), 'qr_img' => $r['status'] === 'UNPAID' ? ($d['qr_img'] ?? ($d['qrCode'] ?? '')) : '', 'qr_text' => $r['status'] === 'UNPAID' ? ($d['qr_text'] ?? '') : '',
        'pay_url' => $r['status'] === 'UNPAID' ? ($d['pay_url'] ?? '') : '', 'app_link' => $d['app_link'] ?? ($d['personalAppLink'] ?? ''), 'valid_until' => $d['valid_until'] ?? ($d['validUntil'] ?? ''),
        'description' => $d['description'] ?? '', 'party_id' => $d['party_id'] ?? '', 'party_name' => $d['party_name'] ?? '', 'by' => $d['by'] ?? '',
        'paid_at' => $d['paid_at'] ?? ($d['paidAt'] ?? ''), 'paid_by' => $d['paid_by'] ?? ($d['paidBy']['name'] ?? ''), 'declining_reason' => $d['declining_reason'] ?? ($d['decliningReason'] ?? ''),
        'doc_id' => $d['doc_id'] ?? '', 'doc_number' => $d['doc_number'] ?? '', 'refunded' => !empty($d['refunded']), 'cashbox_id' => kx_cfg($r['company_id'], $r['provider'])['cashbox_id'] ?? ''];
}

/* ------------------------------------------------------------------ public (no login) ------------------------------------------------------------------ */
function kx_public(string $r, array $in): void {
    kx_schema2();
    switch ($r) {
        case 'kx_pub_fib_cb': // Kaya Plus 1.0 callbacks
        case 'kx_pub_pay_cb': // provider status callback — the status is always re-checked with the provider before anything changes
            $ref = (string)($in['ref'] ?? ''); $ext = (string)($in['id'] ?? $in['paymentId'] ?? $in['orderId'] ?? '');
            $row = $ref !== '' ? one('SELECT id, company_id FROM kx_pay WHERE id=?', [$ref]) : ($ext !== '' ? one('SELECT id, company_id FROM kx_pay WHERE ext_id=?', [$ext]) : null);
            if (!$row) out(['ok' => false]);
            Ctx::$company = $row['company_id'];
            try { $p = kx_refresh(kx_row($row['id'])); out(['ok' => true, 'status' => $p['status']]); } catch (Throwable $e) { out(['ok' => false]); }
        case 'kx_pub_stmt': // customer statement link
            $t = (string)($in['t'] ?? ''); if (strlen($t) < 20) fail('link_invalid', 404);
            $l = one('SELECT * FROM kx_links WHERE token_hash=?', [hash('sha256', $t)]);
            if (!$l || $l['expires_at'] < now()) fail('link_expired', 410);
            Ctx::$company = $l['company_id']; Ctx::$perms = ['customers.view'];
            $st = rpt_statement($l['party_id']); $s = settings($l['company_id']); $p = $st['party'];
            $rows = array_slice($st['rows'], -60);
            out(['company' => ['name' => $s['company_display'] ?? '', 'phone' => $s['phone'] ?? '', 'address' => $s['address'] ?? '', 'logo' => $s['logo'] ?? '', 'currency' => $s['base_currency'] ?? 'IQD'],
                'party' => ['name' => $p['name'] ?? '', 'phone' => $p['phone'] ?? ''], 'balance' => $st['balance'], 'expires_at' => $l['expires_at'], 'generated_at' => now(),
                'rows' => array_map(fn($x) => ['date' => $x['date'], 'number' => $x['number'], 'type' => $x['type'], 'memo' => $x['memo'], 'debit' => (float)$x['debit'], 'credit' => (float)$x['credit'], 'balance' => $x['balance']], $rows)]);
    }
}

/* ------------------------------------------------------------------ authenticated ------------------------------------------------------------------ */
function kx_route(string $r, array $in): void {
    kx_schema2();
    // Kaya Plus 1.0 names (FIB only) keep working
    $alias = ['kx_fib_create' => 'kx_pay_create', 'kx_fib_status' => 'kx_pay_status', 'kx_fib_cancel' => 'kx_pay_cancel', 'kx_fib_refund' => 'kx_pay_refund', 'kx_fib_list' => 'kx_pay_list', 'kx_fib_link_doc' => 'kx_pay_link_doc', 'kx_fib_test' => 'kx_pay_test'];
    if (isset($alias[$r])) { $r = $alias[$r]; $in['provider'] = $in['provider'] ?? 'fib'; }
    if ($r === 'kx_fib_cfg_get') { need('admin.settings'); out(kx_cfg_public(cid(), 'fib') + ['client_id' => kx_cfg(cid(), 'fib')['client_id']]); }
    if ($r === 'kx_fib_cfg_save') { $r = 'kx_pay_cfg_save'; $in['provider'] = 'fib'; }
    switch ($r) {
        case 'kx_version':
            $on = []; foreach (KX_PROVIDERS as $p => $_) { $c = kx_cfg(cid(), $p); if ($c['enabled']) $on[] = ['provider' => $p, 'name' => $_['name'], 'min' => $_['min']]; }
            out(['version' => KX_VERSION, 'fib' => in_array('fib', array_column($on, 'provider'), true), 'providers' => $on]);
        case 'kx_pay_cfg_get':
            need('admin.settings'); $o = []; foreach (KX_PROVIDERS as $p => $_) $o[] = kx_cfg_public(cid(), $p);
            out(['providers' => $o, 'curl' => function_exists('curl_init'), 'site' => kx_site()]);
        case 'kx_pay_cfg_save':
            need('admin.settings'); $p = (string)($in['provider'] ?? ''); $P = kx_prov($p); $c = kx_cfg(cid(), $p);
            $env = (string)($in['env'] ?? $c['env']); $c['env'] = isset($P['envs'][$env]) ? $env : array_key_first($P['envs']);
            foreach ($P['fields'] as $f => $_) {
                if (!array_key_exists($f, $in)) continue; $v = trim((string)$in[$f]);
                if (in_array($f, $P['secret'], true)) { if ($v !== '') $c[$f] = $v; } else $c[$f] = mb_substr($v, 0, 300);
            }
            if (!empty($in['clear_secret'])) foreach ($P['secret'] as $f) $c[$f] = '';
            if ($p === 'qicard' && ($c['base_url'] ?? '') !== '' && !preg_match('#^https://#i', $c['base_url'])) fail('pay_url_https');
            $box = (string)($in['cashbox_id'] ?? $c['cashbox_id']); if ($box !== '' && !rec_get($box, 'cashbox')) fail('cashbox_not_found');
            $c['cashbox_id'] = $box; if (array_key_exists('enabled', $in)) $c['enabled'] = !empty($in['enabled']);
            kx_meta_set('kx_pay_cfg:' . cid() . ':' . $p, $c); q('DELETE FROM meta WHERE k=?', ['kx_tok:' . cid() . ':' . $p]);
            $log = ['env' => $c['env'], 'enabled' => $c['enabled'], 'cashbox_id' => $box]; foreach ($P['fields'] as $f => $_) if (!in_array($f, $P['secret'], true)) $log[$f] = $c[$f];
            audit('update', 'kx_pay_cfg', $p, $log);
            out(kx_cfg_public(cid(), $p));
        case 'kx_pay_test':
            need('admin.settings'); $p = (string)($in['provider'] ?? ''); kx_prov($p); $c = kx_cfg(cid(), $p); $msg = 'ok';
            switch ($p) {
                case 'fib': kx_fib_token(cid(), $c); break;
                case 'fastpay': try { kx_fp_call($c, '/api/v1/public/vending/status', ['orderId' => 'KXTEST0000000001']); } catch (ApiError $e) { if (preg_match('/^pay_error:(401|403)/', $e->getMessage())) throw $e; $msg = 'reachable: ' . $e->getMessage(); } break;
                case 'zaincash': // a real (unpaid, expiring) test transaction is the only definite credentials check ZainCash offers
                    $r = kx_zc_call($c, '/transaction/init', ['amount' => 1000, 'serviceType' => 'Kaya connection test', 'msisdn' => $c['msisdn'], 'orderId' => kx_new_id(), 'redirectUrl' => kx_site() . '/pay-done.html']);
                    if (empty($r['id'])) fail('pay_auth_failed:no_id', 502); break;
                case 'qicard': try { kx_qi_call($c, 'GET', '/payment/00000000-0000-0000-0000-000000000000/status'); } catch (ApiError $e) { if (str_starts_with($e->getMessage(), 'pay_auth_failed')) throw $e; $msg = 'reachable: ' . $e->getMessage(); } break;
            }
            $c['tested_at'] = now(); kx_meta_set('kx_pay_cfg:' . cid() . ':' . $p, $c);
            out(['ok' => true, 'message' => $msg]);
        case 'kx_pay_create':
            if (!can('pos.sell') && !can('sales.create') && !can('cash.manage')) need('pos.sell');
            $p = (string)($in['provider'] ?? 'fib'); $P = kx_prov($p); $c = kx_cfg(cid(), $p); if (!$c['enabled']) fail('pay_disabled');
            $amt = round((float)($in['amount'] ?? 0)); if ($amt < $P['min']) fail('amount_invalid:' . $P['min']);
            $desc = mb_substr(trim((string)($in['description'] ?? '')) ?: (settings()['company_display'] ?? 'Kaya'), 0, 50);
            $mins = max(5, min(1440, (int)($in['expires_min'] ?? 30)));
            $id = kx_new_id();
            [$ext, $disp] = kx_pay_open(cid(), $p, $c, $id, $amt, $desc, $mins);
            $party = (string)($in['party_id'] ?? ''); $pr = $party !== '' ? rec_get($party) : null;
            $data = $disp + ['description' => $desc, 'by' => Ctx::$user['name'] ?? '', 'user_id' => Ctx::$user['id'] ?? '', 'party_id' => $pr['id'] ?? '', 'party_name' => $pr['name'] ?? '',
                'party_kind' => $pr['_entity'] ?? '', 'ref' => mb_substr((string)($in['ref'] ?? ''), 0, 60), 'auto_receipt' => !empty($in['auto_receipt'])];
            ins('kx_pay', ['id' => $id, 'provider' => $p, 'ext_id' => $ext, 'company_id' => cid(), 'status' => 'UNPAID', 'amount' => $amt, 'data' => jd($data), 'created_at' => now(), 'updated_at' => now()]);
            audit('create', 'kx_pay', $id, ['provider' => $p, 'amount' => $amt, 'party' => $pr['name'] ?? '']);
            out(kx_public_row(kx_row($id, cid())));
        case 'kx_pay_status':
            $row = kx_row((string)($in['id'] ?? ''), cid());
            try { $row = kx_refresh($row); } catch (ApiError $e) { if (empty($in['quiet'])) throw $e; }
            out(kx_public_row($row));
        case 'kx_pay_link_doc': // remember which document recorded this payment (once)
            $row = kx_row((string)($in['id'] ?? ''), cid()); if ($row['status'] !== 'PAID') fail('pay_not_paid');
            if (empty($row['data']['doc_id'])) { $row['data']['doc_id'] = (string)($in['doc_id'] ?? ''); $row['data']['doc_number'] = (string)($in['doc_number'] ?? ''); kx_row_save($row); }
            out(kx_public_row($row));
        case 'kx_pay_cancel':
            $row = kx_row((string)($in['id'] ?? ''), cid()); if ($row['status'] !== 'UNPAID') fail('pay_not_cancelable');
            $c = kx_cfg(cid(), $row['provider']);
            if ($row['provider'] === 'fib') kx_fib_call(cid(), $c, 'POST', '/protected/v1/payments/' . rawurlencode($row['ext_id']) . '/cancel');
            if ($row['provider'] === 'qicard') { try { kx_qi_call($c, 'POST', '/payment/' . rawurlencode($row['ext_id']) . '/cancel', []); } catch (ApiError $e) {} }
            $row['status'] = 'DECLINED'; $row['data']['declining_reason'] = 'PAYMENT_CANCELLATION'; kx_row_save($row); audit('cancel', 'kx_pay', $row['id']);
            out(kx_public_row($row));
        case 'kx_pay_refund':
            need('sales.void'); $row = kx_row((string)($in['id'] ?? ''), cid());
            if ($row['status'] !== 'PAID' || !empty($row['data']['refunded'])) fail('pay_not_refundable');
            $c = kx_cfg(cid(), $row['provider']);
            switch ($row['provider']) {
                case 'fib': kx_fib_call(cid(), $c, 'POST', '/protected/v1/payments/' . rawurlencode($row['ext_id']) . '/refund'); break;
                case 'qicard': kx_qi_call($c, 'POST', '/payment/' . rawurlencode($row['ext_id']) . '/refund', ['amount' => $row['amount']]); break;
                case 'fastpay':
                    $ph = preg_replace('/\D/', '', (string)($row['data']['payer_phone'] ?? '')); if ($ph === '') fail('pay_refund_no_phone');
                    $ph = '+964' . preg_replace('/^(964|0)/', '', $ph);
                    kx_fp_call($c, '/api/v1/public/payment/refund', ['orderId' => $row['ext_id'], 'msisdn' => $ph, 'amount' => (int)round($row['amount'])]); break;
                default: fail('pay_refund_unsupported');
            }
            $row['data']['refunded'] = true; $row['data']['refunded_by'] = Ctx::$user['name'] ?? ''; $row['data']['refunded_at'] = now(); $row['status'] = 'REFUNDED'; kx_row_save($row);
            audit('refund', 'kx_pay', $row['id'], ['provider' => $row['provider'], 'amount' => $row['amount']]);
            out(kx_public_row($row));
        case 'kx_pay_list':
            if (!can('cash.view') && !can('pos.sell') && !can('sales.view')) need('cash.view');
            $lim = max(1, min(500, (int)($in['limit'] ?? 100))); $prov = (string)($in['provider'] ?? '');
            $rows = $prov !== '' && isset(KX_PROVIDERS[$prov]) ? all('SELECT * FROM kx_pay WHERE company_id=? AND provider=? ORDER BY created_at DESC LIMIT ' . $lim, [cid(), $prov]) : all('SELECT * FROM kx_pay WHERE company_id=? ORDER BY created_at DESC LIMIT ' . $lim, [cid()]);
            out(array_map(function ($r) { $r['data'] = jdec($r['data'], []); $r['amount'] = (float)$r['amount']; $p = kx_public_row($r); $p['qr_img'] = ''; $p['qr_text'] = ''; $p['pay_url'] = ''; return $p; }, $rows));

        /* ---------------- customer statement links ---------------- */
        case 'kx_stmt_link':
            if (!can('customers.view') && !can('suppliers.view')) need('customers.view');
            $p = rec_get((string)($in['party_id'] ?? '')); if (!$p || !in_array($p['_entity'] ?? '', ['customer', 'supplier'], true)) fail('party_not_found');
            $days = max(1, min(90, (int)($in['days'] ?? 30)));
            $t = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
            ins('kx_links', ['token_hash' => hash('sha256', $t), 'company_id' => cid(), 'party_id' => $p['id'], 'expires_at' => gmdate('Y-m-d H:i:s', time() + $days * 86400), 'created_by' => Ctx::$user['id'] ?? '', 'created_at' => now()]);
            audit('create', 'kx_stmt_link', $p['id'], ['days' => $days]);
            out(['url' => kx_site() . '/statement.html#' . $t, 'days' => $days]);
        case 'kx_stmt_revoke':
            if (!can('customers.edit') && !can('suppliers.edit')) need('customers.edit');
            q('DELETE FROM kx_links WHERE company_id=? AND party_id=?', [cid(), (string)($in['party_id'] ?? '')]); audit('delete', 'kx_stmt_link', (string)($in['party_id'] ?? '')); out(true);
    }
}
