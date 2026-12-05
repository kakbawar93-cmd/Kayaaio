<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved.
// Kaya Security Layer for Kaya POS & ERP 21 AIO: social sign-in (Google / Facebook / Apple),
// two-step verification (TOTP), encrypted secrets, device sessions. Loaded by api/index.php and /sec/api.php.
declare(strict_types=1);

const KAYA_SEC_VERSION = '1.3.0';
require_once __DIR__ . '/guard.php';

/* ---------------- storage ---------------- */
function sec_tables(): void {
    static $done = false; if ($done) return; $done = true;
    if (val("SELECT v FROM meta WHERE k='sec:schema'") === '1') return;
    q('CREATE TABLE IF NOT EXISTS sec_identities (id VARCHAR(32) PRIMARY KEY, user_id VARCHAR(64) NOT NULL, provider VARCHAR(16) NOT NULL, sub VARCHAR(191) NOT NULL, email VARCHAR(191), name VARCHAR(191), created_at VARCHAR(32), last_used VARCHAR(32), UNIQUE (provider, sub))');
    q('CREATE TABLE IF NOT EXISTS sec_mfa (user_id VARCHAR(64) PRIMARY KEY, secret TEXT NOT NULL, enabled INT NOT NULL DEFAULT 0, last_step BIGINT NOT NULL DEFAULT 0, backup TEXT, created_at VARCHAR(32))');
    q('CREATE TABLE IF NOT EXISTS sec_tokens (k VARCHAR(80) PRIMARY KEY, v TEXT, exp VARCHAR(32) NOT NULL)');
    ins('meta', ['k' => 'sec:schema', 'v' => '1']);
}
function sec_tok_put(string $k, array $v, int $ttl): void {
    q('DELETE FROM sec_tokens WHERE exp<?', [now()]);
    ins('sec_tokens', ['k' => $k, 'v' => jd($v), 'exp' => gmdate('Y-m-d H:i:s', time() + $ttl)]);
}
/** one-time read: the token is deleted as it is read, so it can never be replayed */
function sec_tok_take(string $k): ?array {
    $r = one('SELECT * FROM sec_tokens WHERE k=?', [$k]);
    if (!$r) return null;
    q('DELETE FROM sec_tokens WHERE k=?', [$k]);
    if ($r['exp'] < now()) return null;
    return jdec($r['v']);
}

/* ---------------- encryption at rest (AES-256-GCM, key file outside the web root data folder) ---------------- */
function sec_key(): string {
    static $k = null; if ($k !== null) return $k;
    $f = dirname((string)cfg('db_path', __DIR__ . '/../../data/kaya.sqlite')) . '/sec.key';
    if (!is_file($f)) { file_put_contents($f, base64_encode(random_bytes(32))); @chmod($f, 0600); }
    $k = base64_decode(trim((string)file_get_contents($f)));
    if (strlen($k) !== 32) fail('sec_key_invalid', 500);
    return $k;
}
function sec_enc(string $plain): string {
    $iv = random_bytes(12); $tag = '';
    $c = openssl_encrypt($plain, 'aes-256-gcm', sec_key(), OPENSSL_RAW_DATA, $iv, $tag);
    return 'v1:' . base64_encode($iv . $tag . $c);
}
function sec_dec(string $box): string {
    if (!str_starts_with($box, 'v1:')) return $box;
    $b = base64_decode(substr($box, 3));
    $p = openssl_decrypt(substr($b, 28), 'aes-256-gcm', sec_key(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    if ($p === false) fail('sec_decrypt_failed', 500);
    return $p;
}

/* ---------------- helpers ---------------- */
function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }
function sec_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? ''); }
function sec_is_owner(): bool { return (Ctx::$user['role_id'] ?? '') === 'owner'; } // the Super Admin
function sec_base(): string {
    $h = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    $base = (string)(sso_cfg()['base_url'] ?? '');
    // never build redirect addresses from an untrusted Host header
    if ($base === '' && preg_match('/^([a-z0-9-]+\.)*kayapc\.org$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/', $h)) $base = (str_starts_with($h, 'localhost') || str_starts_with($h, '127.') ? 'http://' : 'https://') . $h;
    if ($base === '') fail('sec_base_url_missing', 500);
    return rtrim($base, '/');
}
function sec_http(string $method, string $url, array $form = null, array $headers = []): array {
    $body = $form === null ? null : http_build_query($form);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => array_merge(['Accept: application/json', 'User-Agent: KayaPOS-Sec/1.0'], $body !== null ? ['Content-Type: application/x-www-form-urlencoded'] : [], $headers)]);
        if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        $out = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    } else {
        $ctx = stream_context_create(['http' => ['method' => $method, 'timeout' => 12, 'ignore_errors' => true, 'content' => $body ?? '',
            'header' => implode("\r\n", array_merge(['Accept: application/json', 'User-Agent: KayaPOS-Sec/1.0'], $body !== null ? ['Content-Type: application/x-www-form-urlencoded'] : [], $headers))]]);
        $out = @file_get_contents($url, false, $ctx); $code = 0;
        foreach ($http_response_header ?? [] as $h) if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) $code = (int)$m[1];
    }
    $j = json_decode((string)$out, true);
    return [$code, is_array($j) ? $j : []];
}

/* ---------------- provider configuration ---------------- */
const SEC_PROVIDERS = ['google', 'facebook', 'apple'];
const SEC_SECRET_FIELDS = ['client_secret', 'app_secret', 'private_key'];
function sso_cfg(): array {
    static $c = null; if ($c !== null) return $c;
    $stored = jdec(val("SELECT v FROM meta WHERE k='sec:sso'"));
    foreach (SEC_PROVIDERS as $p) foreach (SEC_SECRET_FIELDS as $f) if (!empty($stored[$p][$f])) $stored[$p][$f] = sec_dec((string)$stored[$p][$f]);
    return $c = array_replace_recursive($stored, (array)cfg('sso', [])); // config.php wins
}
function sso_cfg_save(array $in): void {
    $cur = jdec(val("SELECT v FROM meta WHERE k='sec:sso'"));
    $allowed = ['google' => ['disabled', 'client_id', 'client_secret'], 'facebook' => ['disabled', 'app_id', 'app_secret', 'graph_version'],
        'apple' => ['disabled', 'services_id', 'team_id', 'key_id', 'private_key']];
    foreach ($allowed as $p => $fields) foreach ($fields as $f) {
        if (!array_key_exists($f, (array)($in[$p] ?? []))) continue;
        $v = $in[$p][$f];
        if ($f === 'disabled') { $cur[$p][$f] = (bool)$v; unset($cur[$p]['enabled']); continue; }
        $v = trim((string)$v);
        if (in_array($f, SEC_SECRET_FIELDS, true)) { if ($v === '' || str_contains($v, '•')) continue; $v = sec_enc($v); } // blank / masked = keep the saved secret
        $cur[$p][$f] = mb_substr($v, 0, 4000);
    }
    if (array_key_exists('base_url', $in)) { $b = trim((string)$in['base_url']); if ($b === '' || preg_match('#^https://[a-z0-9.-]+$#i', $b)) $cur['base_url'] = $b; }
    $j = jd($cur);
    if (val("SELECT 1 FROM meta WHERE k='sec:sso'")) q("UPDATE meta SET v=? WHERE k='sec:sso'", [$j]); else ins('meta', ['k' => 'sec:sso', 'v' => $j]);
}
function sso_ready(string $p): bool {
    $c = sso_cfg()[$p] ?? [];
    if (!empty($c['disabled'])) return false; // a provider is on as soon as its keys are saved, unless the owner switches it off
    return match ($p) {
        'google' => !empty($c['client_id']) && !empty($c['client_secret']),
        'facebook' => !empty($c['app_id']) && !empty($c['app_secret']),
        'apple' => !empty($c['services_id']) && !empty($c['team_id']) && !empty($c['key_id']) && !empty($c['private_key']),
        default => false,
    };
}
/** what is missing for a provider (no secret values, only yes/no) */
function sso_missing(string $p): array {
    $c = sso_cfg()[$p] ?? []; $need = ['google' => ['client_id', 'client_secret'], 'facebook' => ['app_id', 'app_secret'], 'apple' => ['services_id', 'team_id', 'key_id', 'private_key']][$p] ?? [];
    $m = !empty($c['disabled']) ? ['switched_off'] : [];
    foreach ($need as $f) if (empty($c[$f])) $m[] = $f;
    return $m;
}
function sso_redirect_uri(string $p): string { return sec_base() . '/sec/oauth/' . $p . '.php'; }

/* ---------------- JWT (ID tokens) ---------------- */
function der_len(int $l): string { if ($l < 128) return chr($l); $b = ltrim(pack('N', $l), "\0"); return chr(0x80 | strlen($b)) . $b; }
function der_int(string $b): string { $b = ltrim($b, "\0"); if ($b === '' || ord($b[0]) > 0x7f) $b = "\0" . $b; return "\x02" . der_len(strlen($b)) . $b; }
function jwk_rsa_pem(array $k): string {
    $seq = der_int(b64u_dec($k['n'])) . der_int(b64u_dec($k['e']));
    $rsa = "\x30" . der_len(strlen($seq)) . $seq;
    $bit = "\x03" . der_len(strlen($rsa) + 1) . "\0" . $rsa;
    $alg = "\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00";
    $spki = "\x30" . der_len(strlen($alg . $bit)) . $alg . $bit;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
}
function sec_jwks(string $url, bool $fresh = false): array {
    $mk = 'sec:jwks:' . md5($url);
    $c = jdec(val('SELECT v FROM meta WHERE k=?', [$mk]));
    if (!$fresh && !empty($c['keys']) && ($c['at'] ?? 0) > time() - 3600) return $c['keys'];
    [$code, $j] = sec_http('GET', $url);
    if ($code !== 200 || empty($j['keys'])) { if (!empty($c['keys'])) return $c['keys']; fail('sso_keys_unavailable', 502); }
    $v = jd(['at' => time(), 'keys' => $j['keys']]);
    if (val('SELECT 1 FROM meta WHERE k=?', [$mk])) q('UPDATE meta SET v=? WHERE k=?', [$v, $mk]); else ins('meta', ['k' => $mk, 'v' => $v]);
    return $j['keys'];
}
/** verifies signature (RS256), issuer, audience, expiry and nonce; returns the claims */
function jwt_verify(string $jwt, string $jwksUrl, array $issuers, string $aud, ?string $nonce): array {
    $parts = explode('.', $jwt);
    if (count($parts) !== 3) fail('sso_token_invalid', 401);
    $h = json_decode(b64u_dec($parts[0]), true); $c = json_decode(b64u_dec($parts[1]), true);
    if (!is_array($h) || !is_array($c) || ($h['alg'] ?? '') !== 'RS256') fail('sso_token_invalid', 401);
    $check = function (bool $fresh) use ($h, $parts, $jwksUrl): bool {
        foreach (sec_jwks($jwksUrl, $fresh) as $k) if (($k['kid'] ?? '') === ($h['kid'] ?? null) && ($k['kty'] ?? '') === 'RSA')
            return openssl_verify($parts[0] . '.' . $parts[1], b64u_dec($parts[2]), jwk_rsa_pem($k), OPENSSL_ALGO_SHA256) === 1;
        return false;
    };
    if (!$check(false) && !$check(true)) fail('sso_signature_invalid', 401); // second try with fresh keys (Google rotates them)
    $t = time();
    if (!in_array($c['iss'] ?? '', $issuers, true)) fail('sso_issuer_invalid', 401);
    $auds = (array)($c['aud'] ?? []);
    if (!in_array($aud, $auds, true)) fail('sso_audience_invalid', 401);
    if ((int)($c['exp'] ?? 0) < $t - 60 || (int)($c['iat'] ?? $t) > $t + 300) fail('sso_token_expired', 401);
    if ($nonce !== null && !hash_equals($nonce, (string)($c['nonce'] ?? ''))) fail('sso_nonce_invalid', 401);
    return $c;
}

/* ---------------- Apple client secret (ES256 JWT signed with the .p8 key) ---------------- */
function ecdsa_der_to_raw(string $der): string {
    $o = 2; if (ord($der[1]) & 0x80) $o += ord($der[1]) & 0x7f;
    $rl = ord($der[$o + 1]); $r = substr($der, $o + 2, $rl); $o += 2 + $rl;
    $sl = ord($der[$o + 1]); $s = substr($der, $o + 2, $sl);
    return str_pad(ltrim($r, "\0"), 32, "\0", STR_PAD_LEFT) . str_pad(ltrim($s, "\0"), 32, "\0", STR_PAD_LEFT);
}
function apple_client_secret(array $c): string {
    $h = b64u(jd(['alg' => 'ES256', 'kid' => $c['key_id']]));
    $p = b64u(jd(['iss' => $c['team_id'], 'iat' => time(), 'exp' => time() + 3600, 'aud' => 'https://appleid.apple.com', 'sub' => $c['services_id']]));
    $key = openssl_pkey_get_private((string)$c['private_key']);
    if (!$key || !openssl_sign("$h.$p", $sig, $key, OPENSSL_ALGO_SHA256)) fail('apple_key_invalid', 500);
    return "$h.$p." . b64u(ecdsa_der_to_raw($sig));
}

/* ---------------- TOTP (RFC 6238, SHA-1, 6 digits, 30 s) ---------------- */
function b32_enc(string $b): string {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $bits = ''; $o = '';
    foreach (str_split($b) as $ch) $bits .= str_pad(decbin(ord($ch)), 8, '0', STR_PAD_LEFT);
    foreach (str_split($bits, 5) as $chunk) $o .= $a[bindec(str_pad($chunk, 5, '0'))];
    return $o;
}
function b32_dec(string $s): string {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $bits = ''; $o = '';
    foreach (str_split(strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $s))) as $ch) $bits .= str_pad(decbin(strpos($a, $ch)), 5, '0', STR_PAD_LEFT);
    foreach (str_split($bits, 8) as $byte) if (strlen($byte) === 8) $o .= chr(bindec($byte));
    return $o;
}
function totp_at(string $secret, int $step): string {
    $hm = hash_hmac('sha1', pack('J', $step), $secret, true);
    $o = ord($hm[19]) & 0xf;
    $n = ((ord($hm[$o]) & 0x7f) << 24 | ord($hm[$o + 1]) << 16 | ord($hm[$o + 2]) << 8 | ord($hm[$o + 3])) % 1000000;
    return str_pad((string)$n, 6, '0', STR_PAD_LEFT);
}
/** returns the matched time step, or 0 (±1 step = ±30 s for phone clock drift) */
function totp_match(string $secret, string $code, int $lastStep): int {
    $code = preg_replace('/\D/', '', $code);
    if (strlen($code) !== 6) return 0;
    $now = intdiv(time(), 30);
    foreach ([0, -1, 1] as $d) { $s = $now + $d; if ($s > $lastStep && hash_equals(totp_at($secret, $s), $code)) return $s; } // a code is never accepted twice
    return 0;
}
function mfa_row(string $uid): ?array { sec_tables(); return one('SELECT * FROM sec_mfa WHERE user_id=?', [$uid]); }
function mfa_on(string $uid): bool { $r = mfa_row($uid); return $r && (int)$r['enabled'] === 1; }
/** checks a 6-digit app code or a one-time backup code; marks it used */
function mfa_check(string $uid, string $code): bool {
    $r = mfa_row($uid); if (!$r) return false;
    $code = trim($code);
    $step = totp_match(sec_dec($r['secret']), $code, (int)$r['last_step']);
    if ($step) { q('UPDATE sec_mfa SET last_step=? WHERE user_id=?', [$step, $uid]); return true; }
    $norm = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
    if (strlen($norm) === 10) {
        $list = jdec($r['backup']);
        foreach ($list as $i => $h) if (hash_equals($h, hash('sha256', $norm))) {
            unset($list[$i]); q('UPDATE sec_mfa SET backup=? WHERE user_id=?', [jd(array_values($list)), $uid]);
            audit('mfa_backup_used', 'user', $uid, ['left' => count($list)]); return true;
        }
    }
    return false;
}
function mfa_backup_codes(): array {
    $a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $out = [];
    for ($i = 0; $i < 10; $i++) { $c = ''; for ($j = 0; $j < 10; $j++) $c .= $a[random_int(0, strlen($a) - 1)]; $out[] = substr($c, 0, 5) . '-' . substr($c, 5); }
    return $out;
}
function sec_too_many(string $action, int $max, int $seconds, string $ref = null): bool {
    $sql = 'SELECT COUNT(*) FROM audit WHERE action=? AND ip=? AND at>?'; $p = [$action, sec_ip(), gmdate('Y-m-d H:i:s', time() - $seconds)];
    if ($ref !== null) { $sql .= ' AND ref=?'; $p[] = $ref; }
    return (int)val($sql, $p) >= $max;
}

/** Called by api/index.php right before a password login creates its session (patched in by the installer). */
function sec_login_gate(array $u, array $in): void {
    sec_tables();
    if (!sec_account_ok($u)) fail('account_expired', 401);
    if (!mfa_on($u['id'])) return;
    $otp = trim((string)($in['otp'] ?? ''));
    if ($otp === '') fail('mfa_required', 401);
    if (sec_too_many('mfa_failed', 6, 600, $u['id'])) fail('too_many_attempts', 429);
    if (!mfa_check($u['id'], $otp)) { Ctx::$user = $u; audit('mfa_failed', 'user', $u['id']); audit('login_failed', 'user', $u['username']); fail('mfa_invalid', 401); }
}

/** sign a user in after SSO: same session rules as the password login */
function sec_open_session(array $u, string $via): array {
    if (!sec_account_ok($u)) fail('account_expired', 401);
    q('UPDATE users SET last_login=?, failed=0 WHERE id=?', [now(), $u['id']]);
    q('DELETE FROM sessions WHERE expires_at<?', [now()]);
    Ctx::$user = $u; $sess = create_session($u);
    Ctx::$company = (string)val('SELECT company_id FROM sessions WHERE token_hash=?', [hash('sha256', $sess['token'])]);
    audit('login', 'user', $u['id'], ['via' => $via]);
    $m = sec_member($u['id']); $root = $m && $m['kind'] === 'member' ? sec_member((string)$m['parent_id']) : $m;
    if ($root && !empty($root['account_expires']) && $root['account_expires'] < $sess['expires_at']) { $sess['expires_at'] = $root['account_expires']; q('UPDATE sessions SET expires_at=? WHERE token_hash=?', [$sess['expires_at'], hash('sha256', $sess['token'])]); }
    return $sess;
}

/* ================= accounts, activation codes, roles (1.1) ================= */
const SEC_ROLE_ADMIN = 'k_admin', SEC_ROLE_CASHIER = 'k_cashier', SEC_ROLE_TENANT = 'k_tenant';
function sec_tables2(): void {
    static $d = false; if ($d) return; $d = true;
    if (val("SELECT v FROM meta WHERE k='sec:schema2'") === '1') return;
    q('CREATE TABLE IF NOT EXISTS sec_codes (id VARCHAR(32) PRIMARY KEY, code_hash VARCHAR(64) NOT NULL UNIQUE, hint VARCHAR(16), label VARCHAR(191), days INT NOT NULL DEFAULT 7, max_uses INT NOT NULL DEFAULT 1, uses INT NOT NULL DEFAULT 0, demo INT NOT NULL DEFAULT 1, revoked INT NOT NULL DEFAULT 0, valid_until VARCHAR(32), created_by VARCHAR(64), created_at VARCHAR(32))');
    q('CREATE TABLE IF NOT EXISTS sec_members (user_id VARCHAR(64) PRIMARY KEY, parent_id VARCHAR(64), kind VARCHAR(16) NOT NULL, code_id VARCHAR(32), email VARCHAR(191), business VARCHAR(191), account_expires VARCHAR(32), created_at VARCHAR(32))');
    ins('meta', ['k' => 'sec:schema2', 'v' => '1']);
}
/** 1.3: codes remember the customer, phone, business type and (encrypted) the code itself so it can be shared again */
function sec_tables3(): void {
    static $d = false; if ($d) return; $d = true; sec_tables2();
    if (val("SELECT v FROM meta WHERE k='sec:schema3'") === '1') return;
    foreach (['phone VARCHAR(40)', 'note VARCHAR(255)', 'industry VARCHAR(40)', 'code_enc TEXT', 'plan VARCHAR(16)'] as $col) { try { q("ALTER TABLE sec_codes ADD COLUMN $col"); } catch (Throwable $e) {} }
    try { q('ALTER TABLE sec_members ADD COLUMN industry VARCHAR(40)'); } catch (Throwable $e) {}
    ins('meta', ['k' => 'sec:schema3', 'v' => '1']);
}
function sec_all_perms(): array { return defined('PERMS') ? PERMS : []; }
function sec_role_defs(): array {
    $all = sec_all_perms();
    return [
        SEC_ROLE_ADMIN => ['name' => 'بەڕێوەبەر · Admin', 'perms' => array_values(array_diff($all, ['admin.roles', 'admin.backup'])), 'max_discount' => 50],
        SEC_ROLE_CASHIER => ['name' => 'کاشێر · Cashier', 'perms' => array_values(array_intersect($all, ['dashboard.view', 'pos.sell', 'pos.discount', 'pos.return', 'pos.credit', 'sales.view', 'sales.create', 'customers.view', 'customers.edit', 'inventory.view', 'cash.view'])), 'max_discount' => 5],
        // a trial / customer business owner: everything inside their own business, nothing that reaches other businesses
        SEC_ROLE_TENANT => ['name' => 'خاوەنی کار · Business owner', 'perms' => array_values(array_diff($all, ['admin.users', 'admin.roles', 'admin.passes', 'admin.backup'])), 'max_discount' => 100],
    ];
}
function sec_member(string $uid): ?array { sec_tables3(); return one('SELECT * FROM sec_members WHERE user_id=?', [$uid]); }
/** false when a trial / team account has run out of time (the account is then switched off) */
function sec_account_ok(array $u): bool {
    $m = sec_member($u['id']);
    if (!$m) return true;
    $root = $m['kind'] === 'member' && $m['parent_id'] ? (sec_member($m['parent_id']) ?: $m) : $m;
    if ($m['kind'] === 'member' && $m['parent_id'] && !val('SELECT active FROM users WHERE id=?', [$m['parent_id']])) return false; // business owner switched off
    if (!empty($root['account_expires']) && $root['account_expires'] < now()) { q('DELETE FROM sessions WHERE user_id=?', [$u['id']]); return false; }
    return true;
}
function sec_code_norm(string $c): string { return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $c)); }
function sec_new_code(): string { $a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $c = ''; for ($i = 0; $i < 12; $i++) $c .= $a[random_int(0, strlen($a) - 1)]; return 'KAYA-' . substr($c, 0, 4) . '-' . substr($c, 4, 4) . '-' . substr($c, 8); }

/** staff admins can never edit, demote or switch off the Super Admin */
function sec_user_save_gate(array $in): void {
    $id = (string)(((array)($in['data'] ?? []))['id'] ?? '');
    if ($id !== '' && !in_array('*', Ctx::$perms, true) && val('SELECT role_id FROM users WHERE id=?', [$id]) === 'owner') fail('permission_denied', 403);
    if (sec_member(Ctx::$user['id'])) fail('permission_denied', 403); // customer businesses manage their team in the Security Center
}
