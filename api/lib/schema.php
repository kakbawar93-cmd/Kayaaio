<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved. Unauthorized copying or redistribution is prohibited.
// Schema, migrations (idempotent — never resets data) and first-run seeding
declare(strict_types=1);

function migrate(): void {
    // fast path: schema already at this version → no DDL on every request
    try { if (val("SELECT v FROM meta WHERE k='schema_version'") === KAYA_VERSION) { auto_maintenance(); return; } } catch (Throwable $e) { /* first run: meta missing */ }
    $T = is_mysql() ? 'LONGTEXT' : 'TEXT';
    $id = 'VARCHAR(64)';
    $stmts = [
        "CREATE TABLE IF NOT EXISTS meta (k VARCHAR(190) PRIMARY KEY, v $T)",
        "CREATE TABLE IF NOT EXISTS companies (id $id PRIMARY KEY, name VARCHAR(190), base_currency VARCHAR(8), active INT DEFAULT 1, is_demo INT DEFAULT 0, data $T, created_at VARCHAR(20))",
        "CREATE TABLE IF NOT EXISTS roles (id $id PRIMARY KEY, name VARCHAR(120), perms $T, max_discount DOUBLE DEFAULT 0, system INT DEFAULT 0)",
        "CREATE TABLE IF NOT EXISTS users (id $id PRIMARY KEY, username VARCHAR(120) UNIQUE, name VARCHAR(190), pass_hash VARCHAR(255), role_id $id, company_ids $T, lang VARCHAR(8), active INT DEFAULT 1, created_at VARCHAR(20), last_login VARCHAR(20), failed INT DEFAULT 0)",
        "CREATE TABLE IF NOT EXISTS sessions (token_hash VARCHAR(64) PRIMARY KEY, user_id $id, pass_id $id NULL, company_id $id, expires_at VARCHAR(20), created_at VARCHAR(20), last_seen VARCHAR(20), ip VARCHAR(64), ua VARCHAR(200))",
        "CREATE TABLE IF NOT EXISTS access_passes (id $id PRIMARY KEY, code VARCHAR(40) UNIQUE, label VARCHAR(190), role_id $id, company_id $id, minutes INT, start_on_use INT DEFAULT 1, expires_at VARCHAR(20), max_uses INT DEFAULT 1, uses INT DEFAULT 0, revoked INT DEFAULT 0, created_by $id, created_at VARCHAR(20), first_used_at VARCHAR(20), user_id $id NULL)",
        "CREATE TABLE IF NOT EXISTS records (id $id PRIMARY KEY, company_id $id, entity VARCHAR(40), label VARCHAR(190), data $T, created_at VARCHAR(20), updated_at VARCHAR(20), deleted INT DEFAULT 0)",
        "CREATE INDEX IF NOT EXISTS ix_records ON records (company_id, entity, deleted)",
        "CREATE TABLE IF NOT EXISTS accounts (id $id PRIMARY KEY, company_id $id, code VARCHAR(40), name VARCHAR(190), name_en VARCHAR(190), type VARCHAR(20), parent VARCHAR(40), system INT DEFAULT 0)",
        "CREATE TABLE IF NOT EXISTS docs (id $id PRIMARY KEY, company_id $id, type VARCHAR(30), number VARCHAR(40), date VARCHAR(20), party_id $id NULL, branch_id $id NULL, warehouse_id $id NULL, currency VARCHAR(8), rate DOUBLE, total DOUBLE, total_base DOUBLE, paid_base DOUBLE DEFAULT 0, cost_base DOUBLE DEFAULT 0, status VARCHAR(20), client_uuid VARCHAR(64) NULL, user_id $id, shift_id $id NULL, ref_id $id NULL, data $T, created_at VARCHAR(20))",
        "CREATE INDEX IF NOT EXISTS ix_docs ON docs (company_id, type, date)",
        "CREATE UNIQUE INDEX IF NOT EXISTS ux_docs_uuid ON docs (client_uuid)",
        "CREATE TABLE IF NOT EXISTS stock_moves (id $id PRIMARY KEY, company_id $id, doc_id $id, product_id $id, warehouse_id $id, batch VARCHAR(80) DEFAULT '', serial VARCHAR(80) DEFAULT '', expiry VARCHAR(20) DEFAULT '', qty DOUBLE, cost_base DOUBLE, date VARCHAR(20))",
        "CREATE INDEX IF NOT EXISTS ix_moves ON stock_moves (company_id, product_id, warehouse_id)",
        "CREATE TABLE IF NOT EXISTS item_costs (company_id $id, product_id $id, avg_cost DOUBLE, PRIMARY KEY (company_id, product_id))",
        "CREATE TABLE IF NOT EXISTS journal (id $id PRIMARY KEY, company_id $id, doc_id $id, date VARCHAR(20), account VARCHAR(40), party_id $id NULL, dim $id NULL, debit DOUBLE DEFAULT 0, credit DOUBLE DEFAULT 0, currency VARCHAR(8), fx_amount DOUBLE, rate DOUBLE, memo VARCHAR(255), branch_id $id NULL)",
        "CREATE INDEX IF NOT EXISTS ix_journal ON journal (company_id, account, date)",
        "CREATE INDEX IF NOT EXISTS ix_journal_party ON journal (company_id, party_id)",
        "CREATE TABLE IF NOT EXISTS cash_moves (id $id PRIMARY KEY, company_id $id, cashbox_id $id, doc_id $id, shift_id $id NULL, amount DOUBLE, currency VARCHAR(8), rate DOUBLE, date VARCHAR(20), memo VARCHAR(255))",
        "CREATE INDEX IF NOT EXISTS ix_cash ON cash_moves (company_id, cashbox_id)",
        "CREATE TABLE IF NOT EXISTS fx_positions (company_id $id, currency VARCHAR(8), qty DOUBLE, avg_rate DOUBLE, PRIMARY KEY (company_id, currency))",
        "CREATE TABLE IF NOT EXISTS fx_rates (id $id PRIMARY KEY, company_id $id, currency VARCHAR(8), rate DOUBLE, buy DOUBLE, sell DOUBLE, date VARCHAR(20), source VARCHAR(60), user_id $id)",
        "CREATE TABLE IF NOT EXISTS shifts (id $id PRIMARY KEY, company_id $id, user_id $id, user_name VARCHAR(190), cashbox_ids $T, opened_at VARCHAR(20), closed_at VARCHAR(20), opening $T, expected $T, counted $T, status VARCHAR(12), note VARCHAR(255))",
        "CREATE TABLE IF NOT EXISTS audit (id $id PRIMARY KEY, company_id $id NULL, user_id $id NULL, user_name VARCHAR(190), action VARCHAR(60), entity VARCHAR(60), ref VARCHAR(80), detail $T, ip VARCHAR(64), at VARCHAR(20))",
        "CREATE INDEX IF NOT EXISTS ix_audit ON audit (company_id, at)",
        // 21.5 — hot-path indexes (idempotent sync lookups, party statements, reversals, delta pulls)
        "CREATE INDEX IF NOT EXISTS ix_docs_uuid ON docs (company_id, client_uuid)",
        "CREATE INDEX IF NOT EXISTS ix_docs_party ON docs (company_id, party_id, date)",
        "CREATE INDEX IF NOT EXISTS ix_docs_number ON docs (company_id, number)",
        "CREATE INDEX IF NOT EXISTS ix_docs_ref ON docs (ref_id)",
        "CREATE INDEX IF NOT EXISTS ix_moves_doc ON stock_moves (doc_id)",
        "CREATE INDEX IF NOT EXISTS ix_moves_serial ON stock_moves (company_id, serial)",
        "CREATE INDEX IF NOT EXISTS ix_journal_doc ON journal (doc_id)",
        "CREATE INDEX IF NOT EXISTS ix_cash_doc ON cash_moves (doc_id)",
        "CREATE INDEX IF NOT EXISTS ix_records_upd ON records (company_id, entity, updated_at)",
        "CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions (user_id)",
        "CREATE INDEX IF NOT EXISTS ix_sessions_exp ON sessions (expires_at)",
        "CREATE INDEX IF NOT EXISTS ix_fx_rates ON fx_rates (company_id, currency, date)",
        "CREATE INDEX IF NOT EXISTS ix_audit_ip ON audit (action, ip, at)",
    ];
    foreach ($stmts as $s) {
        if (is_mysql()) { $s = str_replace('CREATE INDEX IF NOT EXISTS', 'CREATE INDEX', $s); $s = str_replace('CREATE UNIQUE INDEX IF NOT EXISTS', 'CREATE UNIQUE INDEX', $s); }
        try { db()->exec($s); } catch (PDOException $e) { if (!str_contains($e->getMessage(), 'Duplicate key name')) throw $e; }
    }
    add_column('access_passes', 'username', 'VARCHAR(60) NULL');
    add_column('access_passes', 'pass_hash', 'VARCHAR(255) NULL');
    add_column('access_passes', 'note', 'VARCHAR(255) NULL');
    ensure_accounts();
    add_column('access_passes', 'username', 'VARCHAR(60) NULL');
    try { db()->exec(is_mysql() ? 'CREATE INDEX ix_pass_user ON access_passes (username)' : 'CREATE INDEX IF NOT EXISTS ix_pass_user ON access_passes (username)'); } catch (PDOException $e) {}
    $prev = val("SELECT v FROM meta WHERE k='schema_version'");
    if ($prev === null) ins('meta', ['k' => 'schema_version', 'v' => KAYA_VERSION]);
    else q("UPDATE meta SET v=? WHERE k='schema_version'", [KAYA_VERSION]);
    if ($prev !== null && $prev !== KAYA_VERSION && version_compare((string)$prev, '21.6.0', '<') && installed()) {
        $owner = val("SELECT id FROM users WHERE role_id='owner' AND username NOT LIKE 'pass:%' ORDER BY created_at LIMIT 1");
        if ($owner) foreach (all('SELECT * FROM companies WHERE is_demo=1') as $co) { try { reseed_demo($co, (string)$owner); } catch (Throwable $e) { error_log('kaya demo upgrade: ' . $e->getMessage()); } }
    }
    if ($prev !== KAYA_VERSION) {
        $log = jdec(val("SELECT v FROM meta WHERE k='migrations'")); $log[] = ['from' => $prev, 'to' => KAYA_VERSION, 'at' => gmdate('Y-m-d H:i:s')];
        if (val("SELECT 1 FROM meta WHERE k='migrations'")) q("UPDATE meta SET v=? WHERE k='migrations'", [jd(array_slice($log, -50))]); else ins('meta', ['k' => 'migrations', 'v' => jd($log)]);
        if (!is_mysql()) { try { db()->exec('PRAGMA optimize'); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
    }
}

/** once a day: prune dead sessions, rotate automatic SQLite backups (14 kept), refresh planner stats */
function auto_maintenance(): void {
    $day = gmdate('Y-m-d');
    try { if (val("SELECT v FROM meta WHERE k='maint_day'") === $day) return; } catch (Throwable $e) { return; }
    if (val("SELECT 1 FROM meta WHERE k='maint_day'")) q("UPDATE meta SET v=? WHERE k='maint_day'", [$day]); else ins('meta', ['k' => 'maint_day', 'v' => $day]);
    try { q('DELETE FROM sessions WHERE expires_at<?', [gmdate('Y-m-d H:i:s', time() - 86400 * 7)]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    if (is_mysql() || !installed()) return;
    try {
        $dir = dirname((string)cfg('db_path')) . '/backups'; if (!is_dir($dir)) @mkdir($dir, 0770, true);
        @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n");
        $f = $dir . '/kaya-' . $day . '.sqlite';
        if (!is_file($f)) db()->exec('VACUUM INTO ' . db()->quote($f));
        $all = glob($dir . '/kaya-*.sqlite') ?: []; sort($all);
        foreach (array_slice($all, 0, max(0, count($all) - 14)) as $old) @unlink($old);
        db()->exec('PRAGMA optimize');
    } catch (Throwable $e) { error_log('kaya maintenance: ' . $e->getMessage()); }
}

/** keep the demo company "live": move its whole history forward so the latest day is always today */
function reseed_demo(array $co, string $ownerId): void {
    @set_time_limit(180);
    db()->beginTransaction();
    try {
        foreach (['records', 'accounts', 'docs', 'stock_moves', 'item_costs', 'journal', 'cash_moves', 'fx_positions', 'fx_rates', 'shifts'] as $t) q("DELETE FROM $t WHERE company_id=?", [$co['id']]);
        q("DELETE FROM meta WHERE k=? OR k LIKE ?", ['settings:' . $co['id'], 'seq:' . $co['id'] . ':%']);
        unset($GLOBALS['__kaya_set'][$co['id']]);
        create_company($co['name'], 'IQD', true, array_keys(INDUSTRIES), $co['id']);
        seed_demo($co['id'], $ownerId);
        db()->commit();
    } catch (Throwable $e) { db()->rollBack(); throw $e; }
}
function demo_time_shift(): void {
    foreach (all("SELECT id FROM companies WHERE is_demo=1") as $co) {
        $anchor = val('SELECT v FROM meta WHERE k=?', ['demo_anchor:' . $co['id']]); if (!$anchor) continue;
        $n = (int)floor((strtotime(today()) - strtotime((string)$anchor)) / 86400); if ($n <= 0) continue;
        $d = fn(string $c) => is_mysql() ? "DATE_FORMAT(DATE_ADD($c, INTERVAL $n DAY), '%Y-%m-%d')" : "date($c, '+$n days')";
        $dt = fn(string $c) => is_mysql() ? "DATE_FORMAT(DATE_ADD($c, INTERVAL $n DAY), '%Y-%m-%d %H:%i:%s')" : "datetime($c, '+$n days')";
        db()->beginTransaction();
        try {
            q("UPDATE docs SET date={$d('date')}, created_at={$dt('created_at')} WHERE company_id=?", [$co['id']]);
            foreach (['journal', 'stock_moves', 'cash_moves', 'fx_rates'] as $t) q("UPDATE $t SET date={$d('date')} WHERE company_id=?", [$co['id']]);
            q("UPDATE stock_moves SET expiry={$d('expiry')} WHERE company_id=? AND expiry<>''", [$co['id']]);
            q('UPDATE meta SET v=? WHERE k=?', [today(), 'demo_anchor:' . $co['id']]);
            db()->commit();
        } catch (Throwable $e) { db()->rollBack(); throw $e; }
    }
}

function add_column(string $t, string $c, string $type): void {
    $cols = is_mysql() ? array_column(all("SHOW COLUMNS FROM $t"), 'Field') : array_column(all("PRAGMA table_info($t)"), 'name');
    if (!in_array($c, $cols, true)) db()->exec("ALTER TABLE $t ADD COLUMN $c $type");
}

function ensure_accounts(): void {
    // adds accounts introduced in newer versions to existing companies (idempotent)
    if (val("SELECT v FROM meta WHERE k='accounts_version'") === KAYA_VERSION) return;
    foreach (all('SELECT id FROM companies') as $c) {
        $have = array_column(all('SELECT code FROM accounts WHERE company_id=?', [$c['id']]), 'code');
        foreach (COA as [$code, $ku, $en, $type, $parent]) if (!in_array($code, $have, true))
            ins('accounts', ['id' => uid(), 'company_id' => $c['id'], 'code' => $code, 'name' => $ku, 'name_en' => $en, 'type' => $type, 'parent' => $parent, 'system' => 1]);
    }
    if (val("SELECT 1 FROM meta WHERE k='accounts_version'")) q("UPDATE meta SET v=? WHERE k='accounts_version'", [KAYA_VERSION]); else ins('meta', ['k' => 'accounts_version', 'v' => KAYA_VERSION]);
}

function installed(): bool {
    try { return (int)val('SELECT COUNT(*) FROM users') > 0; } catch (Throwable $e) { return false; }
}

function seed_roles(): array {
    $all = PERMS;
    $roles = [
        'owner' => ['Owner / خاوەن', ['*'], 100],
        'manager' => ['Branch manager / بەڕێوەبەری لق', array_values(array_diff($all, ['admin.users', 'admin.roles', 'admin.backup', 'admin.passes'])), 30],
        'accountant' => ['Accountant / ژمێریار', ['dashboard.view', 'sales.view', 'purchases.view', 'purchases.create', 'inventory.view', 'cost.view', 'customers.view', 'suppliers.view', 'suppliers.edit', 'accounting.view', 'accounting.journal', 'cash.view', 'cash.manage', 'fx.manage', 'hr.view', 'payroll.run', 'reports.view'], 0],
        'cashier' => ['Cashier / کاشێر', ['pos.sell', 'pos.discount', 'sales.view', 'inventory.view', 'customers.view', 'customers.edit', 'industry.use'], 10],
        'warehouse' => ['Warehouse / کۆگا', ['inventory.view', 'inventory.adjust', 'inventory.transfer', 'products.edit', 'purchases.view', 'suppliers.view', 'industry.use'], 0],
        'demo' => ['Demo access / بینینی تاقیکردنەوە', array_values(array_diff($all, ['admin.users', 'admin.roles', 'admin.passes', 'admin.backup'])), 50],
    ];
    foreach ($roles as $id => [$name, $perms, $md]) {
        if (!val('SELECT 1 FROM roles WHERE id=?', [$id])) ins('roles', ['id' => $id, 'name' => $name, 'perms' => jd($perms), 'max_discount' => $md, 'system' => 1]);
    }
    return array_keys($roles);
}

const COA = [
    ['1000', 'سەرمایەی بەردەست (موجودات)', 'Assets', 'asset', ''],
    ['1100', 'سندوقی پارە', 'Cash on hand', 'asset', '1000'],
    ['1200', 'بانک و جزدانی ئەلیکترۆنی', 'Bank & e-wallets', 'asset', '1000'],
    ['1300', 'قەرزی کڕیاران', 'Accounts receivable', 'asset', '1000'],
    ['1350', 'پێشەکی و قیستی کڕیاران', 'Installments receivable', 'asset', '1000'],
    ['1400', 'کاڵای کۆگا', 'Inventory', 'asset', '1000'],
    ['1600', 'موجوداتی جێگیر', 'Fixed assets', 'asset', '1000'],
    ['1650', 'سووانی کەڵەکەبوو', 'Accumulated depreciation', 'asset', '1000'],
    ['2000', 'قەرزەکان (مطلوبات)', 'Liabilities', 'liability', ''],
    ['2100', 'قەرزی دابینکەران', 'Accounts payable', 'liability', '2000'],
    ['2150', 'خەرجی گەیاندن و گومرگی هەڵپەسێردراو', 'Accrued landed costs', 'liability', '2000'],
    ['2200', 'باجی شایستە', 'Tax payable', 'liability', '2000'],
    ['2300', 'پێشەکی کڕیاران و کارتی دیاری', 'Customer deposits & gift cards', 'liability', '2000'],
    ['2350', 'حەواڵەی شایستە', 'Hawala / remittances payable', 'liability', '2000'],
    ['2400', 'مووچەی شایستە', 'Salaries payable', 'liability', '2000'],
    ['3000', 'خاوەندارێتی', 'Equity', 'equity', ''],
    ['3100', 'سەرمایە', 'Owner capital', 'equity', '3000'],
    ['3200', 'قازانجی کەڵەکەبوو', 'Retained earnings', 'equity', '3000'],
    ['3300', 'باڵانسی دەستپێک', 'Opening balance equity', 'equity', '3000'],
    ['4000', 'داهات', 'Income', 'income', ''],
    ['4100', 'داهاتی فرۆشتن', 'Sales revenue', 'income', '4000'],
    ['4200', 'داهاتی خزمەتگوزاری', 'Service revenue', 'income', '4000'],
    ['4300', 'قازانجی ئاڵوگۆڕی دراو', 'FX gain / loss', 'income', '4000'],
    ['4400', 'کۆمیشن و داهاتی تر', 'Commission & other income', 'income', '4000'],
    ['5000', 'تێچووی کاڵای فرۆشراو', 'Cost of goods sold', 'expense', ''],
    ['5100', 'جیاوازی نرخی کڕین', 'Purchase price variance', 'expense', '5000'],
    ['6000', 'خەرجییەکان', 'Expenses', 'expense', ''],
    ['6100', 'مووچە و کرێ', 'Salaries & wages', 'expense', '6000'],
    ['6200', 'کرێی شوێن', 'Rent', 'expense', '6000'],
    ['6300', 'کارەبا و ئاو و ئینتەرنێت', 'Utilities', 'expense', '6000'],
    ['6400', 'کەمی و زیانی کاڵا', 'Inventory shrinkage & waste', 'expense', '6000'],
    ['6500', 'بازاڕکردن و ڕیکلام', 'Marketing & ads', 'expense', '6000'],
    ['6600', 'گواستنەوە و سووتەمەنی', 'Transport & fuel', 'expense', '6000'],
    ['6700', 'کرێی بانک و پارەدان', 'Bank & payment fees', 'expense', '6000'],
    ['6800', 'چاککردنەوە و چاکسازی', 'Maintenance', 'expense', '6000'],
    ['6850', 'خەرجی سووان', 'Depreciation expense', 'expense', '6000'],
    ['6900', 'خەرجی گشتی', 'General expenses', 'expense', '6000'],
];

function create_company(string $name, string $base, bool $demo = false, array $industries = ['retail'], ?string $reuseId = null): string {
    $id = $reuseId ?: uid();
    if (!$reuseId) ins('companies', ['id' => $id, 'name' => $name, 'base_currency' => $base, 'active' => 1, 'is_demo' => $demo ? 1 : 0, 'data' => '{}', 'created_at' => now()]);
    foreach (COA as [$code, $ku, $en, $type, $parent]) {
        ins('accounts', ['id' => uid(), 'company_id' => $id, 'code' => $code, 'name' => $ku, 'name_en' => $en, 'type' => $type, 'parent' => $parent, 'system' => 1]);
    }
    $prev = Ctx::$company; Ctx::$company = $id;
    set_settings(['base_currency' => $base, 'industries' => $industries, 'primary_industry' => $industries[0], 'company_display' => $name], $id);
    $br = rec_save('branch', ['name' => 'لقی سەرەکی', 'code' => 'MAIN', 'city' => 'هەولێر'], false);
    $wh = rec_save('warehouse', ['name' => 'کۆگای سەرەکی', 'branch_id' => $br['id'], 'code' => 'WH1'], false);
    rec_save('cashbox', ['name' => 'سندوقی ' . $base, 'currency' => $base, 'account' => '1100', 'branch_id' => $br['id'], 'kind' => 'cash'], false);
    if ($base !== 'USD') rec_save('cashbox', ['name' => 'سندوقی USD', 'currency' => 'USD', 'account' => '1100', 'branch_id' => $br['id'], 'kind' => 'cash'], false);
    rec_save('cashbox', ['name' => 'FIB / کارت', 'currency' => $base, 'account' => '1200', 'branch_id' => $br['id'], 'kind' => 'bank'], false);
    rec_save('cashbox', ['name' => 'ZainCash / FastPay', 'currency' => $base, 'account' => '1200', 'branch_id' => $br['id'], 'kind' => 'wallet'], false);
    rec_save('customer', ['name' => 'کڕیاری ڕێبوار', 'walk_in' => true, 'phone' => ''], false);
    if ($base === 'IQD') ins('fx_rates', ['id' => uid(), 'company_id' => $id, 'currency' => 'USD', 'rate' => 1460, 'buy' => 1455, 'sell' => 1465, 'date' => today(), 'source' => 'setup', 'user_id' => null]);
    if ($base === 'IQD') foreach (['EUR' => 1690, 'GBP' => 1960, 'TRY' => 34] as $c => $r) ins('fx_rates', ['id' => uid(), 'company_id' => $id, 'currency' => $c, 'rate' => $r, 'buy' => $r * 0.995, 'sell' => $r * 1.005, 'date' => today(), 'source' => 'setup', 'user_id' => null]);
    Ctx::$company = $prev;
    return $id;
}

function seed_demo(string $company, string $ownerId): void {
    // Realistic demo: a mixed Kurdistan store (mobiles, accessories, market, pharmacy corner, café, gold & services) with 75 days of history
    $prev = Ctx::$company; $prevU = Ctx::$user; $prevP = Ctx::$perms; $prevD = Ctx::$maxDiscount;
    Ctx::$company = $company; Ctx::$perms = ['*']; Ctx::$maxDiscount = 100;
    Ctx::$user = one('SELECT * FROM users WHERE id=?', [$ownerId]);
    mt_srand(2126);
    set_settings(['industries' => array_keys(INDUSTRIES), 'primary_industry' => 'retail', 'company_display' => 'Kaya Demo / کۆمپانیای نموونە',
        'phone' => '0770 123 2180 · 0750 886 7465', 'address' => 'هەولێر، شەقامی ٦٠ مەتری، نزیک ڕاستەوخۆی ئیمپایەر', 'email' => 'demo@kayapc.org', 'website' => 'www.kayapc.org',
        'receipt_header' => 'سوپاس بۆ هەڵبژاردنی ئێمە', 'receipt_footer' => 'گۆڕینەوە تا ٧ ڕۆژ بە پسوڵە · www.kayapc.org', 'invoice_terms' => "گەرەنتی بەپێی کارتی کۆمپانیا.\nکاڵای فرۆشراو بە پسوڵە دەگۆڕدرێتەوە تا ٧ ڕۆژ.",
        'gold_rates' => ['24' => 146000, '22' => 134000, '21' => 128000, '18' => 109500], 'points_per' => 1000, 'expiry_alert_days' => 60,
        'fx_board' => ['USD' => ['buy' => 1455, 'sell' => 1465], 'EUR' => ['buy' => 1680, 'sell' => 1700], 'TRY' => ['buy' => 33, 'sell' => 35]], 'public_catalog' => true]);
    // USD rate history (one rate per day, small daily moves like the real market)
    q("DELETE FROM fx_rates WHERE company_id=? AND currency='USD'", [$company]);
    $r = 1468;
    for ($i = 75; $i >= 0; $i--) { $r = max(1440, min(1495, $r + mt_rand(-4, 4))); ins('fx_rates', ['id' => uid(), 'company_id' => $company, 'currency' => 'USD', 'rate' => $r, 'buy' => $r - 5, 'sell' => $r + 5, 'date' => date('Y-m-d', strtotime("-$i days")), 'source' => 'market', 'user_id' => null]); }
    $wh = rec_list('warehouse')[0]['id'];
    $wh2 = rec_save('warehouse', ['name' => 'کۆگای سلێمانی', 'code' => 'WH2', 'branch_id' => rec_save('branch', ['name' => 'لقی سلێمانی', 'code' => 'SUL', 'city' => 'سلێمانی'], false)['id']], false)['id'];
    $cats = [];
    foreach (['مۆبایل', 'ئێکسسوار', 'کۆمپیوتەر', 'خواردن', 'خواردنەوە', 'پاککەرەوە', 'جلوبەرگ', 'جوانکاری', 'دەرمان', 'زێڕ', 'کتێب و قرتاسیە', 'خواردنگە', 'خزمەتگوزاری'] as $c) $cats[$c] = rec_save('category', ['name' => $c], false)['id'];
    // name, category, price, cost, track, extra, opening qty
    $P = [
        ['iPhone 16 Pro 256GB', 'مۆبایل', 1650000, 1500000, 'serial', ['brand' => 'Apple', 'storage' => '256GB', 'color' => 'Titanium', 'condition' => 'new', 'warranty_months' => 12], 4],
        ['iPhone 15 128GB', 'مۆبایل', 1080000, 975000, 'serial', ['brand' => 'Apple', 'storage' => '128GB', 'warranty_months' => 12], 8],
        ['Samsung Galaxy S25 Ultra', 'مۆبایل', 1720000, 1560000, 'serial', ['brand' => 'Samsung', 'storage' => '512GB', 'warranty_months' => 12], 3],
        ['Samsung Galaxy A56', 'مۆبایل', 545000, 480000, 'serial', ['brand' => 'Samsung', 'storage' => '256GB', 'warranty_months' => 12], 16],
        ['Xiaomi Redmi Note 14', 'مۆبایل', 335000, 290000, 'serial', ['brand' => 'Xiaomi', 'storage' => '256GB', 'warranty_months' => 12], 16],
        ['کەیبڵی USB-C بۆ Lightning', 'ئێکسسوار', 12000, 5000, 'none', ['brand' => 'Anker'], 80],
        ['کەیبڵی USB-C', 'ئێکسسوار', 7000, 3000, 'none', ['brand' => 'Baseus'], 120],
        ['شەحنەی خێرا 25W', 'ئێکسسوار', 18000, 9000, 'none', ['brand' => 'Samsung'], 60],
        ['شەحنەی 65W GaN', 'ئێکسسوار', 38000, 22000, 'none', ['brand' => 'Anker'], 25],
        ['پاوەربانکی 20000mAh', 'ئێکسسوار', 32000, 19000, 'none', ['brand' => 'Baseus'], 30],
        ['AirPods Pro 2', 'ئێکسسوار', 315000, 270000, 'none', ['brand' => 'Apple', 'warranty_months' => 12], 8],
        ['گلاسی شاشە (Full Glue)', 'ئێکسسوار', 5000, 1200, 'none', [], 200],
        ['کەڤەری سیلیکۆن', 'ئێکسسوار', 8000, 2500, 'none', [], 150],
        ['لاپتۆپی HP 250 G10 i5', 'کۆمپیوتەر', 860000, 760000, 'serial', ['brand' => 'HP', 'warranty_months' => 12], 3],
        ['ماوسی بێتەل', 'کۆمپیوتەر', 15000, 7000, 'none', ['brand' => 'Logitech'], 40],
        ['فلاشی 64GB', 'کۆمپیوتەر', 9000, 4500, 'none', ['brand' => 'SanDisk'], 70],
        ['برنجی تایلەندی ٥کگم', 'خواردن', 14500, 11800, 'batch', ['unit' => 'کیس'], 0],
        ['ڕۆنی خواردن ١.٨ لیتر', 'خواردن', 5250, 4300, 'batch', [], 0],
        ['شەکر ١کگم', 'خواردن', 1500, 1150, 'none', ['unit' => 'kg'], 150],
        ['تەماتە (کگم)', 'خواردن', 1250, 800, 'none', ['unit' => 'kg', 'scale' => true, 'plu' => '00012'], 120],
        ['نانی سەمون (٥ دانە)', 'خواردن', 1000, 650, 'none', [], 100],
        ['هێلکە (٣٠ دانە)', 'خواردن', 6500, 5400, 'batch', [], 0],
        ['چای لیپتۆن ١٠٠ کیسە', 'خواردنەوە', 4500, 3300, 'none', ['brand' => 'Lipton'], 60],
        ['نێسکافێ گۆڵد ٢٠٠گم', 'خواردنەوە', 17500, 13800, 'none', ['brand' => 'Nescafé'], 30],
        ['پێپسی ٣٣٠ملل', 'خواردنەوە', 500, 330, 'none', ['brand' => 'Pepsi', 'pack_name' => 'کارتۆن', 'pack_qty' => 24, 'pack_price' => 10500, 'pack_barcode' => '6290000000330'], 480],
        ['ئاوی معدەنی ٥٠٠ملل', 'خواردنەوە', 250, 150, 'none', ['pack_name' => 'کارتۆن', 'pack_qty' => 24, 'pack_price' => 5000, 'pack_barcode' => '6290000000500'], 720],
        ['شیری کاکا ١لیتر', 'خواردنەوە', 1750, 1250, 'batch', [], 0],
        ['پێرسیل ٣کگم', 'پاککەرەوە', 13000, 10200, 'none', ['brand' => 'Persil'], 30],
        ['فەیری ٧٥٠ملل', 'پاککەرەوە', 3500, 2550, 'none', ['brand' => 'Fairy'], 60],
        ['دیتۆڵ ٥٠٠ملل', 'پاککەرەوە', 4750, 3500, 'none', ['brand' => 'Dettol'], 40],
        ['کراسی پیاوانە - M - شین', 'جلوبەرگ', 32000, 18000, 'none', ['size' => 'M', 'color' => 'شین', 'model' => 'SHIRT-01'], 15],
        ['کراسی پیاوانە - L - شین', 'جلوبەرگ', 32000, 18000, 'none', ['size' => 'L', 'color' => 'شین', 'model' => 'SHIRT-01'], 15],
        ['پانتۆڵی جینز - 32', 'جلوبەرگ', 45000, 26000, 'none', ['size' => '32', 'model' => 'JEANS-07'], 12],
        ['Arencia Rice Mochi Cleanser', 'جوانکاری', 22000, 14000, 'batch', ['brand' => 'Arencia'], 0],
        ['کرێمی تیشکی خۆر SPF50', 'جوانکاری', 18000, 11000, 'batch', ['brand' => 'La Roche-Posay'], 0],
        ['شامپۆی Head & Shoulders', 'جوانکاری', 6500, 4800, 'none', ['brand' => 'Head & Shoulders'], 40],
        ['Panadol Extra 24 tab', 'دەرمان', 3500, 2300, 'batch', ['generic_name' => 'Paracetamol + Caffeine', 'active_ingredient' => 'Paracetamol 500mg', 'dosage_form' => 'Tablet', 'rx_required' => false], 0],
        ['Augmentin 1g', 'دەرمان', 9500, 6800, 'batch', ['generic_name' => 'Amoxicillin/Clavulanate', 'dosage_form' => 'Tablet', 'rx_required' => true], 0],
        ['Vitamin C 1000mg', 'دەرمان', 7500, 4900, 'batch', ['generic_name' => 'Ascorbic acid', 'dosage_form' => 'Effervescent'], 0],
        ['ئەنگوستیلەی زێڕ ٢١', 'زێڕ', 0, 0, 'serial', ['karat' => '21', 'weight_g' => 4.2, 'making_type' => 'per_g', 'making_charge' => 9000, 'stone_value' => 0, 'gold_priced' => true], 0],
        ['زنجیری زێڕ ١٨ - ٨گم', 'زێڕ', 0, 0, 'serial', ['karat' => '18', 'weight_g' => 8, 'making_type' => 'per_g', 'making_charge' => 7000, 'gold_priced' => true], 0],
        ['کتێبی شازادە بچکۆلە', 'کتێب و قرتاسیە', 8000, 5000, 'none', ['isbn' => '9789953881234', 'author' => 'Antoine de Saint-Exupéry', 'publisher' => 'دەزگای ئاراس'], 25],
        ['دەفتەری ١٠٠ لاپەڕە', 'کتێب و قرتاسیە', 1500, 800, 'none', [], 200],
        ['قاوەی لاتێ', 'خواردنگە', 4000, 0, 'recipe', ['recipe' => []], 0],
        ['قاوەی ئێسپرێسۆ', 'خواردنگە', 2500, 0, 'recipe', ['recipe' => []], 0],
        ['شیری قاوە (لیتر)', 'خواردنگە', 0, 1500, 'none', ['ingredient' => true], 400],
        ['قاوەی ئێسپرێسۆ (گرام)', 'خواردنگە', 0, 40, 'none', ['ingredient' => true], 40000],
        ['گۆڕینی شاشەی مۆبایل', 'خزمەتگوزاری', 45000, 0, 'service', [], 0],
        ['سۆفتوێر و فۆرمات', 'خزمەتگوزاری', 15000, 0, 'service', [], 0],
    ];
    $ids = []; $i = 0;
    foreach ($P as [$name, $cat, $price, $cost, $track, $extra]) {
        $i++;
        $type = in_array($track, ['recipe', 'service']) ? $track : 'stock';
        $prod = rec_save('product', array_merge(['name' => $name, 'sku' => 'KY-' . str_pad((string)$i, 4, '0', STR_PAD_LEFT), 'barcode' => '62' . str_pad((string)(10000000000 + $i * 7919), 11, '0', STR_PAD_LEFT),
            'category_id' => $cats[$cat], 'category' => $cat, 'price' => $price, 'wholesale_price' => round($price * 0.92, -2), 'cost' => $cost, 'type' => $type,
            'track' => in_array($track, ['batch', 'serial']) ? $track : 'none', 'unit' => $extra['unit'] ?? 'دانە', 'tax_pct' => 0, 'min_stock' => $track === 'serial' ? 1 : 10, 'reorder_qty' => $track === 'serial' ? 3 : 40, 'active' => true], $extra), false);
        $ids[$name] = $prod['id'];
    }
    rec_save('product', ['id' => $ids['قاوەی لاتێ'], 'recipe' => [['product_id' => $ids['شیری قاوە (لیتر)'], 'qty' => 0.25], ['product_id' => $ids['قاوەی ئێسپرێسۆ (گرام)'], 'qty' => 18]]], false);
    rec_save('product', ['id' => $ids['قاوەی ئێسپرێسۆ'], 'recipe' => [['product_id' => $ids['قاوەی ئێسپرێسۆ (گرام)'], 'qty' => 18]]], false);

    $S = [];
    foreach ([['کۆمپانیای ئاسیا بۆ بازرگانی', '07501112233', 'هەولێر', 30], ['Gulf Pharma Distribution', '07701234567', 'سلێمانی', 45], ['کۆمپانیای نەوا بۆ خۆراک', '07504445566', 'دهۆک', 15],
        ['Smart Mobile Wholesale', '07507001122', 'هەولێر', 30], ['زێڕنگری ڕۆژهەڵات', '07709990011', 'سلێمانی', 0], ['کۆمپانیای پاکی بۆ مادەی پاککەرەوە', '07502223311', 'هەولێر', 30]] as [$n, $ph, $c, $terms])
        $S[] = rec_save('supplier', ['name' => $n, 'phone' => $ph, 'city' => $c, 'payment_terms' => $terms], false);
    $C = [];
    $cities = ['هەولێر', 'سلێمانی', 'دهۆک', 'هەڵەبجە', 'زاخۆ', 'کۆیە', 'ڕانیە', 'کەرکووک', 'سۆران', 'چەمچەماڵ'];
    foreach ([['ئاراس محەمەد', 2000000], ['شیلان عەلی', 0], ['هاوکار ئەحمەد', 1500000], ['ڕێزان جەمال', 0], ['دیار قادر', 3000000], ['ژیان عومەر', 500000], ['بەهرۆز سەعید', 0], ['ئاوات کەریم', 1000000],
        ['نازدار حسێن', 0], ['سەروەر ڕەشید', 2000000], ['کاروان عەبدوڵا', 0], ['تارا مستەفا', 750000], ['هێرش فاروق', 0], ['بەناز ئیبراهیم', 0], ['شوان مەحمود', 1500000], ['لەیلا ئەنوەر', 0],
        ['زانا ئیسماعیل', 0], ['ڕۆژگار حەمە', 1000000], ['ئارام ئەمین', 0], ['سۆزان جەلال', 0]] as $k => [$n, $cl])
        $C[] = rec_save('customer', ['name' => $n, 'phone' => '0750' . str_pad((string)(1000000 + $k * 137911 % 8999999), 7, '0', STR_PAD_LEFT), 'city' => $cities[$k % count($cities)], 'credit_limit' => $cl, 'group' => 'retail', 'points' => 0,
            'birthday' => $k % 4 === 0 ? date('Y-m-d', strtotime('-' . (22 + $k) . ' years +' . ($k * 3) . ' days')) : ''], false);
    foreach ([['مارکێتی نەورۆز', 'دهۆک', 10000000], ['سوپەرمارکێتی لاڤ', 'هەولێر', 8000000], ['مۆبایل سەنتەری ئاسۆ', 'سلێمانی', 15000000]] as [$n, $c, $cl])
        $C[] = rec_save('customer', ['name' => $n, 'phone' => '07709' . mt_rand(100000, 999999), 'city' => $c, 'credit_limit' => $cl, 'group' => 'wholesale', 'price_list' => 'wholesale'], false);
    $wholesale = array_slice($C, -3);

    // opening stock 75 days ago (batches with realistic expiry, IMEIs for phones)
    $d0 = date('Y-m-d', strtotime('-75 days'));
    $lines = [];
    foreach ($P as [$name, $cat, $price, $cost, $track, $extra, $q]) {
        $id = $ids[$name];
        if ($track === 'serial') {
            $serials = [];
            if ($cat === 'زێڕ') { $serials = [($extra['karat'] === '21' ? 'G21-' : 'G18-') . '0001', ($extra['karat'] === '21' ? 'G21-' : 'G18-') . '0002', ($extra['karat'] === '21' ? 'G21-' : 'G18-') . '0003']; $cost = (int)round($extra['weight_g'] * ($extra['karat'] === '21' ? 121000 : 103000)); }
            else for ($k = 1; $k <= $q; $k++) $serials[] = '35' . substr(md5($name . $k), 0, 13);
            $lines[] = ['product_id' => $id, 'qty' => count($serials), 'price' => $cost, 'serials' => $serials];
        } elseif ($track === 'batch') {
            $lines[] = ['product_id' => $id, 'qty' => 60, 'price' => $cost, 'batch' => 'L' . date('ym', strtotime($d0)) . 'A', 'expiry' => date('Y-m-d', strtotime('+35 days'))];
            $lines[] = ['product_id' => $id, 'qty' => 260, 'price' => $cost, 'batch' => 'L' . date('ym', strtotime($d0)) . 'B', 'expiry' => date('Y-m-d', strtotime('+420 days'))];
        } elseif (!in_array($track, ['recipe', 'service'])) $lines[] = ['product_id' => $id, 'qty' => !empty($extra['ingredient']) || $q < 30 ? $q : max($q * 3, 260), 'price' => $cost];
    }
    post_doc(['type' => 'opening_stock', 'date' => $d0, 'warehouse_id' => $wh, 'lines' => $lines, 'currency' => base_cur()]);
    post_doc(['type' => 'opening_stock', 'date' => $d0, 'warehouse_id' => $wh2, 'lines' => [['product_id' => $ids['کەیبڵی USB-C'], 'qty' => 60, 'price' => 3000], ['product_id' => $ids['گلاسی شاشە (Full Glue)'], 'qty' => 100, 'price' => 1200], ['product_id' => $ids['کەڤەری سیلیکۆن'], 'qty' => 80, 'price' => 2500]], 'currency' => base_cur()]);
    $box = null; $usdBox = null; $fib = null; $wallet = null;
    foreach (rec_list('cashbox') as $cb) { $k = $cb['kind'] ?? 'cash'; if ($cb['currency'] === base_cur() && $k === 'cash') $box = $cb['id']; if ($cb['currency'] === 'USD') $usdBox = $cb['id']; if ($k === 'bank') $fib = $cb['id']; if ($k === 'wallet') $wallet = $cb['id']; }
    post_doc(['type' => 'cash_in', 'date' => $d0, 'cashbox_id' => $box, 'amount' => 40000000, 'account' => '3100', 'note' => 'سەرمایەی دەستپێک']);
    post_doc(['type' => 'cash_in', 'date' => $d0, 'cashbox_id' => $usdBox, 'amount' => 5000, 'account' => '3100', 'note' => 'سەرمایەی دۆلار']);

    // 60 days of trading — busier Thursdays/Fridays, cash · FIB · ZainCash · USD · credit, wholesale orders, café, phones
    $daily = ['کەیبڵی USB-C', 'گلاسی شاشە (Full Glue)', 'کەڤەری سیلیکۆن', 'شەحنەی خێرا 25W', 'پێپسی ٣٣٠ملل', 'ئاوی معدەنی ٥٠٠ملل', 'شەکر ١کگم', 'نانی سەمون (٥ دانە)', 'چای لیپتۆن ١٠٠ کیسە',
        'فەیری ٧٥٠ملل', 'دیتۆڵ ٥٠٠ملل', 'شامپۆی Head & Shoulders', 'دەفتەری ١٠٠ لاپەڕە', 'فلاشی 64GB', 'ماوسی بێتەل', 'کەیبڵی USB-C بۆ Lightning', 'تەماتە (کگم)', 'نێسکافێ گۆڵد ٢٠٠گم', 'پێرسیل ٣کگم',
        'برنجی تایلەندی ٥کگم', 'ڕۆنی خواردن ١.٨ لیتر', 'هێلکە (٣٠ دانە)', 'شیری کاکا ١لیتر', 'Panadol Extra 24 tab', 'Vitamin C 1000mg', 'قاوەی لاتێ', 'قاوەی ئێسپرێسۆ', 'پاوەربانکی 20000mAh', 'کرێمی تیشکی خۆر SPF50', 'Arencia Rice Mochi Cleanser'];
    $price = []; foreach ($P as [$name, , $pr]) $price[$name] = $pr;
    $usdRate = fn($d) => (float)(val("SELECT rate FROM fx_rates WHERE company_id=? AND currency='USD' AND date<=? ORDER BY date DESC LIMIT 1", [$company, $d]) ?: 1460);
    $n = 0;
    for ($day = 45; $day >= 0; $day--) {
        $date = date('Y-m-d', strtotime("-$day days")); $dow = (int)date('N', strtotime($date));
        $count = ($dow === 4 || $dow === 5 ? mt_rand(22, 30) : mt_rand(14, 21)) - ($day === 0 ? 8 : 0);
        for ($s = 0; $s < $count; $s++) {
            $ls = []; $pick = array_rand(array_flip($daily), mt_rand(1, 5)); if (!is_array($pick)) $pick = [$pick];
            foreach ($pick as $nm) $ls[] = ['product_id' => $ids[$nm], 'qty' => in_array($nm, ['پێپسی ٣٣٠ملل', 'ئاوی معدەنی ٥٠٠ملل', 'نانی سەمون (٥ دانە)']) ? mt_rand(2, 6) : (str_contains($nm, 'تەماتە') ? mt_rand(1, 3) : 1), 'price' => $price[$nm]];
            $tot = array_sum(array_map(fn($l) => $l['qty'] * $l['price'], $ls));
            $roll = mt_rand(1, 100); $party = null; $pay = [];
            if ($roll <= 58) $pay = [['cashbox_id' => $box, 'amount' => $tot, 'currency' => base_cur(), 'method' => 'cash']];
            elseif ($roll <= 74) $pay = [['cashbox_id' => $fib, 'amount' => $tot, 'currency' => base_cur(), 'method' => 'bank']];
            elseif ($roll <= 86) $pay = [['cashbox_id' => $wallet, 'amount' => $tot, 'currency' => base_cur(), 'method' => 'wallet']];
            elseif ($roll <= 93) { $u = ceil($tot / $usdRate($date)); $pay = [['cashbox_id' => $usdBox, 'amount' => $u, 'currency' => 'USD', 'method' => 'cash', 'rate' => $usdRate($date)]]; }
            else { $withLimit = array_values(array_filter(array_slice($C, 0, 20), fn($c) => (float)$c['credit_limit'] > 0)); $party = $withLimit[mt_rand(0, count($withLimit) - 1)]; }
            if (!$party && mt_rand(1, 100) <= 35) $party = $C[mt_rand(0, 19)];
            try { post_doc(['type' => 'sale', 'date' => $date, 'warehouse_id' => $wh, 'party_id' => $party['id'] ?? null, 'lines' => $ls, 'payments' => $pay, 'currency' => base_cur(), 'client_uuid' => "seed-$company-$day-$s"]); $n++; } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
        }
        // weekly wholesale order on credit, and phones a few times a week
        if ($dow === 1) { $w = $wholesale[$day % 3]; try { post_doc(['type' => 'sale', 'date' => $date, 'warehouse_id' => $wh, 'party_id' => $w['id'], 'price_list' => 'wholesale', 'lines' => [['product_id' => $ids['پێپسی ٣٣٠ملل'], 'qty' => 48, 'price' => round(500 * 0.92, -2)], ['product_id' => $ids['ئاوی معدەنی ٥٠٠ملل'], 'qty' => 48, 'price' => round(250 * 0.92, -2)], ['product_id' => $ids['شەکر ١کگم'], 'qty' => 10, 'price' => round(1500 * 0.92, -2)]], 'payments' => [], 'currency' => base_cur(), 'client_uuid' => "seed-w-$company-$day"]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
        if ($day % 2 === 0 || $dow === 5) {
            $phones = ['Samsung Galaxy A56', 'Xiaomi Redmi Note 14', 'iPhone 15 128GB', 'Samsung Galaxy A56', 'Xiaomi Redmi Note 14'];
            $ph = $phones[$day % 5]; $pid = $ids[$ph];
            $ser = val("SELECT serial FROM stock_moves WHERE company_id=? AND product_id=? GROUP BY serial HAVING SUM(qty)>0 ORDER BY serial LIMIT 1", [$company, $pid]);
            if ($ser) { $cu = $C[mt_rand(0, 19)]; $pr = $price[$ph]; $u = round($pr / $usdRate($date)); try { post_doc(['type' => 'sale', 'date' => $date, 'warehouse_id' => $wh, 'party_id' => $cu['id'], 'lines' => [['product_id' => $pid, 'qty' => 1, 'price' => $pr, 'serials' => [$ser]], ['product_id' => $ids['گلاسی شاشە (Full Glue)'], 'qty' => 1, 'price' => 5000]], 'payments' => [['cashbox_id' => $usdBox, 'amount' => $u, 'currency' => 'USD', 'method' => 'cash', 'rate' => $usdRate($date)], ['cashbox_id' => $box, 'amount' => max(0, $pr + 5000 - $u * $usdRate($date)), 'currency' => base_cur(), 'method' => 'cash']], 'currency' => base_cur(), 'client_uuid' => "seed-p-$company-$day"]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
        }
        // restock every 10 days (some on supplier credit), pay suppliers
        if ($day % 10 === 5) {
            try { post_doc(['type' => 'purchase', 'date' => $date, 'party_id' => $S[2]['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['پێپسی ٣٣٠ملل'], 'qty' => 240, 'price' => 330], ['product_id' => $ids['ئاوی معدەنی ٥٠٠ملل'], 'qty' => 240, 'price' => 150], ['product_id' => $ids['شەکر ١کگم'], 'qty' => 80, 'price' => 1150], ['product_id' => $ids['نانی سەمون (٥ دانە)'], 'qty' => 100, 'price' => 650]], 'payments' => $day % 20 === 5 ? [['cashbox_id' => $box, 'amount' => 330 * 240 + 150 * 240 + 1150 * 80 + 650 * 100, 'currency' => base_cur(), 'method' => 'cash']] : [], 'currency' => base_cur()]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
            try { post_doc(['type' => 'purchase', 'date' => $date, 'party_id' => $S[0]['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['کەیبڵی USB-C'], 'qty' => 50, 'price' => 2.1], ['product_id' => $ids['گلاسی شاشە (Full Glue)'], 'qty' => 100, 'price' => 0.8], ['product_id' => $ids['شەحنەی خێرا 25W'], 'qty' => 20, 'price' => 6.2]], 'currency' => 'USD', 'rate' => $usdRate($date), 'landed' => [['label' => 'گەیاندن', 'amount' => 25000]], 'payments' => []]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
        }
        if ($day % 15 === 0 && $day > 0) { try { post_doc(['type' => 'payment_out', 'date' => $date, 'party_id' => $S[2]['id'], 'cashbox_id' => $box, 'amount' => 600000, 'account' => '2100', 'note' => 'پارەدانی بەشێک لە قەرز']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
        // customers paying off debt
        $owes = fn($pid) => (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND party_id=? AND account IN ('1300','1350')", [$company, $pid]);
        if ($day % 3 === 2) { $cu = $C[mt_rand(0, 19)]; $ow = $owes($cu['id']); if ($ow >= 5000) try { post_doc(['type' => 'payment_in', 'date' => $date, 'party_id' => $cu['id'], 'cashbox_id' => mt_rand(0, 1) ? $box : $fib, 'amount' => round(min($ow, max(5000, $ow * mt_rand(40, 100) / 100)), -3) ?: $ow, 'account' => '1300', 'note' => 'وەرگرتنی قەرز']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
        if ($day % 9 === 4) { $w = $wholesale[$day % 3]; $ow = $owes($w['id']); if ($ow >= 10000) try { post_doc(['type' => 'payment_in', 'date' => $date, 'party_id' => $w['id'], 'cashbox_id' => $fib, 'amount' => round($ow * 0.7, -3), 'account' => '1300', 'note' => 'پارەی هەفتانە']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
        // monthly expenses (rent, generator, internet, salaries) and small daily costs
        if ((int)date('j', strtotime($date)) === 1) {
            foreach ([['6200', 1250000, 'کرێی مانگانەی دووکان'], ['6300', 225000, 'مۆلیدە (کارەبای ئەهلی)'], ['6300', 45000, 'ئینتەرنێت'], ['6100', 2550000, 'مووچەی کارمەندان'], ['6500', 150000, 'ڕیکلامی فەیسبووک و ئینستاگرام']] as [$acc, $amt, $note])
                try { post_doc(['type' => 'expense', 'date' => $date, 'cashbox_id' => $box, 'amount' => $amt, 'account' => $acc, 'note' => $note]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
        }
        if ($day % 7 === 3) { try { post_doc(['type' => 'expense', 'date' => $date, 'cashbox_id' => $box, 'amount' => 20000, 'account' => '6600', 'note' => 'گواستنەوە و بەنزین']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
    }
    // a return and a voided invoice (shows in the anti-fraud log)
    $rs = one("SELECT id, data FROM docs WHERE company_id=? AND type='sale' AND status='paid' ORDER BY date DESC LIMIT 1 OFFSET 5", [$company]);
    if ($rs) { $dl = jdec($rs['data'])['lines'][0] ?? null; if ($dl) try { post_doc(['type' => 'sale_return', 'ref_id' => $rs['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $dl['product_id'], 'qty' => 1, 'price' => $dl['price']]], 'payments' => [['cashbox_id' => $box, 'amount' => $dl['price'], 'currency' => base_cur()]], 'currency' => base_cur(), 'note' => 'کاڵاکە کاری نەدەکرد']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); } }
    $vd = val("SELECT id FROM docs WHERE company_id=? AND type='sale' AND status='paid' ORDER BY date DESC LIMIT 1 OFFSET 12", [$company]);
    if ($vd) try { void_doc((string)$vd, 'هەڵەی کاشێر — دووجار تۆمارکرا'); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    // gold sale and a cafe/restaurant setup
    $ring = rec_get($ids['ئەنگوستیلەی زێڕ ٢١']);
    try { $gp = 4.2 * 128000 + 4.2 * 9000; post_doc(['type' => 'sale', 'date' => date('Y-m-d', strtotime('-3 days')), 'warehouse_id' => $wh, 'party_id' => $C[1]['id'], 'lines' => [['product_id' => $ring['id'], 'qty' => 1, 'price' => $gp, 'serials' => ['G21-0001']]], 'payments' => [['cashbox_id' => $box, 'amount' => $gp, 'currency' => base_cur()]], 'currency' => base_cur()]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    // open quotes & orders, purchase order
    try { post_doc(['type' => 'quote', 'party_id' => $wholesale[2]['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['Samsung Galaxy A56'], 'qty' => 5, 'price' => 520000], ['product_id' => $ids['AirPods Pro 2'], 'qty' => 3, 'price' => 300000]], 'currency' => base_cur(), 'note' => 'نرخ بۆ ماوەی ٧ ڕۆژ']); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    try { post_doc(['type' => 'order', 'party_id' => $wholesale[0]['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['برنجی تایلەندی ٥کگم'], 'qty' => 20, 'price' => 13400]], 'currency' => base_cur()]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    try { post_doc(['type' => 'po', 'party_id' => $S[3]['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['iPhone 16 Pro 256GB'], 'qty' => 3, 'price' => 1500000], ['product_id' => $ids['Samsung Galaxy S25 Ultra'], 'qty' => 2, 'price' => 1560000]], 'currency' => base_cur()]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    foreach ([['T1', 4], ['T2', 4], ['T3', 2], ['T4', 6], ['T5', 4], ['VIP', 8]] as [$t, $seats]) rec_save('table', ['name' => $t, 'seats' => $seats, 'area' => $t === 'VIP' ? 'VIP' : 'هۆڵ'], false);
    foreach ([['ئاراس محەمەد', 'iPhone 13', 'شاشە شکاوە', 'in_progress', 85000], ['شیلان عەلی', 'Samsung A54', 'باتری', 'received', 35000], ['مارکێتی نەورۆز', 'HP LaserJet', 'کاغەز گیر دەخوات', 'ready', 25000], ['هاوکار ئەحمەد', 'MacBook Air', 'کیبۆرد کار ناکات', 'waiting_approval', 120000], ['ژیان عومەر', 'Xiaomi Note 12', 'سۆفتوێر', 'delivered', 15000]] as [$cn, $dev, $prob, $st, $est])
        rec_save('job', ['title' => $dev . ' — ' . $prob, 'kind' => 'repair', 'customer_name' => $cn, 'device' => $dev, 'problem' => $prob, 'status' => $st, 'estimate' => $est, 'received_at' => date('Y-m-d', strtotime('-' . mt_rand(0, 6) . ' days'))], false);
    foreach ([['هێمن ئەحمەد', 'کاشێر', 750000, '2025-02-01'], ['ڕێبین کەریم', 'تەکنیکاری مۆبایل', 900000, '2024-09-15'], ['سارا عەلی', 'بەڕێوەبەری فرۆشتن', 1100000, '2023-06-01'], ['کارزان یوسف', 'کۆگاوان', 650000, '2025-08-10'], ['دلنیا سەلام', 'ژمێریار', 950000, '2024-01-20'], ['ئەحمەد ڕەزا', 'گەیاندن', 600000, '2025-11-01']] as [$n2, $pos, $sal, $h])
        rec_save('employee', ['name' => $n2, 'position' => $pos, 'salary' => $sal, 'phone' => '0750' . mt_rand(1000000, 9999999), 'hired_at' => $h, 'status' => 'active'], false);
    rec_save('property', ['name' => 'شوقەی ٣ ژوور - ئیمپایەر', 'kind' => 'apartment', 'city' => 'هەولێر', 'area_m2' => 160, 'price' => 185000, 'rent' => 1100, 'currency' => 'USD', 'status' => 'available'], false);
    rec_save('property', ['name' => 'دووکان - شەقامی سالم', 'kind' => 'shop', 'city' => 'سلێمانی', 'area_m2' => 48, 'price' => 0, 'rent' => 900, 'currency' => 'USD', 'status' => 'rented'], false);
    foreach ([['کۆمپانیای دیلان', 'proposal', 12000000, 'Facebook'], ['قوتابخانەی ئاسمان', 'new', 4500000, 'Instagram'], ['هۆتێلی ڕۆتانا', 'negotiation', 28000000, 'Referral'], ['مۆبایل زۆن', 'won', 6000000, 'WhatsApp']] as [$n3, $st, $v, $src])
        rec_save('lead', ['name' => $n3, 'stage' => $st, 'value' => $v, 'source' => $src, 'phone' => '0750' . mt_rand(1000000, 9999999)], false);
    rec_save('giftcard', ['name' => 'GC-DEMO-0001', 'code' => 'GC-DEMO-0001', 'balance' => 0, 'active' => true], false);
    try { post_doc(['type' => 'giftcard_issue', 'code' => 'GC-NEWROZ-2026', 'amount' => 50000, 'cashbox_id' => $box]); } catch (Throwable $e) { $GLOBALS["seed_errors"][] = $e->getMessage(); }
    rec_save('asset', ['name' => 'لاپتۆپی کاشێر', 'category' => 'IT', 'cost' => 1200000, 'purchase_date' => date('Y-m-01', strtotime('-3 months')), 'life_years' => 3, 'accumulated' => 0], false);
    rec_save('asset', ['name' => 'ڕەفەی دووکان', 'category' => 'Furniture', 'cost' => 3500000, 'purchase_date' => date('Y-m-01', strtotime('-8 months')), 'life_years' => 5, 'accumulated' => 0], false);
    rec_save('promotion', ['name' => 'NEWROZ10', 'code' => 'NEWROZ10', 'kind' => 'pct', 'value' => 10, 'min_total' => 20000, 'active' => true], false);
    rec_save('promotion', ['name' => 'WELCOME5K', 'code' => 'WELCOME5K', 'kind' => 'fixed', 'value' => 5000, 'min_total' => 50000, 'active' => true], false);
    rec_save('installment', ['customer_name' => 'هاوکار ئەحمەد', 'name' => 'iPhone 15 — قیست', 'total' => 1080000, 'down' => 300000, 'months' => 6, 'monthly' => 130000, 'paid' => 2, 'status' => 'active', 'next_due' => date('Y-m-d', strtotime('+9 days'))], false);
    // realistic timestamps: business hours 09:00–21:00 local (UTC+3), today's never in the future
    $tz = (int)((new DateTimeZone(date_default_timezone_get()))->getOffset(new DateTime()) / 3600); $nowH = (int)gmdate('G');
    foreach (all('SELECT id, date FROM docs WHERE company_id=?', [$company]) as $dr) {
        $maxH = $dr['date'] === today() ? max(9 - $tz, min(21 - $tz, $nowH)) : 21 - $tz; $h = mt_rand(9 - $tz, max(9 - $tz, $maxH));
        q('UPDATE docs SET created_at=? WHERE id=?', [$dr['date'] . sprintf(' %02d:%02d:%02d', max(0, $h), mt_rand(0, 59), mt_rand(0, 59)), $dr['id']]);
    }
    q('DELETE FROM meta WHERE k=?', ['demo_anchor:' . $company]); ins('meta', ['k' => 'demo_anchor:' . $company, 'v' => today()]);
    Ctx::$company = $prev; Ctx::$user = $prevU; Ctx::$perms = $prevP; Ctx::$maxDiscount = $prevD;
}
