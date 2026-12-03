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
    if ($prev !== KAYA_VERSION) {
        $log = jdec(val("SELECT v FROM meta WHERE k='migrations'")); $log[] = ['from' => $prev, 'to' => KAYA_VERSION, 'at' => gmdate('Y-m-d H:i:s')];
        if (val("SELECT 1 FROM meta WHERE k='migrations'")) q("UPDATE meta SET v=? WHERE k='migrations'", [jd(array_slice($log, -50))]); else ins('meta', ['k' => 'migrations', 'v' => jd($log)]);
        if (!is_mysql()) { try { db()->exec('PRAGMA optimize'); } catch (Throwable $e) {} }
    }
}

/** once a day: prune dead sessions, rotate automatic SQLite backups (14 kept), refresh planner stats */
function auto_maintenance(): void {
    $day = gmdate('Y-m-d');
    try { if (val("SELECT v FROM meta WHERE k='maint_day'") === $day) return; } catch (Throwable $e) { return; }
    if (val("SELECT 1 FROM meta WHERE k='maint_day'")) q("UPDATE meta SET v=? WHERE k='maint_day'", [$day]); else ins('meta', ['k' => 'maint_day', 'v' => $day]);
    try { q('DELETE FROM sessions WHERE expires_at<?', [gmdate('Y-m-d H:i:s', time() - 86400 * 7)]); } catch (Throwable $e) {}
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
    $prev = Ctx::$company; $prevU = Ctx::$user; $prevP = Ctx::$perms;
    Ctx::$company = $company; Ctx::$perms = ['*']; Ctx::$maxDiscount = 100;
    Ctx::$user = one('SELECT * FROM users WHERE id=?', [$ownerId]);
    set_settings(['industries' => array_keys(INDUSTRIES), 'primary_industry' => 'retail', 'gold_rates' => ['24' => 146000, '22' => 134000, '21' => 128000, '18' => 109500],
        'fx_board' => ['USD' => ['buy' => 1455, 'sell' => 1465], 'EUR' => ['buy' => 1680, 'sell' => 1700], 'TRY' => ['buy' => 33, 'sell' => 35]], 'public_catalog' => true]);
    $wh = rec_list('warehouse')[0]['id'];
    $cats = [];
    foreach (['مۆبایل', 'ئێکسسوار', 'خواردن', 'جلوبەرگ', 'جوانکاری', 'دەرمان', 'زێڕ', 'کتێب', 'خواردنگە', 'خزمەتگوزاری'] as $c) $cats[$c] = rec_save('category', ['name' => $c], false)['id'];
    $P = [
        ['iPhone 16 Pro 256GB', 'مۆبایل', 1650000, 1500000, 'serial', ['brand' => 'Apple', 'storage' => '256GB', 'color' => 'Titanium', 'condition' => 'new', 'warranty_months' => 12]],
        ['Samsung Galaxy S25', 'مۆبایل', 1180000, 1050000, 'serial', ['brand' => 'Samsung', 'storage' => '256GB', 'warranty_months' => 12]],
        ['کەیبڵی USB-C', 'ئێکسسوار', 7000, 3000, 'none', ['brand' => 'Anker']],
        ['شەحنەی خێرا 25W', 'ئێکسسوار', 18000, 9000, 'none', []],
        ['برنجی تایلەندی ٥کگم', 'خواردن', 14500, 11800, 'batch', ['unit' => 'کیس']],
        ['شیری کاکا ١لیتر', 'خواردن', 1750, 1250, 'batch', []],
        ['تەماتە (کگم)', 'خواردن', 1250, 800, 'none', ['unit' => 'kg', 'scale' => true, 'plu' => '00012']],
        ['کراسی پیاوانە - M - شین', 'جلوبەرگ', 32000, 18000, 'none', ['size' => 'M', 'color' => 'شین', 'model' => 'SHIRT-01']],
        ['کراسی پیاوانە - L - شین', 'جلوبەرگ', 32000, 18000, 'none', ['size' => 'L', 'color' => 'شین', 'model' => 'SHIRT-01']],
        ['Arencia Rice Mochi Cleanser', 'جوانکاری', 22000, 14000, 'batch', ['brand' => 'Arencia', 'shade' => '']],
        ['Panadol Extra 24 tab', 'دەرمان', 3500, 2300, 'batch', ['generic_name' => 'Paracetamol + Caffeine', 'active_ingredient' => 'Paracetamol 500mg', 'dosage_form' => 'Tablet', 'rx_required' => false]],
        ['Augmentin 1g', 'دەرمان', 9500, 6800, 'batch', ['generic_name' => 'Amoxicillin/Clavulanate', 'dosage_form' => 'Tablet', 'rx_required' => true]],
        ['ئەنگوستیلەی زێڕ ٢١', 'زێڕ', 0, 0, 'serial', ['karat' => '21', 'weight_g' => 4.2, 'making_type' => 'per_g', 'making_charge' => 9000, 'stone_value' => 0, 'gold_priced' => true]],
        ['کتێبی شازادە بچکۆلە', 'کتێب', 8000, 5000, 'none', ['isbn' => '9789953881234', 'author' => 'Antoine de Saint-Exupéry', 'publisher' => 'دەزگای ئاراس']],
        ['قاوەی لاتێ', 'خواردنگە', 4000, 0, 'recipe', ['recipe' => []]],
        ['شیری قاوە (لیتر)', 'خواردنگە', 0, 1500, 'none', ['ingredient' => true]],
        ['قاوەی ئێسپرێسۆ (گرام)', 'خواردنگە', 0, 40, 'none', ['ingredient' => true]],
        ['گۆڕینی شاشەی مۆبایل', 'خزمەتگوزاری', 45000, 0, 'service', []],
    ];
    $ids = [];
    $i = 0;
    foreach ($P as [$name, $cat, $price, $cost, $track, $extra]) {
        $i++;
        $type = in_array($track, ['recipe', 'service']) ? $track : 'stock';
        $prod = rec_save('product', array_merge(['name' => $name, 'sku' => 'KY-' . str_pad((string)$i, 4, '0', STR_PAD_LEFT), 'barcode' => '62' . str_pad((string)(10000000000 + $i * 7919), 11, '0', STR_PAD_LEFT),
            'category_id' => $cats[$cat], 'category' => $cat, 'price' => $price, 'wholesale_price' => round($price * 0.9, -2), 'cost' => $cost, 'type' => $type,
            'track' => in_array($track, ['batch', 'serial']) ? $track : 'none', 'unit' => $extra['unit'] ?? 'دانە', 'tax_pct' => 0, 'min_stock' => 5, 'active' => true], $extra), false);
        $ids[$name] = $prod['id'];
    }
    // recipe for latte
    $latte = rec_get($ids['قاوەی لاتێ']);
    rec_save('product', ['id' => $latte['id'], 'recipe' => [['product_id' => $ids['شیری قاوە (لیتر)'], 'qty' => 0.25], ['product_id' => $ids['قاوەی ئێسپرێسۆ (گرام)'], 'qty' => 18]]], false);

    $sup = rec_save('supplier', ['name' => 'کۆمپانیای ئاسیا بۆ بازرگانی', 'phone' => '07501112233', 'city' => 'هەولێر', 'payment_terms' => 30], false);
    $sup2 = rec_save('supplier', ['name' => 'Gulf Pharma Distribution', 'phone' => '07701234567', 'city' => 'سلێمانی'], false);
    $c1 = rec_save('customer', ['name' => 'ئاراس محەمەد', 'phone' => '07501234567', 'city' => 'هەولێر', 'credit_limit' => 2000000, 'group' => 'retail', 'points' => 0], false);
    $c2 = rec_save('customer', ['name' => 'مارکێتی نەورۆز', 'phone' => '07709876543', 'city' => 'دهۆک', 'credit_limit' => 10000000, 'group' => 'wholesale', 'price_list' => 'wholesale'], false);
    rec_save('customer', ['name' => 'شیلان عەلی', 'phone' => '07502223344', 'city' => 'سلێمانی', 'credit_limit' => 0, 'birthday' => '1996-03-21'], false);

    $exp1 = date('Y-m-d', strtotime('+40 days')); $exp2 = date('Y-m-d', strtotime('+400 days'));
    $lines = [];
    foreach ($P as [$name, $cat, $price, $cost, $track]) {
        if (in_array($track, ['recipe', 'service'])) continue;
        $id = $ids[$name];
        if ($track === 'serial') {
            $serials = [];
            for ($k = 1; $k <= 3; $k++) $serials[] = '35' . substr(md5($name . $k), 0, 13);
            if ($name === 'ئەنگوستیلەی زێڕ ٢١') { $cost = 560000; $serials = ['G21-0001', 'G21-0002']; }
            $lines[] = ['product_id' => $id, 'qty' => count($serials), 'price' => $cost, 'serials' => $serials];
        } elseif ($track === 'batch') {
            $lines[] = ['product_id' => $id, 'qty' => 20, 'price' => $cost, 'batch' => 'B' . date('ym') . 'A', 'expiry' => $exp1];
            $lines[] = ['product_id' => $id, 'qty' => 30, 'price' => $cost, 'batch' => 'B' . date('ym') . 'B', 'expiry' => $exp2];
        } else {
            $lines[] = ['product_id' => $id, 'qty' => str_contains($name, 'قاوە') || str_contains($name, 'شیری قاوە') ? 2000 : 40, 'price' => $cost];
        }
    }
    $d = date('Y-m-d', strtotime('-20 days'));
    post_doc(['type' => 'opening_stock', 'date' => $d, 'warehouse_id' => $wh, 'lines' => $lines, 'currency' => base_cur()]);
    $cash = rec_list('cashbox');
    $box = null; $usdBox = null;
    foreach ($cash as $cb) { if ($cb['currency'] === base_cur() && ($cb['kind'] ?? '') === 'cash') $box = $cb['id']; if ($cb['currency'] === 'USD') $usdBox = $cb['id']; }
    post_doc(['type' => 'cash_in', 'date' => $d, 'cashbox_id' => $box, 'amount' => 25000000, 'account' => '3100', 'note' => 'سەرمایەی دەستپێک']);
    // sales over last 14 days
    $sellable = ['کەیبڵی USB-C', 'شەحنەی خێرا 25W', 'برنجی تایلەندی ٥کگم', 'شیری کاکا ١لیتر', 'کراسی پیاوانە - M - شین', 'Arencia Rice Mochi Cleanser', 'Panadol Extra 24 tab', 'کتێبی شازادە بچکۆلە', 'قاوەی لاتێ'];
    mt_srand(21);
    for ($day = 14; $day >= 0; $day--) {
        $n = mt_rand(2, 4);
        for ($s = 0; $s < $n; $s++) {
            $ls = [];
            foreach (array_rand(array_flip($sellable), 2) as $nm) { $p = rec_get($ids[$nm]); $ls[] = ['product_id' => $p['id'], 'qty' => mt_rand(1, 3), 'price' => $p['price']]; }
            $tot = array_sum(array_map(fn($l) => $l['qty'] * $l['price'], $ls));
            post_doc(['type' => 'sale', 'date' => date('Y-m-d', strtotime("-$day days")), 'warehouse_id' => $wh, 'party_id' => $s === 0 && $day % 5 === 0 ? $c2['id'] : null,
                'lines' => $ls, 'payments' => ($s === 0 && $day % 5 === 0) ? [] : [['cashbox_id' => $box, 'amount' => $tot, 'currency' => base_cur(), 'method' => 'cash']], 'currency' => base_cur(),
                'client_uuid' => 'seed-' . $company . "-$day-$s"]);
        }
    }
    $iph = rec_get($ids['iPhone 16 Pro 256GB']);
    $ser = val("SELECT serial FROM stock_moves WHERE company_id=? AND product_id=? AND qty>0 ORDER BY serial LIMIT 1", [$company, $iph['id']]);
    post_doc(['type' => 'sale', 'warehouse_id' => $wh, 'party_id' => $c1['id'], 'lines' => [['product_id' => $iph['id'], 'qty' => 1, 'price' => $iph['price'], 'serials' => [$ser]]],
        'payments' => [['cashbox_id' => $usdBox, 'amount' => 800, 'currency' => 'USD', 'method' => 'cash']], 'currency' => base_cur()]);
    post_doc(['type' => 'expense', 'cashbox_id' => $box, 'amount' => 1500000, 'account' => '6200', 'note' => 'کرێی مانگانەی دووکان']);
    post_doc(['type' => 'purchase', 'party_id' => $sup['id'], 'warehouse_id' => $wh, 'lines' => [['product_id' => $ids['کەیبڵی USB-C'], 'qty' => 50, 'price' => 2.2]], 'currency' => 'USD',
        'landed' => [['label' => 'گەیاندن', 'amount' => 25000]], 'payments' => []]);
    foreach ([['T1', 4], ['T2', 4], ['T3', 2], ['T4', 6], ['VIP', 8]] as [$t, $seats]) rec_save('table', ['name' => $t, 'seats' => $seats, 'area' => $t === 'VIP' ? 'VIP' : 'هۆڵ'], false);
    foreach ([['ئاراس محەمەد', 'iPhone 13', 'شاشە شکاوە', 'in_progress'], ['شیلان عەلی', 'Samsung A54', 'باتری', 'received'], ['مارکێتی نەورۆز', 'HP LaserJet', 'کاغەز گیر دەخوات', 'ready']] as [$cn, $dev, $prob, $st])
        rec_save('job', ['title' => $dev . ' — ' . $prob, 'kind' => 'repair', 'customer_name' => $cn, 'device' => $dev, 'problem' => $prob, 'status' => $st, 'estimate' => 45000, 'received_at' => today()], false);
    rec_save('employee', ['name' => 'هێمن ئەحمەد', 'position' => 'کاشێر', 'salary' => 750000, 'phone' => '07505556677', 'hired_at' => '2025-02-01', 'status' => 'active'], false);
    rec_save('employee', ['name' => 'ڕێبین کەریم', 'position' => 'تەکنیکار', 'salary' => 900000, 'phone' => '07507778899', 'hired_at' => '2024-09-15', 'status' => 'active'], false);
    rec_save('property', ['name' => 'شوقەی ٣ ژوور - ئیمپایەر', 'kind' => 'apartment', 'city' => 'هەولێر', 'area_m2' => 160, 'price' => 185000, 'rent' => 1100, 'currency' => 'USD', 'status' => 'available'], false);
    rec_save('lead', ['name' => 'کۆمپانیای دیلان', 'stage' => 'proposal', 'value' => 12000000, 'source' => 'Facebook', 'phone' => '07501239999'], false);
    rec_save('giftcard', ['name' => 'GC-DEMO-0001', 'code' => 'GC-DEMO-0001', 'balance' => 0, 'active' => true], false);
    rec_save('asset', ['name' => 'لاپتۆپی کاشێر', 'category' => 'IT', 'cost' => 1200000, 'purchase_date' => date('Y-m-01', strtotime('-3 months')), 'life_years' => 3, 'accumulated' => 0], false);
    rec_save('promotion', ['name' => 'NEWROZ10', 'code' => 'NEWROZ10', 'kind' => 'pct', 'value' => 10, 'min_total' => 20000, 'active' => true], false);
    Ctx::$company = $prev; Ctx::$user = $prevU; Ctx::$perms = $prevP;
}
