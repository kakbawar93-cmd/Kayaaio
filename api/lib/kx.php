<?php
/**
 * Kaya Plus (kx) — server extension shared by Kaya POS & ERP 21 AIO, Shova and Kaya Gold.
 *  - Pay with FIB (First Iraqi Bank): QR / code / app-link payment requests, status, cancel, refund, callback
 *  - Customer statement links: read-only, time-limited public statements to send by WhatsApp
 * Secrets (FIB client secret) never leave the server. Every action checks permissions.
 * © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary, all rights reserved.
 */
declare(strict_types=1);

const KX_VERSION = '1.0.0';
const KX_FIB_BASE = ['stage' => 'https://fib-stage.fib.iq', 'prod' => 'https://fib.prod.fib.iq'];

function kx_schema(): void {
    static $done = false; if ($done) return; $done = true;
    if (val("SELECT 1 FROM meta WHERE k='kx_schema_1'")) return;
    q('CREATE TABLE IF NOT EXISTS kx_fib (id VARCHAR(64) PRIMARY KEY, company_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, amount DECIMAL(18,2) NOT NULL, data TEXT, created_at VARCHAR(32) NOT NULL, updated_at VARCHAR(32) NOT NULL)');
    q('CREATE TABLE IF NOT EXISTS kx_links (token_hash VARCHAR(64) PRIMARY KEY, company_id VARCHAR(64) NOT NULL, party_id VARCHAR(64) NOT NULL, expires_at VARCHAR(32) NOT NULL, created_by VARCHAR(64), created_at VARCHAR(32) NOT NULL)');
    ins('meta', ['k' => 'kx_schema_1', 'v' => now()]);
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

/* ------------------------------------------------------------------ FIB ------------------------------------------------------------------ */
function kx_fib_cfg(string $company): array { return kx_meta_get('kx_fib_cfg:' . $company, []) + ['env' => 'stage', 'client_id' => '', 'client_secret' => '', 'cashbox_id' => '', 'enabled' => false]; }
function kx_http(string $method, string $url, array $headers, ?string $body): array {
    if (!function_exists('curl_init')) fail('fib_curl_missing', 500);
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_HTTPHEADER => $headers]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($res === false) fail('fib_network:' . mb_substr($err, 0, 120), 502);
    return [$code, (string)$res];
}
function kx_fib_token(string $company): array {
    $c = kx_fib_cfg($company);
    if ($c['client_id'] === '' || $c['client_secret'] === '') fail('fib_not_configured', 400);
    $base = (string)(cfg('kx_fib_base_' . $c['env'], '') ?: (KX_FIB_BASE[$c['env']] ?? KX_FIB_BASE['stage']));
    $cache = kx_meta_get('kx_fib_tok:' . $company, []);
    if (!empty($cache['t']) && ($cache['exp'] ?? 0) > time() + 30 && ($cache['env'] ?? '') === $c['env'] && ($cache['cid'] ?? '') === $c['client_id']) return [$base, $cache['t']];
    [$code, $res] = kx_http('POST', $base . '/auth/realms/fib-online-shop/protocol/openid-connect/token', ['Content-Type: application/x-www-form-urlencoded'],
        http_build_query(['grant_type' => 'client_credentials', 'client_id' => $c['client_id'], 'client_secret' => $c['client_secret']]));
    $j = json_decode($res, true) ?: [];
    if ($code >= 300 || empty($j['access_token'])) fail('fib_auth_failed:' . $code, 502);
    kx_meta_set('kx_fib_tok:' . $company, ['t' => $j['access_token'], 'exp' => time() + (int)($j['expires_in'] ?? 60), 'env' => $c['env'], 'cid' => $c['client_id']]);
    return [$base, $j['access_token']];
}
function kx_fib_call(string $company, string $method, string $path, ?array $body = null): array {
    [$base, $tok] = kx_fib_token($company);
    $h = ['Authorization: Bearer ' . $tok, 'Accept: application/json', 'X-Application-Type: 3rd-party', 'X-Application-Platform: php'];
    if ($body !== null) $h[] = 'Content-Type: application/json';
    [$code, $res] = kx_http($method, $base . $path, $h, $body === null ? null : json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    if ($code === 401) { q('DELETE FROM meta WHERE k=?', ['kx_fib_tok:' . $company]); }
    if ($code >= 300) { $j = json_decode($res, true); fail('fib_error:' . $code . (is_array($j) && isset($j['errors'][0]['title']) ? ':' . mb_substr((string)$j['errors'][0]['title'], 0, 80) : ''), 502); }
    return json_decode($res, true) ?: [];
}
function kx_fib_row(string $id, ?string $company = null): array {
    $r = $company === null ? one('SELECT * FROM kx_fib WHERE id=?', [$id]) : one('SELECT * FROM kx_fib WHERE id=? AND company_id=?', [$id, $company]);
    if (!$r) fail('fib_payment_not_found', 404);
    $r['data'] = jdec($r['data'], []); $r['amount'] = (float)$r['amount']; return $r;
}
function kx_fib_save(array $r): void { q('UPDATE kx_fib SET status=?, data=?, updated_at=? WHERE id=?', [$r['status'], jd($r['data']), now(), $r['id']]); }
function kx_fib_public(array $r): array {
    $d = $r['data'];
    return ['id' => $r['id'], 'status' => $r['status'], 'amount' => $r['amount'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'],
        'readable_code' => $d['readableCode'] ?? '', 'qr' => $r['status'] === 'UNPAID' ? ($d['qrCode'] ?? '') : '', 'valid_until' => $d['validUntil'] ?? '',
        'personal_link' => $d['personalAppLink'] ?? '', 'business_link' => $d['businessAppLink'] ?? '', 'description' => $d['description'] ?? '',
        'party_id' => $d['party_id'] ?? '', 'party_name' => $d['party_name'] ?? '', 'by' => $d['by'] ?? '', 'paid_at' => $d['paidAt'] ?? '', 'paid_by' => $d['paidBy']['name'] ?? '',
        'declining_reason' => $d['decliningReason'] ?? '', 'doc_id' => $d['doc_id'] ?? '', 'doc_number' => $d['doc_number'] ?? '', 'refunded' => !empty($d['refunded'])];
}
/** ask FIB for the real status (never trust a callback body) */
function kx_fib_refresh(array $r): array {
    if (in_array($r['status'], ['PAID', 'DECLINED', 'REFUNDED'], true) && empty($r['force'])) return $r;
    $s = kx_fib_call($r['company_id'], 'GET', '/protected/v1/payments/' . rawurlencode($r['id']) . '/status');
    $st = strtoupper((string)($s['status'] ?? $r['status']));
    if (in_array($st, ['PAID', 'UNPAID', 'DECLINED', 'REFUNDED', 'REFUND_REQUESTED'], true)) $r['status'] = $st === 'REFUND_REQUESTED' ? 'PAID' : $st;
    foreach (['paidAt', 'paidBy', 'decliningReason', 'declinedAt', 'validUntil'] as $k) if (isset($s[$k])) $r['data'][$k] = $s[$k];
    kx_fib_save($r);
    return $r;
}

/* ------------------------------------------------------------------ public (no login) ------------------------------------------------------------------ */
function kx_public(string $r, array $in): void {
    kx_schema();
    switch ($r) {
        case 'kx_pub_fib_cb': // FIB status callback: { id, status } — re-checked with FIB before anything changes
            $id = (string)($in['id'] ?? $in['paymentId'] ?? ''); if ($id === '') fail('bad_callback');
            $row = one('SELECT company_id FROM kx_fib WHERE id=?', [$id]); if (!$row) out(['ok' => false]);
            Ctx::$company = $row['company_id'];
            try { $p = kx_fib_refresh(kx_fib_row($id)); out(['ok' => true, 'status' => $p['status']]); } catch (Throwable $e) { out(['ok' => false]); }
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
    kx_schema();
    switch ($r) {
        case 'kx_version': out(['version' => KX_VERSION, 'fib' => (bool)kx_fib_cfg(cid())['enabled']]);
        case 'kx_fib_cfg_get':
            need('admin.settings'); $c = kx_fib_cfg(cid());
            out(['env' => $c['env'], 'client_id' => $c['client_id'], 'has_secret' => $c['client_secret'] !== '', 'cashbox_id' => $c['cashbox_id'], 'enabled' => (bool)$c['enabled'],
                'callback' => kx_site() . '/api/index.php?r=kx_pub_fib_cb', 'curl' => function_exists('curl_init')]);
        case 'kx_fib_cfg_save':
            need('admin.settings'); $c = kx_fib_cfg(cid());
            $c['env'] = ($in['env'] ?? '') === 'prod' ? 'prod' : 'stage';
            $c['client_id'] = trim((string)($in['client_id'] ?? $c['client_id']));
            if (trim((string)($in['client_secret'] ?? '')) !== '') $c['client_secret'] = trim((string)$in['client_secret']);
            if (!empty($in['clear_secret'])) $c['client_secret'] = '';
            $box = (string)($in['cashbox_id'] ?? ''); if ($box !== '' && !rec_get($box, 'cashbox')) fail('cashbox_not_found');
            $c['cashbox_id'] = $box; $c['enabled'] = !empty($in['enabled']);
            kx_meta_set('kx_fib_cfg:' . cid(), $c); q('DELETE FROM meta WHERE k=?', ['kx_fib_tok:' . cid()]);
            audit('update', 'kx_fib_cfg', cid(), ['env' => $c['env'], 'client_id' => $c['client_id'], 'enabled' => $c['enabled'], 'cashbox_id' => $box]);
            out(true);
        case 'kx_fib_test':
            need('admin.settings'); kx_fib_token(cid()); out(['ok' => true]);
        case 'kx_fib_create':
            if (!can('pos.sell') && !can('sales.create') && !can('cash.manage')) need('pos.sell');
            if (!kx_fib_cfg(cid())['enabled']) fail('fib_disabled');
            $amt = round((float)($in['amount'] ?? 0)); if ($amt < 250) fail('amount_invalid');
            $desc = mb_substr(trim((string)($in['description'] ?? '')) ?: (settings()['company_display'] ?? 'Kaya'), 0, 50);
            $mins = max(5, min(1440, (int)($in['expires_min'] ?? 30)));
            $body = ['monetaryValue' => ['amount' => number_format($amt, 2, '.', ''), 'currency' => 'IQD'], 'statusCallbackUrl' => kx_site() . '/api/index.php?r=kx_pub_fib_cb',
                'description' => $desc, 'expiresIn' => 'PT' . $mins . 'M', 'refundableFor' => 'P7D'];
            $res = kx_fib_call(cid(), 'POST', '/protected/v1/payments', $body);
            $id = (string)($res['paymentId'] ?? ''); if ($id === '') fail('fib_no_payment_id', 502);
            $party = (string)($in['party_id'] ?? ''); $pr = $party !== '' ? rec_get($party) : null;
            $data = $res + ['description' => $desc, 'by' => Ctx::$user['name'] ?? '', 'user_id' => Ctx::$user['id'] ?? '', 'party_id' => $pr['id'] ?? '', 'party_name' => $pr['name'] ?? '',
                'party_kind' => $pr['_entity'] ?? '', 'ref' => mb_substr((string)($in['ref'] ?? ''), 0, 60), 'auto_receipt' => !empty($in['auto_receipt'])];
            ins('kx_fib', ['id' => $id, 'company_id' => cid(), 'status' => 'UNPAID', 'amount' => $amt, 'data' => jd($data), 'created_at' => now(), 'updated_at' => now()]);
            audit('create', 'kx_fib', $id, ['amount' => $amt, 'party' => $pr['name'] ?? '']);
            out(kx_fib_public(kx_fib_row($id, cid())));
        case 'kx_fib_status':
            $p = kx_fib_row((string)($in['id'] ?? ''), cid());
            try { $p = kx_fib_refresh($p); } catch (ApiError $e) { if (empty($in['quiet'])) throw $e; }
            out(kx_fib_public($p));
        case 'kx_fib_link_doc': // remember which document recorded this payment (once)
            $p = kx_fib_row((string)($in['id'] ?? ''), cid()); if ($p['status'] !== 'PAID') fail('fib_not_paid');
            if (empty($p['data']['doc_id'])) { $p['data']['doc_id'] = (string)($in['doc_id'] ?? ''); $p['data']['doc_number'] = (string)($in['doc_number'] ?? ''); kx_fib_save($p); }
            out(kx_fib_public($p));
        case 'kx_fib_cancel':
            $p = kx_fib_row((string)($in['id'] ?? ''), cid()); if ($p['status'] !== 'UNPAID') fail('fib_not_cancelable');
            kx_fib_call(cid(), 'POST', '/protected/v1/payments/' . rawurlencode($p['id']) . '/cancel');
            $p['status'] = 'DECLINED'; $p['data']['decliningReason'] = 'PAYMENT_CANCELLATION'; kx_fib_save($p); audit('cancel', 'kx_fib', $p['id']);
            out(kx_fib_public($p));
        case 'kx_fib_refund':
            need('sales.void'); $p = kx_fib_row((string)($in['id'] ?? ''), cid()); if ($p['status'] !== 'PAID' || !empty($p['data']['refunded'])) fail('fib_not_refundable');
            kx_fib_call(cid(), 'POST', '/protected/v1/payments/' . rawurlencode($p['id']) . '/refund');
            $p['data']['refunded'] = true; $p['data']['refunded_by'] = Ctx::$user['name'] ?? ''; $p['data']['refunded_at'] = now(); kx_fib_save($p); audit('refund', 'kx_fib', $p['id'], ['amount' => $p['amount']]);
            out(kx_fib_public($p));
        case 'kx_fib_list':
            if (!can('cash.view') && !can('pos.sell') && !can('sales.view')) need('cash.view');
            $lim = max(1, min(500, (int)($in['limit'] ?? 100)));
            $rows = all('SELECT * FROM kx_fib WHERE company_id=? ORDER BY created_at DESC LIMIT ' . $lim, [cid()]);
            out(array_map(function ($r) { $r['data'] = jdec($r['data'], []); $r['amount'] = (float)$r['amount']; $p = kx_fib_public($r); $p['qr'] = ''; return $p; }, $rows));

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
