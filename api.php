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
require __DIR__ . '/lib/install.php';
if (!function_exists('create_company')) { foreach (['engine', 'schema'] as $__l) if (is_file("$__root/api/lib/$__l.php")) require_once "$__root/api/lib/$__l.php"; }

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
    sec_tables(); sec_tables3();
    sec_autoupdate();
    switch ($a) {
        /* ---------- public ---------- */
        case 'providers':
            $o = []; foreach (SEC_PROVIDERS as $x) if (sso_ready($x)) $o[] = $x;
            jout(['providers' => $o, 'version' => KAYA_SEC_VERSION]);

        case 'start': // begin social sign-in (login) — browser navigation
            if (!in_array($p, SEC_PROVIDERS, true) || !sso_ready($p)) back('err=provider_off&why=' . rawurlencode($p . ':' . implode(',', in_array($p, SEC_PROVIDERS, true) ? sso_missing($p) : ['unknown'])));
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

        case 'activate': // new account: activation code -> own business (+ own demo business)
            same_origin_post();
            if (sec_too_many('code_failed', 10, 3600)) fail('too_many_attempts', 429);
            $pk = 'p:' . hash('sha256', (string)($in['ticket'] ?? ''));
            $tk = one('SELECT * FROM sec_tokens WHERE k=? AND exp>?', [$pk, now()]);
            if (!$tk) fail('sso_code_invalid', 401);
            $who = jdec($tk['v']);
            $code = one('SELECT * FROM sec_codes WHERE code_hash=?', [hash('sha256', sec_code_norm((string)($in['code'] ?? '')))]);
            if (!$code || $code['revoked'] || (int)$code['uses'] >= (int)$code['max_uses'] || ($code['valid_until'] && $code['valid_until'] < now())) { audit('code_failed', 'code', substr(sec_code_norm((string)($in['code'] ?? '')), -4)); fail('code_invalid', 403); }
            if (one('SELECT 1 FROM sec_identities WHERE provider=? AND sub=?', [$who['provider'], $who['sub']])) fail('identity_taken', 409);
            $biz = trim(mb_substr((string)($in['business'] ?? ''), 0, 80)) ?: (($who['name'] ?: 'My business'));
            db()->beginTransaction();
            try {
                sec_ensure_roles();
                $ind = (string)($code['industry'] ?? '') ?: (string)($in['industry'] ?? '');
                if (!isset(INDUSTRIES[$ind])) $ind = isset(INDUSTRIES['retail']) ? 'retail' : (string)array_key_first(INDUSTRIES);
                $real = create_company($biz, 'IQD', false, [$ind]);
                try { set_settings(['primary_industry' => $ind, 'industries' => [$ind], 'company_display' => $biz], $real); } catch (Throwable $e) {}
                $demo = (int)$code['demo'] ? create_company($biz . ' · Demo', 'IQD', true, array_keys(INDUSTRIES)) : null;
                $uid = uid();
                $base = strtolower(preg_replace('/[^a-z0-9]+/i', '', explode('@', (string)$who['email'])[0]) ?: 'user');
                do { $un = substr($base, 0, 16) . '.' . substr(bin2hex(random_bytes(3)), 0, 5); } while (val('SELECT 1 FROM users WHERE username=?', [$un]));
                ins('users', ['id' => $uid, 'username' => $un, 'name' => mb_substr($who['name'] ?: $biz, 0, 120), 'pass_hash' => '!', 'role_id' => SEC_ROLE_TENANT,
                    'company_ids' => jd(array_values(array_filter([$real, $demo]))), 'lang' => 'ckb', 'active' => 1, 'created_at' => now(), 'failed' => 0]);
                if ($demo) seed_demo($demo, $uid);
                ins('sec_identities', ['id' => uid(), 'user_id' => $uid, 'provider' => $who['provider'], 'sub' => $who['sub'], 'email' => mb_substr((string)$who['email'], 0, 190), 'name' => mb_substr((string)$who['name'], 0, 190), 'created_at' => now(), 'last_used' => now()]);
                $exp = (int)$code['days'] > 0 ? gmdate('Y-m-d H:i:s', time() + 86400 * (int)$code['days']) : null;
                ins('sec_members', ['user_id' => $uid, 'parent_id' => null, 'kind' => 'tenant', 'code_id' => $code['id'], 'email' => mb_substr((string)$who['email'], 0, 190), 'business' => $biz, 'account_expires' => $exp, 'created_at' => now(), 'industry' => $ind]);
                q('UPDATE sec_codes SET uses=uses+1 WHERE id=?', [$code['id']]);
                q('DELETE FROM sec_tokens WHERE k=?', [$pk]);
                $u = one('SELECT * FROM users WHERE id=?', [$uid]);
                Ctx::$user = $u; Ctx::$company = $real;
                audit('account_activated', 'user', $uid, ['business' => $biz, 'email' => $who['email'], 'code' => $code['hint'], 'days' => (int)$code['days']]);
                db()->commit();
            } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
            jout(sec_open_session($u, $who['provider'] . '+activation'));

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
                'fb_delete_url' => sec_base() . '/sec/api.php?a=fb_delete',
                'status' => sec_is_owner() ? array_combine(SEC_PROVIDERS, array_map('sso_missing', SEC_PROVIDERS)) : null,
                'member' => sec_member(Ctx::$user['id']), 'role_name' => (string)val('SELECT name FROM roles WHERE id=?', [Ctx::$user['role_id']])]);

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

        /* ---------- a business owner's own team (Admin / Cashier inside their business only) ---------- */
        case 'team_list':
            same_origin_post(); authenticate(); $m = sec_member(Ctx::$user['id']); if (!$m || $m['kind'] !== 'tenant') fail('permission_denied', 403);
            jout(array_map(fn($x) => ['id' => $x['id'], 'username' => $x['username'], 'name' => $x['name'], 'role_id' => $x['role_id'], 'active' => (int)$x['active'], 'last_login' => $x['last_login'] ?? null],
                all("SELECT u.* FROM users u JOIN sec_members m ON m.user_id=u.id WHERE m.parent_id=? AND m.kind='member' ORDER BY u.created_at", [Ctx::$user['id']])));
        case 'team_save':
            same_origin_post(); authenticate(); $m = sec_member(Ctx::$user['id']); if (!$m || $m['kind'] !== 'tenant') fail('permission_denied', 403);
            sec_ensure_roles();
            $role = in_array($in['role'] ?? '', [SEC_ROLE_TENANT, SEC_ROLE_CASHIER], true) ? $in['role'] : SEC_ROLE_CASHIER; // Admin of their business = same rights as them
            $id = (string)($in['id'] ?? '');
            if ($id !== '') {
                if (!one("SELECT 1 FROM sec_members WHERE user_id=? AND parent_id=? AND kind='member'", [$id, Ctx::$user['id']])) fail('not_found', 404);
                $row = ['role_id' => $role, 'active' => !empty($in['active']) ? 1 : 0, 'name' => mb_substr(trim((string)($in['name'] ?? '')), 0, 120) ?: 'User'];
                if (!empty($in['password'])) { need_strong_pw((string)$in['password'], ''); $row['pass_hash'] = password_hash((string)$in['password'], PASSWORD_DEFAULT); }
                upd('users', $row, 'id=?', [$id]); if (!$row['active']) q('DELETE FROM sessions WHERE user_id=?', [$id]);
            } else {
                $un = strtolower(trim((string)($in['username'] ?? '')));
                if (!preg_match('/^[a-z0-9._-]{3,32}$/', $un)) fail('username_invalid');
                if (one('SELECT 1 FROM users WHERE username=?', [$un])) fail('username_taken');
                need_strong_pw((string)($in['password'] ?? ''), $un);
                $id = uid();
                ins('users', ['id' => $id, 'username' => $un, 'name' => mb_substr(trim((string)($in['name'] ?? $un)), 0, 120), 'pass_hash' => password_hash((string)$in['password'], PASSWORD_DEFAULT), 'role_id' => $role,
                    'company_ids' => Ctx::$user['company_ids'], 'lang' => 'ckb', 'active' => 1, 'created_at' => now(), 'failed' => 0]);
                ins('sec_members', ['user_id' => $id, 'parent_id' => Ctx::$user['id'], 'kind' => 'member', 'code_id' => null, 'email' => null, 'business' => $m['business'], 'account_expires' => null, 'created_at' => now()]);
            }
            audit('team_save', 'user', $id, ['role' => $role]); jout(true);

        /* ---------- Super Admin: activation codes and customer accounts ---------- */
        case 'admin_meta': // Super Admin dashboard numbers + business types
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $n = now(); $soon = gmdate('Y-m-d H:i:s', time() + 3 * 86400);
            jout(['industries' => array_keys(INDUSTRIES), 'stats' => [
                'codes_ready' => (int)val('SELECT COUNT(*) FROM sec_codes WHERE revoked=0 AND uses<max_uses AND (valid_until IS NULL OR valid_until>?)', [$n]),
                'accounts' => (int)val("SELECT COUNT(*) FROM sec_members WHERE kind='tenant'"),
                'active' => (int)val("SELECT COUNT(*) FROM sec_members m JOIN users u ON u.id=m.user_id WHERE m.kind='tenant' AND u.active=1 AND (m.account_expires IS NULL OR m.account_expires>?)", [$n]),
                'expiring' => (int)val("SELECT COUNT(*) FROM sec_members WHERE kind='tenant' AND account_expires>? AND account_expires<?", [$n, $soon]),
                'expired' => (int)val("SELECT COUNT(*) FROM sec_members WHERE kind='tenant' AND account_expires<?", [$n]),
                'week' => (int)val("SELECT COUNT(*) FROM sec_members WHERE kind='tenant' AND created_at>?", [gmdate('Y-m-d H:i:s', time() - 7 * 86400)])]]);
        case 'codes_list':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $rows = all('SELECT c.*, (SELECT COUNT(*) FROM sec_members m WHERE m.code_id=c.id) used_by FROM sec_codes c ORDER BY c.created_at DESC LIMIT 500');
            $n = now();
            jout(array_map(function ($c) use ($n) {
                $st = $c['revoked'] ? 'revoked' : ((int)$c['uses'] >= (int)$c['max_uses'] ? 'used' : ($c['valid_until'] && $c['valid_until'] < $n ? 'expired' : 'ready'));
                $code = ''; if (!empty($c['code_enc'])) { try { $code = sec_dec($c['code_enc']); } catch (Throwable $e) {} }
                return ['id' => $c['id'], 'code' => $code, 'hint' => $c['hint'], 'label' => $c['label'], 'phone' => $c['phone'] ?? '', 'note' => $c['note'] ?? '', 'industry' => $c['industry'] ?? '', 'plan' => $c['plan'] ?? '',
                    'days' => (int)$c['days'], 'max_uses' => (int)$c['max_uses'], 'uses' => (int)$c['uses'], 'demo' => (int)$c['demo'], 'valid_until' => $c['valid_until'], 'created_at' => $c['created_at'], 'status' => $st];
            }, $rows));
        case 'code_create':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $n = max(1, min(50, (int)($in['count'] ?? 1))); $out = [];
            $ind = (string)($in['industry'] ?? ''); if ($ind !== '' && !isset(INDUSTRIES[$ind])) $ind = '';
            $plan = in_array($in['plan'] ?? '', ['demo', 'trial', 'monthly', 'yearly', 'lifetime', 'custom'], true) ? $in['plan'] : 'custom';
            $phone = preg_replace('/[^0-9+]/', '', (string)($in['phone'] ?? ''));
            for ($i = 0; $i < $n; $i++) {
                $c = sec_new_code(); $id = uid();
                ins('sec_codes', ['id' => $id, 'code_hash' => hash('sha256', sec_code_norm($c)), 'hint' => substr($c, -4), 'label' => mb_substr(trim((string)($in['label'] ?? '')), 0, 120) . ($n > 1 ? ' #' . ($i + 1) : ''),
                    'days' => max(0, min(3650, (int)($in['days'] ?? 7))), 'max_uses' => max(1, min(500, (int)($in['max_uses'] ?? 1))), 'uses' => 0, 'demo' => empty($in['no_demo']) ? 1 : 0, 'revoked' => 0,
                    'valid_until' => !empty($in['valid_days']) ? gmdate('Y-m-d H:i:s', time() + 86400 * max(1, min(365, (int)$in['valid_days']))) : null, 'created_by' => Ctx::$user['id'], 'created_at' => now(),
                    'phone' => mb_substr($phone, 0, 40), 'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 250), 'industry' => $ind, 'code_enc' => sec_enc($c), 'plan' => $plan]);
                $out[] = ['id' => $id, 'code' => $c];
            }
            audit('code_create', 'code', '', ['count' => $n, 'days' => (int)($in['days'] ?? 7), 'plan' => $plan, 'industry' => $ind, 'label' => $in['label'] ?? '']);
            jout(['codes' => $out]);
        case 'code_update':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $id = (string)($in['id'] ?? ''); $act = (string)($in['action'] ?? '');
            if ($act === 'revoke') q('UPDATE sec_codes SET revoked=1 WHERE id=?', [$id]);
            elseif ($act === 'restore') q('UPDATE sec_codes SET revoked=0 WHERE id=?', [$id]);
            elseif ($act === 'more_uses') q('UPDATE sec_codes SET max_uses=max_uses+? WHERE id=?', [max(1, min(100, (int)($in['n'] ?? 1))), $id]);
            elseif ($act === 'delete') { if (val('SELECT uses FROM sec_codes WHERE id=?', [$id])) fail('code_in_use'); q('DELETE FROM sec_codes WHERE id=?', [$id]); }
            else fail('bad_action');
            audit('code_' . $act, 'code', $id); jout(true);
        case 'code_revoke': // older screens
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            q('UPDATE sec_codes SET revoked=1 WHERE id=?', [(string)($in['id'] ?? '')]); audit('code_revoke', 'code', (string)($in['id'] ?? '')); jout(true);
        case 'accounts_list':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            jout(all("SELECT m.user_id, m.email, m.business, m.industry, m.account_expires, m.created_at, u.username, u.name, u.active, u.last_login, c.hint code_hint, c.label code_label, c.phone,
                (SELECT COUNT(*) FROM sec_members x WHERE x.parent_id=m.user_id) team FROM sec_members m JOIN users u ON u.id=m.user_id LEFT JOIN sec_codes c ON c.id=m.code_id WHERE m.kind='tenant' ORDER BY m.created_at DESC LIMIT 500"));
        case 'account_update':
            same_origin_post(); authenticate(); if (!sec_is_owner()) fail('permission_denied', 403);
            $id = (string)($in['id'] ?? ''); $m = sec_member($id); if (!$m || $m['kind'] !== 'tenant') fail('not_found', 404);
            $act = (string)($in['action'] ?? '');
            $team = array_column(all("SELECT user_id FROM sec_members WHERE parent_id=?", [$id]), 'user_id');
            if ($act === 'extend' || $act === 'shorten') { $dd = max(1, min(3650, (int)($in['days'] ?? 30))) * ($act === 'shorten' ? -1 : 1); $base = $m['account_expires'] ? strtotime($m['account_expires'] . ' UTC') : time(); if ($act === 'extend') $base = max(time(), $base);
                q('UPDATE sec_members SET account_expires=? WHERE user_id=?', [gmdate('Y-m-d H:i:s', $base + 86400 * $dd), $id]); if ($act === 'extend') q('UPDATE users SET active=1 WHERE id=?', [$id]); }
            elseif ($act === 'extend_old') { $base = max(time(), $m['account_expires'] ? strtotime($m['account_expires'] . ' UTC') : time()); q('UPDATE sec_members SET account_expires=? WHERE user_id=?', [gmdate('Y-m-d H:i:s', $base + 86400 * max(1, min(3650, (int)($in['days'] ?? 30)))), $id]); q('UPDATE users SET active=1 WHERE id=?', [$id]); }
            elseif ($act === 'permanent') { q('UPDATE sec_members SET account_expires=NULL WHERE user_id=?', [$id]); q('UPDATE users SET active=1 WHERE id=?', [$id]); }
            elseif ($act === 'disable') { foreach (array_merge([$id], $team) as $x) { q('UPDATE users SET active=0 WHERE id=?', [$x]); q('DELETE FROM sessions WHERE user_id=?', [$x]); } }
            elseif ($act === 'enable') { q('UPDATE users SET active=1 WHERE id=?', [$id]); }
            else fail('bad_action');
            audit('account_' . $act, 'user', $id, ['days' => $in['days'] ?? null]); jout(true);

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
    if (!in_array($p, SEC_PROVIDERS, true) || !sso_ready($p)) back('err=provider_off&why=' . rawurlencode($p . ':' . implode(',', in_array($p, SEC_PROVIDERS, true) ? sso_missing($p) : ['unknown'])));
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
    if (!$idt) { // new person: they may open their own business with an activation code from KayaPC
        $ticket = b64u(random_bytes(24));
        sec_tok_put('p:' . hash('sha256', $ticket), ['provider' => $p, 'sub' => $who['sub'], 'email' => $who['email'], 'name' => $who['name']], 1800);
        audit('sso_new_person', 'identity', $p, ['email' => $who['email']]);
        back('p=' . $ticket . '&e=' . rawurlencode($who['email']));
    }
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

