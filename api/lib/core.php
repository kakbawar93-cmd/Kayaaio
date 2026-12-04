<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved. Unauthorized copying or redistribution is prohibited.
// Kaya POS & ERP 21 AIO — core: config, DB, helpers, auth, permissions
declare(strict_types=1);

const KAYA_VERSION = '21.8.0';
date_default_timezone_set('Asia/Baghdad');

function cfg(string $k, $def = null) {
    static $c = null;
    if ($c === null) {
        $c = [
            'db_driver' => 'sqlite',
            'db_path'   => __DIR__ . '/../../data/kaya.sqlite',
            'db_host' => 'localhost', 'db_name' => '', 'db_user' => '', 'db_pass' => '',
            'session_hours' => 12,
            'public_catalog' => true,
        ];
        $f = __DIR__ . '/../../config.php';
        if (is_file($f)) { $user = require $f; if (is_array($user)) $c = array_merge($c, $user); }
    }
    return $c[$k] ?? $def;
}

/* SQLite: write transactions start with BEGIN IMMEDIATE so two tills posting at once queue on busy_timeout instead of failing mid-way */
class KayaSqlitePDO extends PDO {
    private bool $tx = false;
    public function beginTransaction(): bool { $this->exec('BEGIN IMMEDIATE'); $this->tx = true; return true; }
    public function commit(): bool { $this->exec('COMMIT'); $this->tx = false; return true; }
    public function rollBack(): bool { if ($this->tx) { $this->tx = false; $this->exec('ROLLBACK'); } return true; }
    public function inTransaction(): bool { return $this->tx; }
}
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    if (cfg('db_driver') === 'mysql') {
        $pdo = new PDO('mysql:host=' . cfg('db_host') . ';port=' . (int)cfg('db_port', 3306) . ';dbname=' . cfg('db_name') . ';charset=utf8mb4', cfg('db_user'), cfg('db_pass'), [PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_TIMEOUT => 8, PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4, time_zone = '+00:00', sql_mode = 'STRICT_TRANS_TABLES'"]);
    } else {
        $path = cfg('db_path');
        if (!is_dir(dirname($path))) mkdir(dirname($path), 0775, true);
        $pdo = new KayaSqlitePDO('sqlite:' . $path);
        $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=8000; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-16000;');
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    return $pdo;
}
function is_mysql(): bool { return cfg('db_driver') === 'mysql'; }
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function all(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function one(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r ?: null; }
function val(string $sql, array $p = []) { $r = q($sql, $p)->fetchColumn(); return $r === false ? null : $r; }
function ins(string $t, array $row): void {
    $k = array_keys($row);
    q("INSERT INTO $t (" . implode(',', $k) . ') VALUES (' . implode(',', array_fill(0, count($k), '?')) . ')', array_values($row));
}
function upd(string $t, array $row, string $where, array $wp): void {
    $set = implode(',', array_map(fn($k) => "$k=?", array_keys($row)));
    q("UPDATE $t SET $set WHERE $where", array_merge(array_values($row), $wp));
}
function uid(): string { return str_pad(dechex((int)(microtime(true) * 1000)), 12, '0', STR_PAD_LEFT) . bin2hex(random_bytes(6)); }
function now(): string { return gmdate('Y-m-d H:i:s'); }
function today(): string { return date('Y-m-d'); }
function r2(float $n): float { return round($n, 2); }
function r4(float $n): float { return round($n, 6); }
function jd($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE); }
function jdec(?string $s, $def = []) { if ($s === null || $s === '') return $def; $v = json_decode($s, true); return $v ?? $def; }

class ApiError extends Exception { public int $http; public function __construct(string $m, int $http = 400) { parent::__construct($m); $this->http = $http; } }
function fail(string $msg, int $http = 400) { throw new ApiError($msg, $http); }

// ---------------- Permissions ----------------
const PERMS = [
    'dashboard.view', 'pos.sell', 'pos.discount', 'pos.price_override', 'pos.return', 'pos.void', 'pos.credit',
    'sales.view', 'sales.create', 'purchases.view', 'purchases.create',
    'inventory.view', 'inventory.adjust', 'inventory.transfer', 'products.edit', 'cost.view',
    'customers.view', 'customers.edit', 'suppliers.view', 'suppliers.edit',
    'accounting.view', 'accounting.journal', 'cash.view', 'cash.manage', 'fx.manage',
    'hr.view', 'hr.edit', 'payroll.run', 'reports.view', 'industry.use',
    'admin.users', 'admin.roles', 'admin.passes', 'admin.settings', 'admin.backup', 'admin.audit',
];

final class Ctx {
    public static ?array $user = null;
    public static ?array $session = null;
    public static array $perms = [];
    public static string $company = '';
    public static float $maxDiscount = 0;
}
function can(string $p): bool { return in_array('*', Ctx::$perms, true) || in_array($p, Ctx::$perms, true); }
function need(string $p): void { if (!can($p)) fail('permission_denied:' . $p, 403); }
function cid(): string { return Ctx::$company; }

/** password policy: ≥10 chars, letters + digits, not the username, not a common password */
function pw_problem(string $pw, string $user = ''): ?string {
    $min = 10; try { if (cid()) $min = max(10, (int)(settings()['min_password'] ?? 10)); } catch (Throwable $e) {}
    if (mb_strlen($pw) < $min) return 'password_too_short:' . $min;
    if (!preg_match('/\p{L}/u', $pw) || !preg_match('/\d/', $pw)) return 'password_needs_mix';
    $l = mb_strtolower($pw);
    if ($user !== '' && mb_strlen($user) >= 3 && str_contains($l, mb_strtolower($user))) return 'password_has_username';
    foreach (['password', '12345678', 'qwerty', 'kaya1234', 'kaya12345', 'admin123', '11111111', 'iloveyou', 'abc12345', '123456789'] as $c) if (str_contains($l, $c)) return 'password_common';
    return null;
}
function need_strong_pw(string $pw, string $user = ''): void { $e = pw_problem($pw, $user); if ($e) fail($e); }

function audit(string $action, string $entity = '', string $ref = '', $detail = null): void {
    ins('audit', ['id' => uid(), 'company_id' => Ctx::$company ?: null, 'user_id' => Ctx::$user['id'] ?? null,
        'user_name' => Ctx::$user['name'] ?? null, 'action' => $action, 'entity' => $entity, 'ref' => $ref,
        'detail' => $detail === null ? null : (is_string($detail) ? $detail : jd($detail)),
        'ip' => $_SERVER['REMOTE_ADDR'] ?? '', 'at' => now()]);
}

// ---------------- Auth ----------------
function bearer(): string {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (!$h && function_exists('getallheaders')) { foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v; }
    if (!$h) $h = $_SERVER['HTTP_X_KAYA_TOKEN'] ?? '';
    return trim(preg_replace('/^Bearer\s+/i', '', $h));
}
function create_session(array $user, ?array $pass = null, ?string $company = null): array {
    $token = bin2hex(random_bytes(32));
    $companies = jdec($user['company_ids']);
    $sh = (int)(settings($company ?: ($companies[0] ?? '')) ['session_hours'] ?? 0) ?: (int)cfg('session_hours');
    $exp = $pass ? $pass['expires_at'] : gmdate('Y-m-d H:i:s', time() + 3600 * max(1, min(720, $sh)));
    $last = val('SELECT v FROM meta WHERE k=?', ['lastco:' . $user['id']]);
    if (!$company && $last && (in_array($last, $companies, true) || $user['role_id'] === 'owner')) $company = $last;
    $company = $company ?: ($companies[0] ?? val('SELECT id FROM companies ORDER BY created_at LIMIT 1'));
    ins('sessions', ['token_hash' => hash('sha256', $token), 'user_id' => $user['id'], 'pass_id' => $pass['id'] ?? null,
        'company_id' => $company, 'expires_at' => $exp, 'created_at' => now(), 'last_seen' => now(),
        'ip' => $_SERVER['REMOTE_ADDR'] ?? '', 'ua' => substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 200)]);
    return ['token' => $token, 'expires_at' => $exp];
}
function authenticate(bool $required = true): bool {
    $t = bearer();
    if (!$t) { if ($required) fail('auth_required', 401); return false; }
    $s = one('SELECT * FROM sessions WHERE token_hash=?', [hash('sha256', $t)]);
    if (!$s) { if ($required) fail('session_invalid', 401); return false; }
    if ($s['expires_at'] < now()) { q('DELETE FROM sessions WHERE token_hash=?', [$s['token_hash']]); fail('session_expired', 401); }
    if ($s['pass_id']) {
        $p = one('SELECT * FROM access_passes WHERE id=?', [$s['pass_id']]);
        if (!$p || $p['revoked'] || $p['expires_at'] < now()) { q('DELETE FROM sessions WHERE token_hash=?', [$s['token_hash']]); fail('pass_ended', 401); }
    }
    $u = one('SELECT * FROM users WHERE id=? AND active=1', [$s['user_id']]);
    if (!$u) fail('user_disabled', 401);
    $role = one('SELECT * FROM roles WHERE id=?', [$u['role_id']]);
    Ctx::$user = $u; Ctx::$session = $s; Ctx::$company = $s['company_id'];
    Ctx::$perms = jdec($role['perms'] ?? '[]');
    Ctx::$maxDiscount = (float)($role['max_discount'] ?? 0);
    if (substr($s['last_seen'], 0, 16) !== substr(now(), 0, 16)) q('UPDATE sessions SET last_seen=? WHERE token_hash=?', [now(), $s['token_hash']]);
    return true;
}
function user_public(array $u): array {
    return ['id' => $u['id'], 'username' => $u['username'], 'name' => $u['name'], 'role_id' => $u['role_id'],
        'company_ids' => jdec($u['company_ids']), 'lang' => $u['lang'], 'active' => (int)$u['active'], 'is_pass' => str_starts_with($u['username'], 'pass:')];
}

// ---------------- Settings ----------------
function settings(?string $company = null): array {
    $company = $company ?: cid();
    if (isset($GLOBALS['__kaya_set'][$company])) return $GLOBALS['__kaya_set'][$company];
    $s = jdec(val('SELECT v FROM meta WHERE k=?', ['settings:' . $company]));
    return $GLOBALS['__kaya_set'][$company] = array_merge(default_settings(), $s);
}
function default_settings(): array {
    return [
        'base_currency' => 'IQD', 'currencies' => ['IQD', 'USD', 'EUR', 'GBP', 'TRY'],
        'tax_inclusive' => false, 'default_tax' => 0, 'allow_negative_stock' => false, 'block_expired' => true,
        'require_shift' => false, 'points_per' => 10000, 'industries' => ['retail'], 'primary_industry' => 'retail',
        'receipt_header' => '', 'receipt_footer' => 'سوپاس بۆ کڕینەکەت', 'receipt_width' => 80,
        'scale_prefix' => '21', 'scale_item_digits' => 5, 'scale_value_digits' => 5, 'scale_value_type' => 'weight',
        'logo' => '', 'invoice_terms' => '', 'pos_style' => 'modern', 'pos_side' => 'end', 'dash_style' => 'executive', 'default_theme' => '', 'paper' => 'a4', 'print_powered' => true, 'print_dark' => false, 'owner_phone' => '', 'session_hours' => 12, 'idle_lock_minutes' => 0, 'min_password' => 8, 'pos_quick_cash' => [5000, 10000, 25000, 50000], 'pos_require_customer_over' => 0, 'pos_sound' => true, 'pos_auto_print' => true, 'show_usd_total' => true, 'receipt_show_barcode' => true, 'a4_signatures' => true, 'wa_invoice' => '', 'wa_debt' => '', 'default_price_currency' => '', 'demo_presets' => [180, 1440, 4320], 'receipt_logo' => true, 'custom_fields' => new stdClass(), 'gold_rates' => ['24' => 0, '22' => 0, '21' => 0, '18' => 0], 'fx_board' => [],
        'service_charge_pct' => 0, 'expiry_alert_days' => 60, 'brand_color' => '#b87333', 'company_display' => '',
        'phone' => '', 'address' => '', 'public_catalog' => false, 'numbering' => [],
    ];
}
function set_settings(array $s, ?string $company = null): void {
    unset($GLOBALS['__kaya_set'][$company ?: cid()]);
    $k = 'settings:' . ($company ?: cid());
    $cur = jdec(val('SELECT v FROM meta WHERE k=?', [$k]));
    $merged = jd(array_merge($cur, $s));
    if (val('SELECT 1 FROM meta WHERE k=?', [$k])) q('UPDATE meta SET v=? WHERE k=?', [$merged, $k]);
    else ins('meta', ['k' => $k, 'v' => $merged]);
}
function base_cur(): string { return settings()['base_currency']; }

function next_no(string $type): string {
    $prefix = ['sale' => 'INV', 'sale_return' => 'SRN', 'purchase' => 'PUR', 'purchase_return' => 'PRN', 'quote' => 'QT',
        'order' => 'SO', 'po' => 'PO', 'transfer' => 'TRF', 'adjustment' => 'ADJ', 'payment_in' => 'RCV', 'payment_out' => 'PAY',
        'expense' => 'EXP', 'journal' => 'JV', 'cash_transfer' => 'CTR', 'cash_in' => 'CIN', 'cash_out' => 'COUT',
        'fx_deal' => 'FX', 'opening_stock' => 'OPN', 'kot' => 'KOT', 'payroll' => 'PRL', 'giftcard_issue' => 'GC', 'depreciation' => 'DEP'][$type] ?? strtoupper(substr($type, 0, 3));
    $custom = (array)(settings()['numbering'] ?? []); if (!empty($custom[$type])) $prefix = preg_replace('/[^A-Za-z0-9\-_\/]/', '', (string)$custom[$type]) ?: $prefix;
    $key = 'seq:' . cid() . ':' . $type;
    $n = (int)val('SELECT v FROM meta WHERE k=?', [$key]);
    $n++;
    if ($n === 1) ins('meta', ['k' => $key, 'v' => (string)$n]); else q('UPDATE meta SET v=? WHERE k=?', [(string)$n, $key]);
    return $prefix . '-' . str_pad((string)$n, 6, '0', STR_PAD_LEFT);
}

// ---------------- Records (master data) ----------------
const ENTITY_PERMS = [
    'product' => ['inventory.view', 'products.edit'], 'category' => ['inventory.view', 'products.edit'],
    'customer' => ['customers.view', 'customers.edit'], 'supplier' => ['suppliers.view', 'suppliers.edit'],
    'lead' => ['customers.view', 'customers.edit'], 'ticket' => ['customers.view', 'customers.edit'],
    'promotion' => ['sales.view', 'admin.settings'], 'giftcard' => ['sales.view', 'customers.edit'],
    'branch' => [null, 'admin.settings'], 'warehouse' => [null, 'admin.settings'], 'cashbox' => [null, 'admin.settings'],
    'employee' => ['hr.view', 'hr.edit'], 'attendance' => ['hr.view', 'hr.view'], 'leave' => ['hr.view', 'hr.view'],
    'asset' => ['accounting.view', 'accounting.journal'], 'vehicle' => ['industry.use', 'industry.use'],
    'job' => ['industry.use', 'industry.use'], 'table' => [null, 'industry.use'], 'hold' => ['pos.sell', 'pos.sell'],
    'property' => ['industry.use', 'industry.use'], 'lease' => ['industry.use', 'industry.use'],
    'tradein' => ['industry.use', 'industry.use'], 'prescription' => ['industry.use', 'industry.use'],
    'event' => ['industry.use', 'industry.use'], 'hawala' => ['industry.use', 'cash.manage'],
    'installment' => ['sales.view', 'sales.create'], 'project' => ['industry.use', 'industry.use'],
    'task' => [null, null], 'route' => ['industry.use', 'industry.use'], 'delivery' => ['sales.view', 'sales.create'],
    'document' => [null, null], 'contract' => ['industry.use', 'industry.use'], 'rental' => ['industry.use', 'industry.use'],
    'heat_unit' => ['customers.view', 'customers.edit'], 'gold_mv' => ['customers.view', 'customers.edit'], 'gold_rate' => ['inventory.view', 'admin.settings'],
];
function entity_ok(string $e): void { if (!isset(ENTITY_PERMS[$e])) fail('unknown_entity'); }
function rec_get(string $id, ?string $entity = null): ?array {
    $r = one('SELECT * FROM records WHERE id=? AND company_id=? AND deleted=0' . ($entity ? ' AND entity=?' : ''), $entity ? [$id, cid(), $entity] : [$id, cid()]);
    if (!$r) return null;
    $d = jdec($r['data']); $d['id'] = $r['id']; $d['_entity'] = $r['entity']; $d['_updated'] = $r['updated_at'];
    return $d;
}
function rec_save(string $entity, array $data, bool $audit = true): array {
    $id = $data['id'] ?? '';
    foreach (['id', '_entity', '_updated'] as $k) unset($data[$k]);
    if ($id && ($old = rec_get($id, $entity))) {
        $merged = array_merge($old, $data);
        foreach (['id', '_entity', '_updated'] as $k) unset($merged[$k]);
        q('UPDATE records SET data=?, updated_at=?, label=? WHERE id=?', [jd($merged), now(), mb_substr((string)($merged['name'] ?? $merged['title'] ?? ''), 0, 190), $id]);
        if ($audit) { $__chg = []; foreach (array_diff_key($data, ['image' => 1, 'logo' => 1]) as $__k => $__v) { $__o = $old[$__k] ?? null; if ($__o != $__v) $__chg[$__k] = ['from' => $__o, 'to' => $__v]; } if ($__chg) audit('update', $entity, $id, ['name' => $merged['name'] ?? $merged['title'] ?? '', 'changes' => $__chg]); }
    } else {
        $id = $id ?: uid();
        ins('records', ['id' => $id, 'company_id' => cid(), 'entity' => $entity, 'data' => jd($data), 'label' => mb_substr((string)($data['name'] ?? $data['title'] ?? ''), 0, 190),
            'created_at' => now(), 'updated_at' => now(), 'deleted' => 0]);
        if ($audit) audit('create', $entity, $id, ['name' => $data['name'] ?? $data['title'] ?? '']);
    }
    return rec_get($id, $entity);
}
function rec_list(string $entity, string $qs = '', int $limit = 2000): array {
    $p = [cid(), $entity]; $w = '';
    if ($qs !== '') { $w = ' AND (label LIKE ? OR data LIKE ?)'; $p[] = "%$qs%"; $p[] = "%$qs%"; }
    $ord = in_array($entity, ['warehouse', 'branch', 'cashbox', 'table'], true) ? 'created_at, id' : 'label';
    $rows = all("SELECT id, data, updated_at FROM records WHERE company_id=? AND entity=? AND deleted=0$w ORDER BY $ord LIMIT $limit", $p);
    return array_map(function ($r) { $d = jdec($r['data']); $d['id'] = $r['id']; $d['_updated'] = $r['updated_at']; return $d; }, $rows);
}
function scrub(string $entity, array $d): array {
    if ($entity === 'product' && !can('cost.view')) unset($d['cost']);
    if ($entity === 'employee' && !can('hr.edit')) { unset($d['salary'], $d['national_id']); }
    return $d;
}
