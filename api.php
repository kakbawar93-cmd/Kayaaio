<?php
/**
 * Kaya Security Center API — social sign-in, two-step verification, devices, installer.
 * © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary, all rights reserved.
 */
declare(strict_types=1);
$__root = dirname(__DIR__);
require $__root . '/api/lib/core.php';
foreach (['license', 'engine', 'reports', 'schema'] as $__l) if (is_file("$__root/api/lib/$__l.php")) require_once "$__root/api/lib/$__l.php";
require __DIR__ . '/lib/sec.php';

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

$a = (string)($_GET['a'] ?? '');
$p = (string)($_GET['p'] ?? '');
$raw = file_get_contents('php://input') ?: '';
$in = json_decode($raw, true);
$in = is_array($in) ? $in : $_POST;

function jout($data): void { header('Content-Type: application/json; charset=utf-8'); echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE); exit; }
function go(string $url): void { header('Location: ' . $url, true, 302); exit; }
function back(string $frag): void { go(sec_base() . '/sec/login.html#' . $frag); }
function same_origin_post(): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail('method_not_allowed', 405);
    $o = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($o !== '' && rtrim($o, '/') !== sec_base()) fail('bad_origin', 403); // blocks cross-site requests
}
const SEC_BIND = '__Host-kaya_sso';

try {
    if (function_exists('migrate')) migrate();
    sec_tables();
    switch ($a) {
        /* ---------- public ---------- */
        case 'providers':
            $o = []; foreach (SEC_PROVIDERS as $x) if (sso_ready($x)) $o[] = $x;
            jout(['providers' => $o, 'version' => KAYA_SEC_VERSION]);

        case 'start': // begin social sign-in (login) — browser navigation
            if (!in_array($p, SEC_PROVIDERS, true) || !sso_ready($p)) back('err=provider_off');
            if (sec_too_many('sso_start', 30, 600)) back('err=too_many_attempts');
            sso_begin($p, null);

        case 'cb': // provider redirects back here (oauth/<provider>.php)
            sso_callback($p, $in);

        case 'redeem': // exchange the one-time hand-off code for the session token
            same_origin_post();
            $h = sec_tok_take('h:' . hash('sha256', (string)($in['code'] ?? '')));
            if (!$h) fail('sso_code_invalid', 401);
            jout(['token' => $h['token'], 'expires_at' => $h['expires_at']]);

        case 'sso_mfa': // social sign-in for an account with two-step verification
            same_origin_post();
            if (sec_too_many('mfa_failed', 8, 600)) fail('too_many_attempts', 429);
            $k = 'm:' . hash('sha256', (string)($in['ticket'] ?? ''));
            $t = one('SELECT * FROM sec_tokens WHERE k=? AND exp>?', [$k, now()]);
            if (!$t) fail('sso_code_invalid', 401);
            $t = jdec($t['v']);
            $u = one('SELECT * FROM users WHERE id=? AND active=1', [$t['user_id']]);
            if (!$u) fail('user_disabled', 401);
            if (!mfa_check($u['id'], (string)($in['otp'] ?? ''))) { Ctx::$user = $u; audit('mfa_failed', 'user', $u['id']); fail('mfa_invalid', 401); }
            q('DELETE FROM sec_tokens WHERE k=?', [$k]);
            jout(sec_open_session($u, $t['provider'] . '+mfa'));

        case 'fb_delete': // Meta "data deletion request" callback (signed_request)
            $c = sso_cfg()['facebook'] ?? [];
            [$sig, $payload] = array_pad(explode('.', (string)($_POST['signed_request'] ?? ''), 2), 2, '');
            if (!$payload || empty($c['app_secret']) || !hash_equals(hash_hmac('sha256', $payload, (string)$c['app_secret'], true), b64u_dec($sig))) fail('bad_signature', 400);
            $d = json_decode(b64u_dec($payload), true) ?: [];
            $fbid = (string)($d['user_id'] ?? '');
            $code = bin2hex(random_bytes(8));
            if ($fbid !== '') { q("DELETE FROM sec_identities WHERE provider='facebook' AND sub=?", [$fbid]); audit('fb_data_deleted', 'identity', $code); }
            header('Content-Type: application/json');
            echo json_encode(['url' => sec_base() . '/delete-account.html?code=' . $code, 'confirmation_code' => $code]); exit;

        /* ---------- signed-in user ---------- */
        case 'me':
            authenticate();
            $ids = all('SELECT id, provider, email, name, created_at, last_used FROM sec_identities WHERE user_id=? ORDER BY created_at', [Ctx::$user['id']]);
            $mr = mfa_row(Ctx::$user['id']);
            $sess = array_map(fn($s) => ['id' => substr($s['token_hash'], 0, 16), 'ip' => $s['ip'], 'ua' => $s['ua'], 'created_at' => $s['created_at'], 'last_seen' => $s['last_seen'],
                'current' => $s['token_hash'] === Ctx::$session['token_hash']], all('SELECT * FROM sessions WHERE user_id=? AND expires_at>? ORDER BY last_seen DESC', [Ctx::$user['id'], now()]));
            $o = []; foreach (SEC_PROVIDERS as $x) if (sso_ready($x)) $o[] = $x;
            jout(['user' => user_public(Ctx::$user), 'owner' => sec_is_owner(), 'identities' => $ids, 'providers' => $o,
                'mfa' => ['enabled' => $mr && (int)$mr['enabled'] === 1, 'backup_left' => $mr ? count(jdec($mr['backup'])) : 0],
                'sessions' => $sess, 'installed' => sec_installed(), 'version' => KAYA_SEC_VERSION,
                'redirects' => array_combine(SEC_PROVIDERS, array_map('sso_redirect_uri', SEC_PROVIDERS)),
                'fb_delete_url' => sec_base() . '/sec/api.php?a=fb_delete']);

        case 'link_start': // connect Google / Facebook / Apple to the signed-in account
            same_origin_post(); authenticate();
            if (str_starts_with(Ctx::$user['username'], 'pass:')) fail('permission_denied', 403);
            $pp = (string)($in['provider'] ?? '');
            if (!in_array($pp, SEC_PROVIDERS, true) || !sso_ready($pp)) fail('provider_off');
            jout(['url' => sso_begin($pp, Ctx::$user['id'], true)]);

        case 'unlink':
            same_origin_post(); authenticate();
            $row = one('SELECT * FROM sec_identities WHERE id=? AND user_id=?', [(string)($in['id'] ?? ''), Ctx::$user['id']]);
            if (!$row) fail('not_found', 404);
            q('DELETE FROM sec_identities WHERE id=?', [$row['id']]);
            audit('sso_unlinked', 'user', Ctx::$user['id'], ['provider' => $row['provider']]);
            jout(true);

        case 'mfa_begin':
            same_origin_post(); authenticate();
            if (str_starts_with(Ctx::$user['username'], 'pass:')) fail('permission_denied', 403);
            if (mfa_on(Ctx::$user['id'])) fail('mfa_already_on', 409);
            $secret = random_bytes(20);
            q('DELETE FROM sec_mfa WHERE user_id=?', [Ctx::$user['id']]);
            ins('sec_mfa', ['user_id' => Ctx::$user['id'], 'secret' => sec_enc($secret), 'enabled' => 0, 'last_step' => 0, 'backup' => '[]', 'created_at' => now()]);
            $b32 = b32_enc($secret);
            $label = rawurlencode('Kaya POS:' . Ctx::$user['username']);
            jout(['secret' => trim(chunk_split($b32, 4, ' ')), 'uri' => "otpauth://totp/$label?secret=$b32&issuer=" . rawurlencode('Kaya POS ERP 21') . '&algorithm=SHA1&digits=6&period=30']);

        case 'mfa_enable':
            same_origin_post(); authenticate();
            $r = mfa_row(Ctx::$user['id']);
            if (!$r || (int)$r['enabled'] === 1) fail('mfa_not_started');
            $step = totp_match(sec_dec($r['secret']), (string)($in['otp'] ?? ''), 0);
            if (!$step) { audit('mfa_failed', 'user', Ctx::$user['id']); fail('mfa_invalid', 401); }
            $codes = mfa_backup_codes();
            q('UPDATE sec_mfa SET enabled=1, last_step=?, backup=? WHERE user_id=?', [$step, jd(array_map(fn($c) => hash('sha256', str_replace('-', '', $c)), $codes)), Ctx::$user['id']]);
            q('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [Ctx::$user['id'], Ctx::$session['token_hash']]); // sign out other devices
            audit('mfa_enabled', 'user', Ctx::$user['id']);
            jout(['backup_codes' => $codes]);

        case 'mfa_disable':
            same_origin_post(); authenticate();
            if (!mfa_on(Ctx::$user['id'])) fail('mfa_off');
            if (!password_verify((string)($in['password'] ?? ''), Ctx::$user['pass_hash']) || !mfa_check(Ctx::$user['id'], (string)($in['otp'] ?? ''))) { audit('mfa_failed', 'user', Ctx::$user['id']); fail('mfa_invalid', 401); }
            q('DELETE FROM sec_mfa WHERE user_id=?', [Ctx::$user['id']]);
            audit('mfa_disabled', 'user', Ctx::$user['id']);
            jout(true);

        case 'session_end':
            same_origin_post(); authenticate();
            $id = (string)($in['id'] ?? '');
            if ($id === 'others') q('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [Ctx::$user['id'], Ctx::$session['token_hash']]);
            elseif (strlen($id) === 16) q('DELETE FROM sessions WHERE user_id=? AND token_hash LIKE ?', [Ctx::$user['id'], $id . '%']);
            audit('sessions_ended', 'user', Ctx::$user['id'], ['which' => $id === 'others' ? 'others' : 'one']);
            jout(true);

        /* ---------- owner ---------- */
        case 'config_get':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $c = sso_cfg();
            foreach (SEC_PROVIDERS as $x) foreach (SEC_SECRET_FIELDS as $f) if (!empty($c[$x][$f])) $c[$x][$f] = '••••••••' . (str_contains((string)$c[$x][$f], 'PRIVATE KEY') ? '' : substr((string)$c[$x][$f], -4));
            jout($c);

        case 'config_save':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            sso_cfg_save($in);
            audit('sso_config_changed', 'system', '', ['providers' => array_keys(array_intersect_key($in, array_flip(SEC_PROVIDERS)))]);
            jout(true);

        case 'install': // owner applies the security patch to the app (idempotent, with backups)
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            jout(sec_install());

        default:
            fail('unknown_route', 404);
    }
} catch (ApiError $e) {
    if ($a === 'cb' || $a === 'start') { try { back('err=' . rawurlencode($e->getMessage())); } catch (Throwable $x) {} }
    http_response_code($e->http);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[kaya-sec] ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    if ($a === 'cb' || $a === 'start') { try { back('err=server_error'); } catch (Throwable $x) {} }
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'server_error']);
}

/* ================= social sign-in flow ================= */
function sso_begin(string $p, ?string $linkUser, bool $returnUrl = false) {
    $state = b64u(random_bytes(24)); $nonce = b64u(random_bytes(24)); $verifier = b64u(random_bytes(48)); $bind = b64u(random_bytes(24));
    sec_tok_put('s:' . hash('sha256', $state), ['p' => $p, 'nonce' => $nonce, 'verifier' => $verifier, 'bind' => hash('sha256', $bind), 'link' => $linkUser], 600);
    // binds the sign-in to this browser; SameSite=None so Apple's cross-site form POST still carries it
    setcookie(SEC_BIND, $bind, ['expires' => time() + 600, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'None']);
    $c = sso_cfg()[$p];
    $challenge = b64u(hash('sha256', $verifier, true));
    $url = match ($p) {
        'google' => 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query(['client_id' => $c['client_id'], 'redirect_uri' => sso_redirect_uri('google'), 'response_type' => 'code',
            'scope' => 'openid email profile', 'state' => $state, 'nonce' => $nonce, 'code_challenge' => $challenge, 'code_challenge_method' => 'S256', 'prompt' => 'select_account']),
        'facebook' => 'https://www.facebook.com/' . ($c['graph_version'] ?? 'v21.0') . '/dialog/oauth?' . http_build_query(['client_id' => $c['app_id'], 'redirect_uri' => sso_redirect_uri('facebook'),
            'state' => $state, 'response_type' => 'code', 'scope' => 'public_profile,email']),
        'apple' => 'https://appleid.apple.com/auth/authorize?' . http_build_query(['client_id' => $c['services_id'], 'redirect_uri' => sso_redirect_uri('apple'), 'response_type' => 'code',
            'response_mode' => 'form_post', 'scope' => 'name email', 'state' => $state, 'nonce' => hash('sha256', $nonce)]),
    };
    if ($returnUrl) return $url;
    go($url);
}

function sso_callback(string $p, array $in): void {
    if (!in_array($p, SEC_PROVIDERS, true) || !sso_ready($p)) back('err=provider_off');
    $src = $p === 'apple' ? $_POST : $_GET;
    if (!empty($src['error'])) back('err=' . ($src['error'] === 'access_denied' || $src['error'] === 'user_cancelled_authorize' ? 'cancelled' : 'provider_error'));
    $st = sec_tok_take('s:' . hash('sha256', (string)($src['state'] ?? '')));
    if (!$st || $st['p'] !== $p) back('err=sso_state_invalid');
    if (!hash_equals($st['bind'], hash('sha256', (string)($_COOKIE[SEC_BIND] ?? '')))) back('err=sso_state_invalid'); // login CSRF protection
    setcookie(SEC_BIND, '', ['expires' => time() - 3600, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'None']);
    $code = (string)($src['code'] ?? '');
    if ($code === '') back('err=sso_state_invalid');
    $c = sso_cfg()[$p];

    if ($p === 'google') {
        [$hc, $tok] = sec_http('POST', 'https://oauth2.googleapis.com/token', ['code' => $code, 'client_id' => $c['client_id'], 'client_secret' => $c['client_secret'],
            'redirect_uri' => sso_redirect_uri('google'), 'grant_type' => 'authorization_code', 'code_verifier' => $st['verifier']]);
        if ($hc !== 200 || empty($tok['id_token'])) fail('sso_exchange_failed', 401);
        $cl = jwt_verify($tok['id_token'], 'https://www.googleapis.com/oauth2/v3/certs', ['https://accounts.google.com', 'accounts.google.com'], $c['client_id'], $st['nonce']);
        if (empty($cl['email_verified'])) fail('sso_email_unverified', 401);
        $who = ['sub' => (string)$cl['sub'], 'email' => (string)($cl['email'] ?? ''), 'name' => (string)($cl['name'] ?? '')];
    } elseif ($p === 'facebook') {
        $v = $c['graph_version'] ?? 'v21.0';
        [$hc, $tok] = sec_http('GET', "https://graph.facebook.com/$v/oauth/access_token?" . http_build_query(['client_id' => $c['app_id'], 'client_secret' => $c['app_secret'],
            'redirect_uri' => sso_redirect_uri('facebook'), 'code' => $code]));
        if ($hc !== 200 || empty($tok['access_token'])) fail('sso_exchange_failed', 401);
        $at = (string)$tok['access_token'];
        [$hc, $me] = sec_http('GET', "https://graph.facebook.com/$v/me?" . http_build_query(['fields' => 'id,name,email', 'access_token' => $at,
            'appsecret_proof' => hash_hmac('sha256', $at, (string)$c['app_secret'])]));
        if ($hc !== 200 || empty($me['id'])) fail('sso_profile_failed', 401);
        $who = ['sub' => (string)$me['id'], 'email' => (string)($me['email'] ?? ''), 'name' => (string)($me['name'] ?? '')];
    } else { // apple
        [$hc, $tok] = sec_http('POST', 'https://appleid.apple.com/auth/token', ['client_id' => $c['services_id'], 'client_secret' => apple_client_secret($c),
            'code' => $code, 'grant_type' => 'authorization_code', 'redirect_uri' => sso_redirect_uri('apple')]);
        if ($hc !== 200 || empty($tok['id_token'])) fail('sso_exchange_failed', 401);
        $cl = jwt_verify($tok['id_token'], 'https://appleid.apple.com/auth/keys', ['https://appleid.apple.com'], $c['services_id'], hash('sha256', $st['nonce']));
        $nm = json_decode((string)($_POST['user'] ?? ''), true); // Apple sends the name only the first time
        $who = ['sub' => (string)$cl['sub'], 'email' => (string)($cl['email'] ?? ''), 'name' => trim(($nm['name']['firstName'] ?? '') . ' ' . ($nm['name']['lastName'] ?? ''))];
    }

    $idt = one('SELECT * FROM sec_identities WHERE provider=? AND sub=?', [$p, $who['sub']]);
    if (!empty($st['link'])) { // connecting an account from the Security Center
        if ($idt && $idt['user_id'] !== $st['link']) go(sec_base() . '/sec/#err=identity_taken');
        if (!$idt) ins('sec_identities', ['id' => uid(), 'user_id' => $st['link'], 'provider' => $p, 'sub' => $who['sub'], 'email' => mb_substr($who['email'], 0, 190),
            'name' => mb_substr($who['name'], 0, 190), 'created_at' => now(), 'last_used' => now()]);
        Ctx::$user = one('SELECT * FROM users WHERE id=?', [$st['link']]);
        audit('sso_linked', 'user', $st['link'], ['provider' => $p, 'email' => $who['email']]);
        go(sec_base() . '/sec/#linked=' . $p);
    }
    if (!$idt) { audit('sso_unknown', 'identity', $p); back('err=not_linked'); } // no auto sign-up: only accounts the owner created can sign in
    $u = one('SELECT * FROM users WHERE id=? AND active=1', [$idt['user_id']]);
    if (!$u || str_starts_with($u['username'], 'pass:')) back('err=user_disabled');
    q('UPDATE sec_identities SET last_used=?, email=COALESCE(NULLIF(?, \'\'), email) WHERE id=?', [now(), mb_substr($who['email'], 0, 190), $idt['id']]);
    if (mfa_on($u['id'])) {
        $ticket = b64u(random_bytes(24));
        sec_tok_put('m:' . hash('sha256', $ticket), ['user_id' => $u['id'], 'provider' => $p], 300);
        back('m=' . $ticket);
    }
    $sess = sec_open_session($u, $p);
    $hand = b64u(random_bytes(24));
    sec_tok_put('h:' . hash('sha256', $hand), $sess, 90);
    back('h=' . $hand);
}

/* ================= installer ================= */
function sec_installed(): bool {
    $root = dirname(__DIR__);
    return str_contains((string)@file_get_contents("$root/api/index.php"), 'sec_login_gate') && str_contains((string)@file_get_contents("$root/index.html"), 'sec/kaya-sec.js');
}
function sec_install(): array {
    $root = dirname(__DIR__); $done = [];
    $bk = dirname((string)cfg('db_path', "$root/data/kaya.sqlite")) . '/backups/pre-sec-' . gmdate('Ymd-His');
    @mkdir($bk, 0750, true);
    $patch = function (string $rel, callable $fn) use ($root, $bk, &$done) {
        $f = "$root/$rel"; $old = @file_get_contents($f);
        if ($old === false) { $done[$rel] = 'missing'; return; }
        $new = $fn($old);
        if ($new === $old) { $done[$rel] = 'already'; return; }
        @mkdir(dirname("$bk/$rel"), 0750, true); copy($f, "$bk/$rel");
        if (file_put_contents("$f.sectmp", $new) === false || !rename("$f.sectmp", $f)) fail('install_write_failed:' . $rel, 500);
        $done[$rel] = 'patched';
    };
    // 1) API: load the security layer + two-step check before a password login opens a session
    $patch('api/index.php', function (string $s): string {
        if (!str_contains($s, "/../sec/lib/sec.php")) $s = preg_replace("~(require __DIR__ \. '/lib/schema\.php';)~", "$1\nif (is_file(__DIR__ . '/../sec/lib/sec.php')) require_once __DIR__ . '/../sec/lib/sec.php'; // Kaya Security Layer", $s, 1);
        if (!str_contains($s, 'sec_login_gate')) $s = str_replace('            Ctx::$user = $u; $sess = create_session($u);', "            if (function_exists('sec_login_gate')) sec_login_gate(\$u, \$in); // two-step verification\n            Ctx::\$user = \$u; \$sess = create_session(\$u);", $s);
        return $s;
    });
    // 2) App shell: load the sign-in buttons / two-step prompt
    $patch('index.html', fn(string $s) => str_contains($s, 'sec/kaya-sec.js') ? $s : str_replace('</body>', "<script type=\"module\" src=\"sec/kaya-sec.js?v=" . KAYA_SEC_VERSION . "\"></script>\n</body>", $s));
    // 3) Web server: extra security headers
    $patch('.htaccess', function (string $s): string {
        if (str_contains($s, '# Kaya Security Layer')) return $s;
        return $s . "\n# Kaya Security Layer\n<IfModule mod_headers.c>\n  Header always set Strict-Transport-Security \"max-age=31536000\"\n  Header always set Cross-Origin-Opener-Policy \"same-origin-allow-popups\"\n  Header always set Content-Security-Policy \"frame-ancestors 'self'; object-src 'none'; base-uri 'self'\"\n</IfModule>\n<FilesMatch \"^(sec\\.key|.*\\.sectmp)$\">\n  Require all denied\n</FilesMatch>\n";
    });
    // 4) public legal pages at the site root (Google / Meta / Apple ask for these links)
    foreach (['privacy.html', 'terms.html', 'delete-account.html'] as $pg) {
        $src = __DIR__ . "/pages/$pg"; $dst = "$root/$pg";
        if (is_file($src) && @file_get_contents($dst) !== file_get_contents($src)) { copy($src, $dst); $done[$pg] = 'published'; } else $done[$pg] = 'already';
    }
    audit('sec_installed', 'system', '', $done);
    return ['result' => $done, 'backup' => basename($bk), 'installed' => sec_installed()];
}
