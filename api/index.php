<?php
/**
 * Kaya POS & ERP 21 AIO — JSON API. Every permission is enforced here on the server.
 * © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary, all rights reserved.
 */
declare(strict_types=1);
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/license.php';
require __DIR__ . '/lib/engine.php';
require __DIR__ . '/lib/reports.php';
require __DIR__ . '/lib/schema.php';

if (extension_loaded('zlib') && !ini_get('zlib.output_compression') && str_contains((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip')) ob_start('ob_gzhandler');
header('Content-Type: application/json; charset=utf-8');
kaya_license_gate();
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') exit;

$r = (string)($_GET['r'] ?? '');
$in = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
$in = array_merge($_GET, $in);

/** 12-char demo password: upper + lower + digits, no look-alike characters, split for easy reading (Abcd-ef23-Gh45) */
function demo_password(): string {
    $sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghjkmnpqrstuvwxyz', '23456789']; $all = implode('', $sets); $c = [];
    foreach ($sets as $set) $c[] = $set[random_int(0, strlen($set) - 1)];
    while (count($c) < 12) $c[] = $all[random_int(0, strlen($all) - 1)];
    for ($i = count($c) - 1; $i > 0; $i--) { $j = random_int(0, $i); [$c[$i], $c[$j]] = [$c[$j], $c[$i]]; }
    $s = implode('', $c); return substr($s, 0, 4) . '-' . substr($s, 4, 4) . '-' . substr($s, 8, 4);
}
function pass_user(array $p): string {
    if ($p['user_id']) return $p['user_id'];
    $uid = uid();
    ins('users', ['id' => $uid, 'username' => 'pass:' . $p['code'], 'name' => '🎟 ' . ($p['label'] ?: ($p['username'] ?: $p['code'])), 'pass_hash' => '!', 'role_id' => $p['role_id'],
        'company_ids' => jd([$p['company_id']]), 'lang' => 'ckb', 'active' => 1, 'created_at' => now(), 'failed' => 0]);
    q('UPDATE access_passes SET user_id=? WHERE id=?', [$uid, $p['id']]);
    return $uid;
}
function out($data): void { echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE); exit; }

try {
    migrate();
    // one-time owner password reset requested by the owner (2026-12-03); runs once, then never again
    if (installed() && !val("SELECT 1 FROM meta WHERE k='owner_reset_20261203'")) {
        $ru = one("SELECT id FROM users WHERE username='kaya'") ?: one("SELECT id FROM users WHERE role_id='owner' AND username NOT LIKE 'pass:%' ORDER BY created_at LIMIT 1");
        if ($ru) {
            if (!val("SELECT 1 FROM users WHERE username='kaya'")) q("UPDATE users SET username='kaya' WHERE id=?", [$ru['id']]);
            q("UPDATE users SET pass_hash=?, failed=0, active=1 WHERE id=?", ['$2y$10$Fnbppk5yGs3ZRNAmCqoqJeAoE4wlzCEB8ljRhTNytG2F5SJ5SAUHy', $ru['id']]);
            q('DELETE FROM sessions WHERE user_id=?', [$ru['id']]);
        }
        ins('meta', ['k' => 'owner_reset_20261203', 'v' => now()]);
    }
    switch ($r) {
        // ---------- public ----------
        case 'status':
            $brand = null;
            if (installed()) { $co = one('SELECT id, name FROM companies WHERE is_demo=0 ORDER BY created_at LIMIT 1'); if ($co) { $s = settings($co['id']); $brand = ['name' => $s['company_display'] ?: $co['name'], 'logo' => $s['logo'], 'color' => $s['brand_color'], 'phone' => $s['phone']]; } }
            out(['installed' => installed(), 'version' => KAYA_VERSION, 'owner' => KAYA_OWNER, 'driver' => cfg('db_driver'), 'needs_key' => cfg('setup_key_hash', 'x') !== '', 'brand' => $brand]);
        case 'recover': // owner password reset with the private setup key (for a forgotten owner password)
            $ip = $_SERVER['REMOTE_ADDR'] ?? '';
            if ((int)val("SELECT COUNT(*) FROM audit WHERE action='recover_failed' AND ip=? AND at>?", [$ip, gmdate('Y-m-d H:i:s', time() - 3600)]) >= 5) fail('too_many_attempts', 429);
            $kh = (string)cfg('setup_key_hash', '723147d3b8e73acfa9e3636037837e07c7aac8da08cd5a3e967a94d3e23dd59a');
            $u = one("SELECT * FROM users WHERE username=? AND role_id='owner'", [trim((string)($in['username'] ?? ''))]);
            if ($kh === '' || !hash_equals($kh, hash('sha256', trim((string)($in['setup_key'] ?? '')))) || !$u) { audit('recover_failed', 'user', (string)($in['username'] ?? '')); fail('recover_invalid', 403); }
            need_strong_pw((string)($in['password'] ?? ''), $u['username']);
            q('UPDATE users SET pass_hash=?, failed=0, active=1 WHERE id=?', [password_hash((string)$in['password'], PASSWORD_DEFAULT), $u['id']]);
            q('DELETE FROM sessions WHERE user_id=?', [$u['id']]); q('DELETE FROM meta WHERE k=?', ['weakpw:' . $u['id']]);
            Ctx::$user = $u; audit('owner_recovered', 'user', $u['id']); out(true);
        case 'install':
            if (installed()) fail('already_installed', 409); // never re-asks for a first admin once users exist
            // the public installer needs the setup key (only its SHA-256 is stored here) — override with 'setup_key_hash' in config.php or '' to disable
            $kh = (string)cfg('setup_key_hash', '723147d3b8e73acfa9e3636037837e07c7aac8da08cd5a3e967a94d3e23dd59a');
            if ($kh !== '' && !hash_equals($kh, hash('sha256', trim((string)($in['setup_key'] ?? ''))))) fail('setup_key_invalid', 403);
            $u = trim((string)($in['username'] ?? '')); $pw = (string)($in['password'] ?? '');
            if (strlen($u) < 3) fail('weak_credentials'); need_strong_pw($pw, $u);
            db()->beginTransaction();
            seed_roles();
            $inds = array_values(array_intersect((array)($in['industries'] ?? ['retail']), array_keys(INDUSTRIES))) ?: ['retail'];
            $cid = create_company(trim((string)($in['company'] ?? 'KayaPC')) ?: 'KayaPC', (string)($in['base_currency'] ?? 'IQD'), false, $inds);
            $demo = !empty($in['demo']) ? create_company('Kaya Demo / کۆمپانیای نموونە', 'IQD', true, array_keys(INDUSTRIES)) : null;
            $uid = uid();
            ins('users', ['id' => $uid, 'username' => $u, 'name' => trim((string)($in['name'] ?? $u)), 'pass_hash' => password_hash($pw, PASSWORD_DEFAULT), 'role_id' => 'owner',
                'company_ids' => jd(array_values(array_filter([$cid, $demo]))), 'lang' => (string)($in['lang'] ?? 'ckb'), 'active' => 1, 'created_at' => now(), 'failed' => 0]);
            $brandSet = array_filter(['logo' => substr((string)($in['logo'] ?? ''), 0, 400000), 'brand_color' => preg_match('/^#[0-9a-f]{6}$/i', (string)($in['brand_color'] ?? '')) ? $in['brand_color'] : null, 'phone' => (string)($in['phone'] ?? '')]);
            set_settings(array_merge($brandSet, array_filter(['address' => trim(($in['address'] ?? '') . ' ' . ($in['city'] ?? '')), 'receipt_footer' => (string)($in['receipt_footer'] ?? ''), 'receipt_header' => (string)($in['receipt_header'] ?? '')])), $cid);
            if ($demo) set_settings($brandSet, $demo);
            try { if ($demo) seed_demo($demo, $uid); } catch (Throwable $e) { db()->rollBack(); throw $e; }
            Ctx::$company = $cid; Ctx::$user = one('SELECT * FROM users WHERE id=?', [$uid]);
            audit('install', 'system', '', ['company' => $cid]);
            $sess = create_session(Ctx::$user, null, $cid);
            db()->commit();
            out($sess);
        case 'login':
            $uname = trim((string)($in['username'] ?? ''));
            if (preg_match('/^demo-[a-z0-9]+$/i', $uname)) { // one-click demo credentials
                $ip = $_SERVER['REMOTE_ADDR'] ?? '';
                if ((int)val("SELECT COUNT(*) FROM audit WHERE action='login_failed' AND ip=? AND at>?", [$ip, gmdate('Y-m-d H:i:s', time() - 600)]) >= 8) fail('too_many_attempts', 429);
                $p = one('SELECT * FROM access_passes WHERE username=?', [strtolower($uname)]);
                if (!$p || !$p['pass_hash'] || !password_verify((string)($in['password'] ?? ''), $p['pass_hash'])) { audit('login_failed', 'pass', $uname); fail('login_invalid', 401); }
                if ($p['revoked'] || ($p['expires_at'] && $p['expires_at'] < now())) fail('pass_ended', 401);
                if (!$p['first_used_at']) { $exp = $p['start_on_use'] || !$p['expires_at'] ? gmdate('Y-m-d H:i:s', time() + 60 * (int)$p['minutes']) : $p['expires_at']; q('UPDATE access_passes SET expires_at=?, first_used_at=? WHERE id=?', [$exp, now(), $p['id']]); $p['expires_at'] = $exp; }
                if ((int)val('SELECT COUNT(*) FROM sessions WHERE pass_id=? AND expires_at>?', [$p['id'], now()]) >= max(1, (int)$p['max_uses'])) fail('pass_device_limit', 401);
                $p['user_id'] = pass_user($p);
                q('UPDATE access_passes SET uses=uses+1 WHERE id=?', [$p['id']]);
                Ctx::$user = one('SELECT * FROM users WHERE id=?', [$p['user_id']]); Ctx::$company = $p['company_id'];
                audit('pass_login', 'pass', $p['id'], ['label' => $p['label'], 'via' => 'credentials']);
                out(create_session(Ctx::$user, $p, $p['company_id']));
            }
            $u = one('SELECT * FROM users WHERE username=?', [$uname]);
            $ip = $_SERVER['REMOTE_ADDR'] ?? '';
            // lockout is per device address AND username, so one person's wrong tries never lock everyone else out (shared Wi-Fi / mobile carrier NAT)
            $since = gmdate('Y-m-d H:i:s', time() - 600);
            $recent = (int)val("SELECT COUNT(*) FROM audit WHERE action='login_failed' AND ip=? AND ref=? AND at>?", [$ip, $uname, $since]);
            if ($recent >= 8 || (int)val("SELECT COUNT(*) FROM audit WHERE action='login_failed' AND ip=? AND at>?", [$ip, $since]) >= 40) fail('too_many_attempts', 429);
            if (!$u || !$u['active'] || !password_verify((string)($in['password'] ?? ''), $u['pass_hash']) || str_starts_with($u['username'], 'pass:')) {
                audit('login_failed', 'user', $uname); fail('login_invalid', 401);
            }
            q('UPDATE users SET last_login=?, failed=0 WHERE id=?', [now(), $u['id']]);
            q('DELETE FROM meta WHERE k=?', ['weakpw:' . $u['id']]); if (pw_problem((string)$in['password'], $u['username'])) ins('meta', ['k' => 'weakpw:' . $u['id'], 'v' => '1']);
            q('DELETE FROM sessions WHERE expires_at<?', [now()]);
            Ctx::$user = $u; $sess = create_session($u); Ctx::$company = val('SELECT company_id FROM sessions WHERE token_hash=?', [hash('sha256', $sess['token'])]);
            audit('login', 'user', $u['id']);
            out($sess);
        case 'pass_login':
            $code = strtoupper(trim((string)($in['code'] ?? '')));
            $ip = $_SERVER['REMOTE_ADDR'] ?? '';
            if ((int)val("SELECT COUNT(*) FROM audit WHERE action='pass_failed' AND ip=? AND at>?", [$ip, gmdate('Y-m-d H:i:s', time() - 600)]) >= 10) fail('too_many_attempts', 429);
            $p = one('SELECT * FROM access_passes WHERE code=?', [$code]);
            if (!$p || $p['revoked']) { audit('pass_failed', 'pass', $code); fail('pass_invalid', 401); }
            if ($p['expires_at'] && $p['expires_at'] < now()) fail('pass_ended', 401);
            if ((int)$p['uses'] >= (int)$p['max_uses']) fail('pass_used', 401);
            if (!$p['expires_at'] || $p['start_on_use']) {
                if (!$p['first_used_at']) { $exp = gmdate('Y-m-d H:i:s', time() + 60 * (int)$p['minutes']); q('UPDATE access_passes SET expires_at=?, first_used_at=? WHERE id=?', [$exp, now(), $p['id']]); $p['expires_at'] = $exp; }
            }
            $p['user_id'] = pass_user($p);
            q('UPDATE access_passes SET uses=uses+1 WHERE id=?', [$p['id']]);
            $u = one('SELECT * FROM users WHERE id=?', [$p['user_id']]);
            Ctx::$user = $u; Ctx::$company = $p['company_id'];
            audit('pass_login', 'pass', $p['id'], ['label' => $p['label']]);
            out(create_session($u, $p, $p['company_id']));
        case 'public_catalog':
            $co = (string)($in['company'] ?? '');
            Ctx::$company = $co;
            if (!one('SELECT 1 FROM companies WHERE id=? AND active=1', [$co]) || empty(settings($co)['public_catalog'])) fail('catalog_disabled', 404);
            $items = [];
            foreach (rec_list('product') as $p) { if (empty($p['active']) || !empty($p['ingredient']) || !empty($p['hidden_online'])) continue;
                $items[] = ['id' => $p['id'], 'name' => $p['name'], 'category' => $p['category'] ?? '', 'brand' => $p['brand'] ?? '', 'price' => (float)$p['price'], 'image' => $p['image'] ?? '', 'in_stock' => in_array($p['type'] ?? 'stock', ['service', 'recipe']) ? true : onhand($p['id']) > 0]; }
            out(['company' => settings($co)['company_display'], 'currency' => base_cur(), 'items' => $items]);
    }

    // Kaya Plus (kx): FIB payments, statement links — public endpoints
    if (str_starts_with($r, 'kx_pub_') && is_file(__DIR__ . '/lib/kx.php')) { require_once __DIR__ . '/lib/kx.php'; kx_public($r, $in); fail('unknown_action', 404); }
    // ---------- authenticated ----------
    authenticate();
    if (str_starts_with($r, 'kx_') && is_file(__DIR__ . '/lib/kx.php')) { require_once __DIR__ . '/lib/kx.php'; kx_route($r, $in); fail('unknown_action', 404); }
    switch ($r) {
        case 'logout':
            q('DELETE FROM sessions WHERE token_hash=?', [Ctx::$session['token_hash']]); out(true);
        case 'boot':
            $companies = all('SELECT id, name, base_currency, is_demo FROM companies WHERE active=1 ORDER BY created_at');
            $mine = jdec(Ctx::$user['company_ids']);
            if (!in_array('*', Ctx::$perms, true)) $companies = array_values(array_filter($companies, fn($c) => in_array($c['id'], $mine, true)));
            $rates = []; foreach (settings()['currencies'] as $c) { try { $rates[$c] = fx_rate($c); } catch (Throwable $e) { $rates[$c] = null; } }
            $pass = Ctx::$session['pass_id'] ? one('SELECT label, expires_at FROM access_passes WHERE id=?', [Ctx::$session['pass_id']]) : null;
            out(['user' => user_public(Ctx::$user), 'perms' => Ctx::$perms, 'max_discount' => Ctx::$maxDiscount, 'company' => cid(), 'companies' => $companies,
                'settings' => settings(), 'branches' => rec_list('branch'), 'warehouses' => rec_list('warehouse'), 'cashboxes' => rec_list('cashbox'),
                'accounts' => all('SELECT code, name, name_en, type, parent FROM accounts WHERE company_id=? ORDER BY code', [cid()]), 'rates' => $rates,
                'session_expires' => Ctx::$session['expires_at'], 'weak_password' => (bool)val('SELECT 1 FROM meta WHERE k=?', ['weakpw:' . Ctx::$user['id']]), 'server_time' => now(), 'pass' => $pass, 'version' => KAYA_VERSION,
                'shift' => one("SELECT id, opened_at, opening FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']])]);
        case 'switch_company':
            $c = (string)$in['company'];
            if (!in_array('*', Ctx::$perms, true) && !in_array($c, jdec(Ctx::$user['company_ids']), true)) fail('permission_denied', 403);
            if (Ctx::$session['pass_id']) fail('permission_denied', 403);
            q('UPDATE sessions SET company_id=? WHERE token_hash=?', [$c, Ctx::$session['token_hash']]);
            $k = 'lastco:' . Ctx::$user['id']; if (val('SELECT 1 FROM meta WHERE k=?', [$k])) q('UPDATE meta SET v=? WHERE k=?', [$c, $k]); else ins('meta', ['k' => $k, 'v' => $c]);
            out(true);
        case 'verify_password':
            if (Ctx::$session['pass_id']) out(true);
            if (!password_verify((string)($in['password'] ?? ''), Ctx::$user['pass_hash'])) { audit('unlock_failed', 'user', Ctx::$user['id']); fail('login_invalid', 401); }
            out(true);
        case 'system_info':
            need('admin.settings');
            out(['version' => KAYA_VERSION, 'php' => PHP_VERSION, 'driver' => cfg('db_driver'), 'db_size' => cfg('db_driver') === 'sqlite' && is_file(cfg('db_path')) ? filesize(cfg('db_path')) : null,
                'counts' => ['docs' => (int)val('SELECT COUNT(*) FROM docs WHERE company_id=?', [cid()]), 'products' => (int)val("SELECT COUNT(*) FROM records WHERE company_id=? AND entity='product' AND deleted=0", [cid()]), 'customers' => (int)val("SELECT COUNT(*) FROM records WHERE company_id=? AND entity='customer' AND deleted=0", [cid()]), 'users' => (int)val("SELECT COUNT(*) FROM users WHERE username NOT LIKE 'pass:%'"), 'sessions' => (int)val('SELECT COUNT(*) FROM sessions WHERE expires_at>?', [now()]), 'audit' => (int)val('SELECT COUNT(*) FROM audit')],
                'server_time' => now(), 'timezone' => date_default_timezone_get(),
                'db_check' => cfg('db_driver') === 'sqlite' ? (string)val('PRAGMA quick_check') : 'ok',
                'backups' => cfg('db_driver') === 'sqlite' ? array_map(fn($f) => ['file' => basename($f), 'size' => filesize($f)], array_reverse(glob(dirname((string)cfg('db_path')) . '/backups/kaya-*.sqlite') ?: [])) : [],
                'schema' => val("SELECT v FROM meta WHERE k='schema_version'"), 'queue_api' => 'sync+changes', 'owner' => KAYA_OWNER]);
        case 'me_password':
            if (Ctx::$session['pass_id']) fail('permission_denied', 403);
            if (!password_verify((string)$in['old'], Ctx::$user['pass_hash'])) fail('password_invalid'); need_strong_pw((string)$in['new'], Ctx::$user['username']);
            q('DELETE FROM meta WHERE k=?', ['weakpw:' . Ctx::$user['id']]);
            q('UPDATE users SET pass_hash=? WHERE id=?', [password_hash((string)$in['new'], PASSWORD_DEFAULT), Ctx::$user['id']]); audit('password_change', 'user', Ctx::$user['id']); out(true);

        // ---------- master data ----------
        case 'list':
            $e = (string)$in['entity']; entity_ok($e); if (ENTITY_PERMS[$e][0]) need(ENTITY_PERMS[$e][0]);
            $rows = array_map(fn($d) => scrub($e, $d), rec_list($e, (string)($in['q'] ?? ''), $e === 'product' ? max(100, min(30000, (int)($in['limit'] ?? 20000))) : 10000));
            if ($e === 'product' && !empty($in['with_stock'])) {
                $q = []; foreach (all('SELECT product_id, SUM(qty) q FROM stock_moves WHERE company_id=?' . (!empty($in['warehouse_id']) ? ' AND warehouse_id=?' : '') . ' GROUP BY product_id', !empty($in['warehouse_id']) ? [cid(), $in['warehouse_id']] : [cid()]) as $x) $q[$x['product_id']] = (float)$x['q'];
                foreach ($rows as &$row) $row['_stock'] = $q[$row['id']] ?? 0;
            }
            out($rows);
        case 'get':
            $d = rec_get((string)$in['id']); if (!$d) fail('not_found', 404); $e = $d['_entity']; if (ENTITY_PERMS[$e][0] ?? null) need(ENTITY_PERMS[$e][0]); out(scrub($e, $d));
        case 'save':
            $e = (string)$in['entity']; entity_ok($e); if (ENTITY_PERMS[$e][1]) need(ENTITY_PERMS[$e][1]);
            $data = (array)$in['data'];
            if ($e === 'product' && !can('cost.view')) unset($data['cost']);
            if ($e === 'product' && (array_key_exists('name', $data) ? trim((string)$data['name']) === '' : !(!empty($data['id']) && rec_get((string)$data['id'], 'product')))) fail('name_required'); // 21.9.1: an update of an existing product may send only the changed fields
            if ($e === 'product' && !empty($data['barcode'])) foreach (rec_list('product') as $p) if (($p['barcode'] ?? '') === $data['barcode'] && $p['id'] !== ($data['id'] ?? '')) fail('barcode_duplicate');
            out(scrub($e, rec_save($e, $data)));
        case 'save_many':
            $e = (string)$in['entity']; entity_ok($e); if (ENTITY_PERMS[$e][1]) need(ENTITY_PERMS[$e][1]);
            db()->beginTransaction(); $n = 0; foreach ((array)$in['rows'] as $row) { rec_save($e, (array)$row, false); $n++; } db()->commit();
            audit('import', $e, '', ['rows' => $n]); out(['saved' => $n]);
        case 'delete':
            $d = rec_get((string)$in['id']); if (!$d) fail('not_found', 404); $e = $d['_entity']; if (ENTITY_PERMS[$e][1] ?? null) need(ENTITY_PERMS[$e][1]);
            if ($e === 'product' && val('SELECT 1 FROM stock_moves WHERE product_id=? LIMIT 1', [$d['id']])) { rec_save('product', ['id' => $d['id'], 'active' => false, 'archived' => true]); out(['archived' => true]); }
            if (in_array($e, ['customer', 'supplier'], true) && val('SELECT 1 FROM journal WHERE party_id=? LIMIT 1', [$d['id']])) fail('has_transactions');
            q('UPDATE records SET deleted=1, updated_at=? WHERE id=?', [now(), $d['id']]); audit('delete', $e, $d['id'], ['name' => $d['name'] ?? '']); out(true);

        // ---------- stock helpers ----------
        case 'stock_detail':
            need('inventory.view');
            $pid = (string)$in['product_id'];
            $by = all("SELECT warehouse_id, batch, expiry, serial, SUM(qty) q FROM stock_moves WHERE company_id=? AND product_id=? GROUP BY warehouse_id, batch, expiry, serial HAVING SUM(qty)<>0 ORDER BY expiry", [cid(), $pid]);
            $hist = all("SELECT m.date, m.qty, m.batch, m.serial, m.warehouse_id, d.number, d.type, d.id doc_id" . (can('cost.view') ? ', m.cost_base' : '') . " FROM stock_moves m LEFT JOIN docs d ON d.id=m.doc_id WHERE m.company_id=? AND m.product_id=? ORDER BY m.date DESC, d.created_at DESC LIMIT 200", [cid(), $pid]);
            out(['by' => $by, 'history' => $hist, 'avg_cost' => can('cost.view') ? avg_cost($pid) : null, 'onhand' => onhand($pid)]);
        case 'serial_lookup':
            need('inventory.view');
            $s = trim((string)$in['serial']);
            $rows = all("SELECT m.date, m.qty, m.product_id, m.warehouse_id, d.number, d.type, d.id doc_id, d.party_id FROM stock_moves m LEFT JOIN docs d ON d.id=m.doc_id WHERE m.company_id=? AND m.serial=? ORDER BY m.date, d.created_at", [cid(), $s]);
            foreach ($rows as &$x) { $x['product'] = rec_get($x['product_id'])['name'] ?? ''; $x['party'] = $x['party_id'] ? (rec_get($x['party_id'])['name'] ?? '') : ''; }
            out(['rows' => $rows, 'in_stock' => array_sum(array_column($rows, 'qty')) > 0]);
        case 'available_serials':
            need('inventory.view');
            out(array_column(all("SELECT serial FROM stock_moves WHERE company_id=? AND product_id=? AND serial<>''" . (!empty($in['warehouse_id']) ? ' AND warehouse_id=?' : '') . " GROUP BY serial HAVING SUM(qty)>0 ORDER BY serial", array_values(array_filter([cid(), (string)$in['product_id'], $in['warehouse_id'] ?? null]))), 'serial'));

        // ---------- documents ----------
        case 'post':
            out(post_doc((array)$in['doc']));
        case 'sync':
            $res = [];
            $home = Ctx::$company; $mine = jdec(Ctx::$user['company_ids']);
            foreach (array_slice((array)$in['docs'], 0, 100) as $d) { $d = (array)$d; $co = (string)($d['_company'] ?? ''); unset($d['_company'], $d['_queued_at']);
                Ctx::$company = ($co !== '' && (in_array($co, $mine, true) || in_array('*', Ctx::$perms, true)) && !Ctx::$session['pass_id']) ? $co : $home;
                try { $x = post_doc((array)$d); $res[] = ['client_uuid' => $d['client_uuid'] ?? null, 'ok' => true, 'id' => $x['id'], 'number' => $x['number'], 'duplicate' => !empty($x['duplicate'])]; }
                catch (ApiError $e) { $res[] = ['client_uuid' => $d['client_uuid'] ?? null, 'ok' => false, 'error' => $e->getMessage()]; } }
            Ctx::$company = $home; out($res);
        case 'changes': // delta pull for offline devices: records changed since a server timestamp
            $since = (string)($in['since'] ?? '1970-01-01 00:00:00'); $out = ['server_time' => now(), 'entities' => []];
            foreach (array_intersect((array)($in['entities'] ?? ['product', 'customer', 'supplier']), array_keys(ENTITY_PERMS)) as $e) {
                if (ENTITY_PERMS[$e][0] && !can(ENTITY_PERMS[$e][0])) continue;
                $rows = all('SELECT id, data, updated_at, deleted FROM records WHERE company_id=? AND entity=? AND updated_at>? ORDER BY updated_at LIMIT 5000', [cid(), $e, $since]);
                $out['entities'][$e] = ['upsert' => array_values(array_map(function ($r) use ($e) { $d = jdec($r['data']); $d['id'] = $r['id']; $d['_updated'] = $r['updated_at']; return scrub($e, $d); }, array_filter($rows, fn($r) => !(int)$r['deleted']))),
                    'deleted' => array_values(array_column(array_filter($rows, fn($r) => (int)$r['deleted']), 'id'))];
            }
            out($out);
        case 'docs':
            $types = array_filter(explode(',', (string)($in['types'] ?? '')));
            $salesT = ['sale', 'sale_return', 'quote', 'order', 'kot', 'delivery_note']; $purT = ['purchase', 'purchase_return', 'po'];
            foreach ($types ?: ['*'] as $t) { if (in_array($t, $salesT)) { if (!can('sales.view') && !can('pos.sell')) need('sales.view'); } elseif (in_array($t, $purT)) need('purchases.view'); else if (!can('accounting.view') && !can('cash.view') && !can('inventory.view')) need('accounting.view'); }
            $w = 'company_id=?'; $p = [cid()];
            if ($types) { $w .= ' AND type IN (' . implode(',', array_fill(0, count($types), '?')) . ')'; $p = array_merge($p, $types); }
            if (!empty($in['from'])) { $w .= ' AND date>=?'; $p[] = $in['from']; }
            if (!empty($in['to'])) { $w .= ' AND date<=?'; $p[] = $in['to']; }
            if (!empty($in['party_id'])) { $w .= ' AND party_id=?'; $p[] = $in['party_id']; }
            if (!empty($in['status'])) { $w .= ' AND status IN (' . implode(',', array_fill(0, count(explode(',', $in['status'])), '?')) . ')'; $p = array_merge($p, explode(',', $in['status'])); }
            if (!empty($in['q'])) { $w .= ' AND (number LIKE ? OR data LIKE ?)'; $p[] = '%' . $in['q'] . '%'; $p[] = '%' . $in['q'] . '%'; }
            if (!can('sales.view') && can('pos.sell')) { $w .= ' AND user_id=?'; $p[] = Ctx::$user['id']; }
            $lim = min(1000, (int)($in['limit'] ?? 300));
            $rows = all("SELECT id, type, number, date, party_id, currency, rate, total, total_base, paid_base, status, user_id, created_at, data FROM docs WHERE $w ORDER BY created_at DESC LIMIT $lim", $p);
            foreach ($rows as &$x) { $d = jdec($x['data']); $x['party_name'] = $d['party_name'] ?? ''; $x['user_name'] = $d['user_name'] ?? ''; $x['table'] = $d['table'] ?? null; $x['note'] = $d['note'] ?? '';
                $x['due_date'] = $d['due_date'] ?? ''; $x['site'] = $d['meta']['site'] ?? ''; $x['gold'] = $d['meta']['gold'] ?? null;
                if (in_array($x['type'], ['kot', 'order', 'quote', 'po']) || !empty($in['with_lines'])) { $x['lines'] = $d['lines'] ?? []; if (!can('cost.view')) foreach ($x['lines'] as &$__l) { unset($__l['cost_base'], $__l['unit_cost_base']); } unset($__l); }
                unset($x['data']); }
            out($rows);
        case 'doc':
            $d = doc_get((string)$in['id']);
            $salesT = ['sale', 'sale_return', 'quote', 'order', 'kot']; if (in_array($d['type'], $salesT) && !can('sales.view') && !($d['user_id'] === Ctx::$user['id'])) need('sales.view');
            out($d);
        case 'void':
            out(void_doc((string)$in['id'], (string)($in['reason'] ?? '')));
        case 'doc_status':
            $d = one('SELECT * FROM docs WHERE id=? AND company_id=?', [(string)$in['id'], cid()]); if (!$d) fail('doc_not_found', 404);
            if (!in_array($d['type'], NON_POSTING, true)) fail('status_locked');
            if (!can('pos.sell') && !can('sales.create') && !can('purchases.create')) fail('permission_denied', 403);
            $data = jdec($d['data']);
            if (isset($in['lines'])) $data['lines'] = (array)$in['lines'];
            q('UPDATE docs SET status=?, data=? WHERE id=?', [(string)($in['status'] ?? $d['status']), jd($data), $d['id']]);
            audit('status', $d['type'], $d['id'], ['status' => $in['status'] ?? null]); out(true);

        // ---------- accounting / fx ----------
        case 'account_save':
            need('accounting.journal');
            $code = trim((string)$in['code']); if (!$code) fail('code_required');
            if ($ex = one('SELECT * FROM accounts WHERE company_id=? AND code=?', [cid(), $code])) q('UPDATE accounts SET name=?, name_en=? WHERE id=?', [$in['name'], $in['name_en'] ?? '', $ex['id']]);
            else ins('accounts', ['id' => uid(), 'company_id' => cid(), 'code' => $code, 'name' => (string)$in['name'], 'name_en' => (string)($in['name_en'] ?? ''), 'type' => (string)$in['type'], 'parent' => (string)($in['parent'] ?? ''), 'system' => 0]);
            audit('account_save', 'account', $code); out(true);
        case 'fx_save':
            need('fx.manage');
            $c = strtoupper((string)$in['currency']); if ($c === base_cur()) fail('base_currency');
            ins('fx_rates', ['id' => uid(), 'company_id' => cid(), 'currency' => $c, 'rate' => (float)$in['rate'], 'buy' => (float)($in['buy'] ?? $in['rate']), 'sell' => (float)($in['sell'] ?? $in['rate']), 'date' => (string)($in['date'] ?? today()), 'source' => (string)($in['source'] ?? 'manual'), 'user_id' => Ctx::$user['id']]);
            $s = settings(); if (!in_array($c, $s['currencies'])) set_settings(['currencies' => array_values(array_merge($s['currencies'], [$c]))]);
            $b = $s['fx_board']; $b[$c] = ['buy' => (float)($in['buy'] ?? $in['rate']), 'sell' => (float)($in['sell'] ?? $in['rate'])]; set_settings(['fx_board' => $b]);
            audit('fx_rate', 'fx', $c, ['rate' => $in['rate']]); out(true);
        case 'fx_history':
            out(all('SELECT currency, rate, buy, sell, date, source FROM fx_rates WHERE company_id=? ORDER BY date DESC, id DESC LIMIT 300', [cid()]));
        case 'report':
            $name = (string)$in['name'];
            $from = (string)($in['from'] ?? date('Y-m-01')); $to = (string)($in['to'] ?? today());
            $pm = ['trial_balance' => 'accounting.view', 'pl' => 'accounting.view', 'balance_sheet' => 'accounting.view', 'ledger' => 'accounting.view', 'stock' => 'inventory.view',
                'batches' => 'inventory.view', 'parties' => null, 'statement' => null, 'aging' => 'reports.view', 'sales' => 'reports.view', 'cash' => 'cash.view', 'eod' => 'reports.view', 'reorder' => 'inventory.view', 'voids' => 'reports.view', 'dashboard' => 'dashboard.view', 'integrity' => 'accounting.view', 'shift' => null];
            if (!array_key_exists($name, $pm)) fail('unknown_report');
            if ($pm[$name]) need($pm[$name]);
            if (in_array($name, ['parties', 'statement'])) { if (!can('customers.view') && !can('suppliers.view') && !can('accounting.view')) need('customers.view'); }
            switch ($name) {
                case 'trial_balance': out(rpt_trial_balance($from, $to));
                case 'pl': out(rpt_pl($from, $to));
                case 'balance_sheet': out(rpt_balance_sheet($to));
                case 'ledger': out(rpt_ledger((string)$in['account'], $from, $to));
                case 'stock': out(rpt_stock($in['warehouse_id'] ?? null));
                case 'batches': out(rpt_batches((int)($in['days'] ?? 90)));
                case 'parties': out(rpt_parties(in_array($in['kind'] ?? '', ['customer', 'supplier', 'employee']) ? $in['kind'] : 'customer'));
                case 'statement': out(rpt_statement((string)$in['party_id']));
                case 'aging': out(rpt_aging(($in['kind'] ?? '') === 'supplier' ? 'supplier' : 'customer'));
                case 'sales': out(rpt_sales($from, $to));
                case 'cash': out(rpt_cash());
                case 'dashboard': out(rpt_dashboard());
                case 'integrity': out(rpt_integrity());
                case 'shift': out(rpt_shift((string)$in['id']));
                case 'eod': out(rpt_eod((string)($in['date'] ?? today()), (string)($in['to'] ?? ($in['date'] ?? today()))));
                case 'reorder': out(rpt_reorder($in['warehouse_id'] ?? null));
                case 'voids': out(rpt_voids($from, $to));
            }
            break;

        // ---------- shifts ----------
        case 'notifications':
            out(rpt_notifications());
        case 'shift_open':
            if (one("SELECT 1 FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']])) fail('shift_already_open');
            $id = uid();
            ins('shifts', ['id' => $id, 'company_id' => cid(), 'user_id' => Ctx::$user['id'], 'user_name' => Ctx::$user['name'], 'cashbox_ids' => jd(array_keys((array)$in['opening'])), 'opened_at' => now(),
                'closed_at' => null, 'opening' => jd((array)$in['opening']), 'expected' => '{}', 'counted' => '{}', 'status' => 'open', 'note' => '']);
            audit('shift_open', 'shift', $id, $in['opening']); out(['id' => $id]);
        case 'shift_close':
            $s = one("SELECT * FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']]); if (!$s) fail('no_open_shift');
            $exp = shift_expected($s); $cnt = array_map('floatval', (array)$in['counted']);
            q("UPDATE shifts SET status='closed', closed_at=?, expected=?, counted=?, note=? WHERE id=?", [now(), jd($exp), jd($cnt), (string)($in['note'] ?? ''), $s['id']]);
            $diff = []; foreach ($exp as $k => $v) $diff[$k] = r2(($cnt[$k] ?? 0) - $v);
            audit('shift_close', 'shift', $s['id'], ['diff' => $diff]); out(['id' => $s['id'], 'expected' => $exp, 'counted' => $cnt, 'diff' => $diff]);
        case 'shifts':
            if (!can('cash.view')) { out(all('SELECT * FROM shifts WHERE company_id=? AND user_id=? ORDER BY opened_at DESC LIMIT 50', [cid(), Ctx::$user['id']])); }
            out(all('SELECT * FROM shifts WHERE company_id=? ORDER BY opened_at DESC LIMIT 200', [cid()]));

        // ---------- admin: users, roles, passes, sessions ----------
        case 'users':
            need('admin.users'); out(array_map('user_public', all("SELECT * FROM users WHERE username NOT LIKE 'pass:%' ORDER BY created_at")));
        case 'user_save':
            need('admin.users');
            $d = (array)$in['data']; $id = (string)($d['id'] ?? '');
            if (!one('SELECT 1 FROM roles WHERE id=?', [(string)$d['role_id']])) fail('role_invalid');
            if ($d['role_id'] === 'owner' && !in_array('*', Ctx::$perms, true)) fail('permission_denied', 403);
            $row = ['name' => (string)$d['name'], 'role_id' => (string)$d['role_id'], 'company_ids' => jd(array_values((array)($d['company_ids'] ?? [cid()]))), 'lang' => (string)($d['lang'] ?? 'ckb'), 'active' => !empty($d['active']) ? 1 : 0];
            if (!empty($d['password'])) { need_strong_pw((string)$d['password'], (string)($d['username'] ?? '')); $row['pass_hash'] = password_hash((string)$d['password'], PASSWORD_DEFAULT); }
            if ($id) { if ($id === Ctx::$user['id'] && !$row['active']) fail('cannot_disable_self'); upd('users', $row, 'id=?', [$id]); if (!$row['active']) q('DELETE FROM sessions WHERE user_id=?', [$id]); }
            else { if (empty($d['password'])) fail('password_required'); if (one('SELECT 1 FROM users WHERE username=?', [(string)$d['username']])) fail('username_taken');
                $id = uid(); ins('users', array_merge($row, ['id' => $id, 'username' => trim((string)$d['username']), 'created_at' => now(), 'failed' => 0])); }
            audit('user_save', 'user', $id, ['name' => $row['name'], 'role' => $row['role_id'], 'active' => $row['active']]); out(true);
        case 'roles':
            if (!can('admin.roles') && !can('admin.users') && !can('admin.passes')) need('admin.roles');
            out(['roles' => array_map(fn($x) => array_merge($x, ['perms' => jdec($x['perms'])]), all('SELECT * FROM roles ORDER BY system DESC, name')), 'all_perms' => PERMS]);
        case 'role_save':
            need('admin.roles');
            $id = (string)($in['id'] ?? '') ?: 'r' . uid(); if ($id === 'owner') fail('owner_locked');
            $perms = array_values(array_intersect((array)$in['perms'], PERMS));
            if (one('SELECT 1 FROM roles WHERE id=?', [$id])) upd('roles', ['name' => (string)$in['name'], 'perms' => jd($perms), 'max_discount' => (float)($in['max_discount'] ?? 0)], 'id=?', [$id]);
            else ins('roles', ['id' => $id, 'name' => (string)$in['name'], 'perms' => jd($perms), 'max_discount' => (float)($in['max_discount'] ?? 0), 'system' => 0]);
            audit('role_save', 'role', $id, ['perms' => count($perms)]); out(true);
        case 'passes':
            need('admin.passes');
            $rows = all('SELECT p.id, p.code, p.label, p.role_id, p.company_id, p.minutes, p.start_on_use, p.expires_at, p.max_uses, p.uses, p.revoked, p.created_at, p.first_used_at, p.username, p.note, c.name company_name, r.name role_name FROM access_passes p LEFT JOIN companies c ON c.id=p.company_id LEFT JOIN roles r ON r.id=p.role_id ORDER BY p.created_at DESC LIMIT 300');
            foreach ($rows as &$x) { $x['active_sessions'] = $x['revoked'] ? 0 : (int)val('SELECT COUNT(*) FROM sessions WHERE pass_id=? AND expires_at>?', [$x['id'], now()]);
                $x['state'] = $x['revoked'] ? 'revoked' : ($x['expires_at'] && $x['expires_at'] < now() ? 'expired' : ($x['first_used_at'] ? 'active' : 'unused')); }
            out(['passes' => $rows, 'server_time' => now()]);
        case 'pass_create':
            need('admin.passes');
            $min = max(5, min(60 * 24 * 60, (int)($in['minutes'] ?? 180)));
            $role = (string)($in['role_id'] ?? 'demo'); if ($role === 'owner') fail('owner_not_allowed_for_pass');
            if (!one('SELECT 1 FROM roles WHERE id=?', [$role])) fail('role_invalid');
            $co = (string)($in['company_id'] ?? cid());
            $count = max(1, min(25, (int)($in['count'] ?? 1)));
            $startOnUse = !array_key_exists('start_on_use', $in) || !empty($in['start_on_use']) ? 1 : 0;
            $made = [];
            $alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $low = 'abcdefghjkmnpqrstuvwxyz23456789';
            for ($n = 0; $n < $count; $n++) {
                $code = ''; for ($i = 0; $i < 10; $i++) $code .= $alpha[random_int(0, strlen($alpha) - 1)]; $code = substr($code, 0, 5) . '-' . substr($code, 5);
                do { $un = 'demo-'; for ($i = 0; $i < 6; $i++) $un .= $low[random_int(0, strlen($low) - 1)]; } while (val('SELECT 1 FROM access_passes WHERE username=?', [$un]));
                $pw = demo_password();
                $label = trim((string)($in['label'] ?? '')); if ($count > 1) $label = ($label ?: 'Demo') . ' #' . ($n + 1);
                $id = uid();
                ins('access_passes', ['id' => $id, 'code' => $code, 'label' => $label, 'role_id' => $role, 'company_id' => $co, 'minutes' => $min, 'start_on_use' => $startOnUse,
                    'expires_at' => $startOnUse ? null : gmdate('Y-m-d H:i:s', time() + 60 * $min), 'max_uses' => max(1, min(10, (int)($in['max_uses'] ?? 2))), 'uses' => 0, 'revoked' => 0,
                    'created_by' => Ctx::$user['id'], 'created_at' => now(), 'first_used_at' => null, 'user_id' => null, 'username' => $un, 'pass_hash' => password_hash($pw, PASSWORD_DEFAULT), 'note' => mb_substr((string)($in['note'] ?? ''), 0, 250)]);
                $made[] = ['id' => $id, 'code' => $code, 'username' => $un, 'password' => $pw, 'label' => $label, 'minutes' => $min, 'expires_at' => $startOnUse ? null : gmdate('Y-m-d H:i:s', time() + 60 * $min)];
            }
            audit('pass_create', 'pass', $made[0]['id'], ['label' => $in['label'] ?? '', 'minutes' => $min, 'role' => $role, 'count' => $count]);
            out(count($made) === 1 ? $made[0] : ['bulk' => $made]);
        case 'pass_end_all':
            need('admin.passes');
            $n = (int)val("SELECT COUNT(*) FROM access_passes WHERE revoked=0 AND (expires_at IS NULL OR expires_at>?)", [now()]);
            q("UPDATE access_passes SET revoked=1 WHERE revoked=0 AND (expires_at IS NULL OR expires_at>?)", [now()]);
            audit('pass_end_all', 'pass', '', ['count' => $n]); out(['ended' => $n]);
        case 'pass_reset_password':
            need('admin.passes');
            $pw = demo_password();
            q('UPDATE access_passes SET pass_hash=? WHERE id=?', [password_hash($pw, PASSWORD_DEFAULT), (string)$in['id']]);
            audit('pass_reset_password', 'pass', (string)$in['id']); out(['password' => $pw]);
        case 'pass_revoke':
            need('admin.passes');
            q('UPDATE access_passes SET revoked=1 WHERE id=?', [(string)$in['id']]); // sessions end on their next request with 'pass_ended'
            audit('pass_revoke', 'pass', (string)$in['id']); out(true);
        case 'pass_extend':
            need('admin.passes');
            $p = one('SELECT * FROM access_passes WHERE id=?', [(string)$in['id']]); if (!$p) fail('not_found', 404);
            $base = max(time(), $p['expires_at'] ? strtotime($p['expires_at'] . ' UTC') : time());
            $exp = gmdate('Y-m-d H:i:s', $base + 60 * (int)$in['minutes']);
            q('UPDATE access_passes SET expires_at=?, revoked=0 WHERE id=?', [$exp, $p['id']]); q('UPDATE sessions SET expires_at=? WHERE pass_id=?', [$exp, $p['id']]);
            audit('pass_extend', 'pass', $p['id'], ['minutes' => $in['minutes']]); out(true);
        case 'sessions':
            need('admin.users');
            out(all('SELECT s.token_hash, s.user_id, s.pass_id, s.company_id, s.expires_at, s.created_at, s.last_seen, s.ip, s.ua, u.name, u.username, p.label pass_label, p.revoked pass_revoked FROM sessions s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN access_passes p ON p.id=s.pass_id WHERE s.expires_at>? ORDER BY s.last_seen DESC', [now()]));
        case 'session_kill':
            need('admin.users');
            if (!empty($in['user_id'])) q('DELETE FROM sessions WHERE user_id=?', [(string)$in['user_id']]); else q('DELETE FROM sessions WHERE token_hash=?', [(string)$in['token_hash']]);
            audit('session_kill', 'session', (string)($in['user_id'] ?? substr((string)($in['token_hash'] ?? ''), 0, 10))); out(true);
        case 'audit':
            need('admin.audit');
            $w = 'company_id=? OR company_id IS NULL'; $p = [cid()];
            if (!empty($in['q'])) { $w = "($w) AND (action LIKE ? OR entity LIKE ? OR user_name LIKE ? OR detail LIKE ?)"; array_push($p, "%{$in['q']}%", "%{$in['q']}%", "%{$in['q']}%", "%{$in['q']}%"); }
            foreach (['user_name' => 'user', 'entity' => 'entity', 'action' => 'action'] as $__col => $__k) if (!empty($in[$__k])) { $w = "($w) AND $__col=?"; $p[] = (string)$in[$__k]; }
            if (!empty($in['from'])) { $w = "($w) AND at>=?"; $p[] = substr((string)$in['from'], 0, 10) . ' 00:00:00'; }
            if (!empty($in['to'])) { $w = "($w) AND at<=?"; $p[] = substr((string)$in['to'], 0, 10) . ' 23:59:59'; }
            if (!empty($in['limit']) && (int)$in['limit'] !== 500) { $__lim = max(50, min(5000, (int)$in['limit'])); out(all("SELECT * FROM audit WHERE $w ORDER BY at DESC LIMIT $__lim", $p)); }
            out(all("SELECT * FROM audit WHERE $w ORDER BY at DESC LIMIT 500", $p));

        // ---------- settings / companies / backup ----------
        case 'settings_save':
            need('admin.settings');
            $d = (array)$in['data']; unset($d['base_currency']);
            if (isset($d['logo']) && strlen((string)$d['logo']) > 400000) fail('logo_too_large');
            if (isset($d['brand_color']) && !preg_match('/^#[0-9a-f]{6}$/i', (string)$d['brand_color'])) unset($d['brand_color']);
            foreach (['session_hours' => [1, 720], 'idle_lock_minutes' => [0, 240], 'min_password' => [6, 64], 'pos_require_customer_over' => [0, 1e12]] as $k => [$lo, $hi]) if (isset($d[$k])) $d[$k] = max($lo, min($hi, (float)$d[$k]));
            foreach (['pos_quick_cash', 'demo_presets'] as $k) if (isset($d[$k])) $d[$k] = array_values(array_slice(array_filter(array_map('floatval', (array)$d[$k]), fn($v) => $v > 0), 0, 8));
            if (isset($d['numbering'])) $d['numbering'] = (object)array_map(fn($v) => substr(preg_replace('/[^A-Za-z0-9\-_\/]/', '', (string)$v), 0, 12), array_filter((array)$d['numbering']));
            if (isset($d['industries'])) $d['industries'] = array_values(array_intersect((array)$d['industries'], array_keys(INDUSTRIES)));
            set_settings($d); audit('settings', 'settings', cid(), array_keys($d)); out(settings());
        case 'company_save':
            need('admin.settings'); if (!in_array('*', Ctx::$perms, true)) fail('permission_denied', 403);
            if (!empty($in['id'])) { upd('companies', ['name' => (string)$in['name'], 'active' => !empty($in['active']) ? 1 : 0], 'id=?', [(string)$in['id']]); out(true); }
            $id = create_company((string)$in['name'], (string)($in['base_currency'] ?? 'IQD'), false, (array)($in['industries'] ?? ['retail']));
            $ids = jdec(Ctx::$user['company_ids']); $ids[] = $id; q('UPDATE users SET company_ids=? WHERE id=?', [jd($ids), Ctx::$user['id']]);
            audit('company_create', 'company', $id); out(['id' => $id]);
        case 'demo_reset':
            if (!in_array('*', Ctx::$perms, true)) fail('permission_denied', 403);
            $co = one('SELECT * FROM companies WHERE id=? AND is_demo=1', [(string)$in['company_id']]); if (!$co) fail('not_demo_company');
            reseed_demo($co, Ctx::$user['id']);
            audit('demo_reset', 'company', $co['id']); out(true);
        case 'backup':
            need('admin.backup');
            $tables = ['meta', 'companies', 'roles', 'users', 'access_passes', 'records', 'accounts', 'docs', 'stock_moves', 'item_costs', 'journal', 'cash_moves', 'fx_positions', 'fx_rates', 'shifts', 'audit'];
            $dump = ['kaya_backup' => KAYA_VERSION, 'created_at' => now(), 'tables' => []];
            foreach ($tables as $t) $dump['tables'][$t] = all("SELECT * FROM $t");
            audit('backup', 'system', ''); out($dump);
        case 'restore':
            need('admin.backup'); if (!in_array('*', Ctx::$perms, true)) fail('permission_denied', 403);
            $b = (array)$in['backup']; if (empty($b['kaya_backup']) || empty($b['tables']['users'])) fail('backup_invalid');
            if (empty($b['tables']['records']) || empty($b['tables']['companies'])) fail('backup_invalid');
            if (cfg('db_driver') !== 'mysql') { try { $__bd = dirname((string)cfg('db_path')) . '/backups'; if (!is_dir($__bd)) @mkdir($__bd, 0700, true); db()->exec('VACUUM INTO ' . db()->quote($__bd . '/kaya-before-restore-' . date('Ymd-His') . '.sqlite')); } catch (Throwable $__e) { error_log('[kaya] pre-restore copy: ' . $__e->getMessage()); } }
            db()->beginTransaction();
            try {
                foreach ($b['tables'] as $t => $rows) { if (!preg_match('/^[a-z_]+$/', $t)) continue; q("DELETE FROM $t"); foreach ($rows as $row) ins($t, $row); }
                db()->commit();
            } catch (Throwable $e) { db()->rollBack(); throw $e; }
            try { audit('restore', 'system', '', ['from' => $b['created_at'] ?? '', 'version' => $b['kaya_backup'] ?? '']); } catch (Throwable $__e) {}
            out(['restored' => true]);
    }
    fail('unknown_route', 404);
} catch (ApiError $e) {
    http_response_code($e->http);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    error_log('[kaya] ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    echo json_encode(['ok' => false, 'error' => 'server_error', 'detail' => cfg('debug', false) ? $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine() : null], JSON_UNESCAPED_UNICODE);
}
