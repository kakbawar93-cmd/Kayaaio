<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved. Unauthorized copying or redistribution is prohibited.
// Reports — all figures come from the ledger / stock moves, so they always reconcile.
declare(strict_types=1);

function acc_map(): array { $m = []; foreach (all('SELECT code, name, name_en, type, parent FROM accounts WHERE company_id=? ORDER BY code', [cid()]) as $a) $m[$a['code']] = $a; return $m; }

function rpt_trial_balance(string $from, string $to): array {
    $rows = all('SELECT account, SUM(CASE WHEN date<? THEN debit-credit ELSE 0 END) opening, SUM(CASE WHEN date>=? AND date<=? THEN debit ELSE 0 END) debit,
        SUM(CASE WHEN date>=? AND date<=? THEN credit ELSE 0 END) credit FROM journal WHERE company_id=? AND date<=? GROUP BY account ORDER BY account', [$from, $from, $to, $from, $to, cid(), $to]);
    $m = acc_map(); $out = []; $td = 0; $tc = 0;
    foreach ($rows as $r) { $a = $m[$r['account']] ?? ['name' => $r['account'], 'name_en' => '', 'type' => '']; $close = $r['opening'] + $r['debit'] - $r['credit'];
        $out[] = ['account' => $r['account'], 'name' => $a['name'], 'name_en' => $a['name_en'], 'type' => $a['type'], 'opening' => r2((float)$r['opening']), 'debit' => r2((float)$r['debit']), 'credit' => r2((float)$r['credit']), 'closing' => r2($close)];
        $td += $r['debit']; $tc += $r['credit']; }
    return ['rows' => $out, 'total_debit' => r2($td), 'total_credit' => r2($tc), 'balanced' => abs($td - $tc) < 0.05];
}
function rpt_pl(string $from, string $to): array {
    $m = acc_map();
    $rows = all('SELECT account, SUM(credit-debit) v FROM journal WHERE company_id=? AND date>=? AND date<=? GROUP BY account', [cid(), $from, $to]);
    $inc = []; $exp = []; $ti = 0; $te = 0; $cogs = 0;
    foreach ($rows as $r) { $a = $m[$r['account']] ?? null; if (!$a) continue; $v = (float)$r['v'];
        if ($a['type'] === 'income') { $inc[] = ['account' => $r['account'], 'name' => $a['name'], 'name_en' => $a['name_en'], 'amount' => r2($v)]; $ti += $v; }
        if ($a['type'] === 'expense') { $exp[] = ['account' => $r['account'], 'name' => $a['name'], 'name_en' => $a['name_en'], 'amount' => r2(-$v)]; $te += -$v; if (str_starts_with($r['account'], '5')) $cogs += -$v; } }
    $rev = 0; foreach ($inc as $i) if (in_array($i['account'], ['4100', '4200'])) $rev += $i['amount'];
    return ['income' => $inc, 'expenses' => $exp, 'total_income' => r2($ti), 'total_expense' => r2($te), 'cogs' => r2($cogs), 'gross_profit' => r2($rev - $cogs), 'net_profit' => r2($ti - $te), 'margin_pct' => $rev ? r2(100 * ($ti - $te) / $rev) : 0];
}
function rpt_balance_sheet(string $asof): array {
    $m = acc_map();
    $rows = all('SELECT account, SUM(debit-credit) v FROM journal WHERE company_id=? AND date<=? GROUP BY account', [cid(), $asof]);
    $out = ['asset' => [], 'liability' => [], 'equity' => []]; $tot = ['asset' => 0, 'liability' => 0, 'equity' => 0]; $pl = 0;
    foreach ($rows as $r) { $a = $m[$r['account']] ?? null; if (!$a) continue; $v = (float)$r['v'];
        if (in_array($a['type'], ['income', 'expense'])) { $pl += -$v; continue; }
        $amt = $a['type'] === 'asset' ? $v : -$v;
        $out[$a['type']][] = ['account' => $r['account'], 'name' => $a['name'], 'name_en' => $a['name_en'], 'amount' => r2($amt)]; $tot[$a['type']] += $amt; }
    $out['equity'][] = ['account' => 'P&L', 'name' => 'قازانجی ئەم ماوەیە', 'name_en' => 'Current earnings', 'amount' => r2($pl)]; $tot['equity'] += $pl;
    return ['sections' => $out, 'totals' => array_map('r2', $tot), 'balanced' => abs($tot['asset'] - $tot['liability'] - $tot['equity']) < 0.5];
}
function rpt_stock(?string $wh = null): array {
    $p = [cid()]; $w = '';
    if ($wh) { $w = ' AND warehouse_id=?'; $p[] = $wh; }
    $q = []; foreach (all("SELECT product_id, warehouse_id, SUM(qty) q FROM stock_moves WHERE company_id=?$w GROUP BY product_id, warehouse_id", $p) as $r) { $q[$r['product_id']][$r['warehouse_id']] = (float)$r['q']; }
    $costs = []; foreach (all('SELECT product_id, avg_cost FROM item_costs WHERE company_id=?', [cid()]) as $r) $costs[$r['product_id']] = (float)$r['avg_cost'];
    $rows = []; $tv = 0;
    foreach (rec_list('product') as $pr) {
        if (in_array($pr['type'] ?? 'stock', ['service', 'recipe', 'non_stock'])) continue;
        $by = $q[$pr['id']] ?? []; $tq = array_sum($by); $c = $costs[$pr['id']] ?? (float)($pr['cost'] ?? 0);
        $row = ['id' => $pr['id'], 'name' => $pr['name'], 'sku' => $pr['sku'] ?? '', 'barcode' => $pr['barcode'] ?? '', 'category' => $pr['category'] ?? '', 'qty' => r4($tq), 'by_warehouse' => $by, 'min_stock' => (float)($pr['min_stock'] ?? 0), 'low' => $tq <= (float)($pr['min_stock'] ?? 0), 'price' => (float)($pr['price'] ?? 0)];
        if (can('cost.view')) { $row['avg_cost'] = r2($c); $row['value'] = r2($tq * $c); $tv += $tq * $c; }
        $rows[] = $row;
    }
    return ['rows' => $rows, 'total_value' => can('cost.view') ? r2($tv) : null];
}
function rpt_batches(int $days): array {
    $lim = date('Y-m-d', strtotime("+$days days"));
    $names = []; foreach (rec_list('product') as $p) $names[$p['id']] = $p['name'];
    $rows = all("SELECT product_id, warehouse_id, batch, expiry, SUM(qty) q FROM stock_moves WHERE company_id=? AND expiry<>'' GROUP BY product_id, warehouse_id, batch, expiry HAVING SUM(qty)>0.000001 ORDER BY expiry", [cid()]);
    $out = [];
    foreach ($rows as $r) { if ($r['expiry'] > $lim) continue; $out[] = ['product' => $names[$r['product_id']] ?? '?', 'product_id' => $r['product_id'], 'batch' => $r['batch'], 'expiry' => $r['expiry'], 'qty' => (float)$r['q'], 'days_left' => (int)floor((strtotime($r['expiry']) - strtotime(today())) / 86400), 'warehouse_id' => $r['warehouse_id']]; }
    return ['rows' => $out];
}
function rpt_parties(string $kind): array {
    $accs = $kind === 'supplier' ? ['2100'] : ($kind === 'employee' ? ['2400'] : ['1300', '1350']);
    $sign = $kind === 'customer' ? 1 : -1;
    $in = implode(',', array_fill(0, count($accs), '?'));
    $bal = []; foreach (all("SELECT party_id, SUM(debit-credit) b, MAX(date) last FROM journal WHERE company_id=? AND party_id IS NOT NULL AND account IN ($in) GROUP BY party_id", array_merge([cid()], $accs)) as $r) $bal[$r['party_id']] = [$sign * (float)$r['b'], $r['last']];
    $out = []; $tot = 0;
    foreach (rec_list($kind) as $p) { $b = $bal[$p['id']][0] ?? 0; $tot += $b;
        $out[] = ['id' => $p['id'], 'name' => $p['name'], 'phone' => $p['phone'] ?? '', 'city' => $p['city'] ?? '', 'balance' => r2($b), 'credit_limit' => (float)($p['credit_limit'] ?? 0), 'last' => $bal[$p['id']][1] ?? null, 'points' => $p['points'] ?? 0]; }
    usort($out, fn($a, $b) => $b['balance'] <=> $a['balance']);
    return ['rows' => $out, 'total' => r2($tot)];
}
function rpt_statement(string $party): array {
    $p = rec_get($party); if (!$p) fail('party_not_found');
    $kind = $p['_entity']; $accs = $kind === 'supplier' ? ['2100'] : ($kind === 'employee' ? ['2400'] : ['1300', '1350']); $sign = $kind === 'customer' ? 1 : -1;
    $in = implode(',', array_fill(0, count($accs), '?'));
    $rows = all("SELECT j.date, j.debit, j.credit, j.memo, j.account, j.currency, j.fx_amount, j.rate, d.number, d.type, d.id doc_id FROM journal j LEFT JOIN docs d ON d.id=j.doc_id WHERE j.company_id=? AND j.party_id=? AND j.account IN ($in) ORDER BY j.date, d.created_at", array_merge([cid(), $party], $accs));
    $run = 0; foreach ($rows as &$r) { $run += $sign * ((float)$r['debit'] - (float)$r['credit']); $r['balance'] = r2($run); }
    return ['party' => $p, 'rows' => $rows, 'balance' => r2($run)];
}
function rpt_aging(string $kind): array {
    $accs = $kind === 'supplier' ? ['2100'] : ['1300', '1350']; $sign = $kind === 'supplier' ? -1 : 1;
    $in = implode(',', array_fill(0, count($accs), '?'));
    $by = [];
    foreach (all("SELECT party_id, date, debit, credit FROM journal WHERE company_id=? AND party_id IS NOT NULL AND account IN ($in) ORDER BY date", array_merge([cid()], $accs)) as $r) {
        $v = $sign * ((float)$r['debit'] - (float)$r['credit']); $by[$r['party_id']][] = [$r['date'], $v]; }
    $out = [];
    foreach ($by as $pid => $mv) {
        $open = []; $credit = 0;
        foreach ($mv as [$d, $v]) { if ($v > 0) $open[] = [$d, $v]; else $credit += -$v; }
        foreach ($open as &$o) { $use = min($o[1], $credit); $o[1] -= $use; $credit -= $use; }
        $b = ['0_30' => 0, '31_60' => 0, '61_90' => 0, '90p' => 0];
        foreach ($open as [$d, $v]) { if ($v <= 0.5) continue; $age = (strtotime(today()) - strtotime($d)) / 86400;
            $b[$age <= 30 ? '0_30' : ($age <= 60 ? '31_60' : ($age <= 90 ? '61_90' : '90p'))] += $v; }
        $tot = array_sum($b); if ($tot < 0.5) continue;
        $old = null; foreach ($open as [$d, $v]) if ($v > 0.5) { $old = $d; break; }
        $p = rec_get($pid); $out[] = ['party_id' => $pid, 'name' => $p['name'] ?? '?', 'phone' => $p['phone'] ?? '', 'buckets' => array_map('r2', $b), 'total' => r2($tot),
            'oldest_days' => $old ? (int)floor((strtotime(today()) - strtotime($old)) / 86400) : 0, 'credit_limit' => (float)($p['credit_limit'] ?? 0)];
    }
    usort($out, fn($a, $b) => $b['total'] <=> $a['total']);
    return ['rows' => $out];
}
function rpt_sales(string $from, string $to): array {
    $docs = all("SELECT d.*, r.label wh FROM docs d LEFT JOIN records r ON r.id=d.warehouse_id WHERE d.company_id=? AND d.type IN ('sale','sale_return') AND d.status<>'void' AND d.date>=? AND d.date<=? ORDER BY d.date", [cid(), $from, $to]);
    $byDay = []; $byProd = []; $byUser = []; $byCust = []; $byPay = []; $byCat = []; $rev = 0; $cost = 0; $n = 0;
    $cats = []; foreach (rec_list('product') as $p) $cats[$p['id']] = $p['category'] ?? '-';
    foreach ($docs as $d) {
        $data = jdec($d['data']); $sg = $d['type'] === 'sale' ? 1 : -1; if ($sg > 0) $n++;
        $byDay[$d['date']] = ($byDay[$d['date']] ?? 0) + $sg * (float)$d['total_base'];
        $u = $data['user_name'] ?? '?'; $byUser[$u] = ($byUser[$u] ?? 0) + $sg * (float)$d['total_base'];
        $cn = ($data['party_name'] ?? '') ?: '—'; $byCust[$cn] = ($byCust[$cn] ?? 0) + $sg * (float)$d['total_base'];
        foreach ($data['lines'] ?? [] as $l) {
            $k = $l['product_id']; $rb = (float)($l['revenue_base'] ?? 0); $cb = (float)($l['cost_base'] ?? 0);
            $byProd[$k] ??= ['name' => $l['name'], 'qty' => 0, 'revenue' => 0, 'cost' => 0];
            $byProd[$k]['qty'] += $sg * (float)$l['qty']; $byProd[$k]['revenue'] += $rb; $byProd[$k]['cost'] += $cb;
            $c = $cats[$k] ?? '-'; $byCat[$c] = ($byCat[$c] ?? 0) + $rb; $rev += $rb; $cost += $cb;
        }
        foreach ($data['payments'] ?? [] as $py) { $m = $py['cashbox'] ?? '?'; $byPay[$m] = ($byPay[$m] ?? 0) + (float)$py['amount'] * (float)$py['rate']; }
        if (!empty($data['change_base'])) { $byPay['- change'] = ($byPay['- change'] ?? 0) - (float)$data['change_base']; }
    }
    $prods = array_values(array_map(function ($p) { $p['profit'] = $p['revenue'] - $p['cost']; $p['margin'] = $p['revenue'] ? 100 * $p['profit'] / $p['revenue'] : 0; return array_map(fn($v) => is_float($v) ? r2($v) : $v, $p); }, $byProd));
    usort($prods, fn($a, $b) => $b['revenue'] <=> $a['revenue']);
    if (!can('cost.view')) { foreach ($prods as &$p) unset($p['cost'], $p['profit'], $p['margin']); $cost = null; }
    ksort($byDay);
    return ['by_day' => $byDay, 'by_product' => $prods, 'by_user' => $byUser, 'by_customer' => $byCust, 'by_payment' => $byPay, 'by_category' => $byCat, 'revenue' => r2($rev), 'cost' => $cost === null ? null : r2($cost), 'profit' => $cost === null ? null : r2($rev - $cost), 'invoices' => $n];
}
function rpt_cash(): array {
    $out = [];
    $bal = []; foreach (all('SELECT cashbox_id, SUM(amount) a FROM cash_moves WHERE company_id=? GROUP BY cashbox_id', [cid()]) as $r) $bal[$r['cashbox_id']] = (float)$r['a'];
    foreach (rec_list('cashbox') as $b) $out[] = ['id' => $b['id'], 'name' => $b['name'], 'currency' => $b['currency'], 'kind' => $b['kind'] ?? 'cash', 'balance' => r2($bal[$b['id']] ?? 0)];
    $pos = [];
    foreach (all('SELECT * FROM fx_positions WHERE company_id=?', [cid()]) as $p) {
        $cur = null; try { $cur = fx_rate($p['currency']); } catch (Throwable $e) {}
        $pos[] = ['currency' => $p['currency'], 'qty' => r2((float)$p['qty']), 'avg_rate' => r4((float)$p['avg_rate']), 'market_rate' => $cur, 'unrealized' => $cur ? r2((float)$p['qty'] * ($cur - (float)$p['avg_rate'])) : null];
    }
    return ['cashboxes' => $out, 'positions' => $pos];
}
function rpt_dashboard(): array {
    $t = today(); $m0 = date('Y-m-01'); $d14 = date('Y-m-d', strtotime('-13 days'));
    $sum = fn($from, $to) => (float)val("SELECT COALESCE(SUM(CASE WHEN type='sale' THEN total_base ELSE -total_base END),0) FROM docs WHERE company_id=? AND type IN ('sale','sale_return') AND status<>'void' AND date>=? AND date<=?", [cid(), $from, $to]);
    $series = []; for ($i = 13; $i >= 0; $i--) { $d = date('Y-m-d', strtotime("-$i days")); $series[$d] = 0; }
    foreach (all("SELECT date, SUM(CASE WHEN type='sale' THEN total_base ELSE -total_base END) v FROM docs WHERE company_id=? AND type IN ('sale','sale_return') AND status<>'void' AND date>=? GROUP BY date", [cid(), $d14]) as $r) $series[$r['date']] = r2((float)$r['v']);
    $pl = rpt_pl(date('Y-m-d', strtotime('-29 days')), $t); // profit KPIs: rolling 30 days (a month-to-date P&L looks negative right after rent day)
    $stock = rpt_stock(); $low = array_values(array_filter($stock['rows'], fn($r) => $r['low']));
    $exp = rpt_batches((int)settings()['expiry_alert_days'])['rows'];
    $sales = rpt_sales($m0, $t);
    $ar = (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account IN ('1300','1350')", [cid()]);
    $ap = -(float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account='2100'", [cid()]);
    $recent = all("SELECT id, type, number, date, total, currency, status, total_base FROM docs WHERE company_id=? ORDER BY created_at DESC LIMIT 8", [cid()]);
    $insights = [];
    if ($low) $insights[] = ['level' => 'warn', 'key' => 'ins_low_stock', 'n' => count($low)];
    if ($exp) $insights[] = ['level' => 'warn', 'key' => 'ins_expiring', 'n' => count($exp)];
    $avg7 = array_sum(array_slice($series, 0, 7)) / 7; $last7 = array_sum(array_slice($series, 7)) / 7;
    if ($avg7 > 0) $insights[] = ['level' => $last7 >= $avg7 ? 'good' : 'bad', 'key' => 'ins_trend', 'n' => r2(100 * ($last7 - $avg7) / $avg7)];
    $big = (int)val("SELECT COUNT(*) FROM audit WHERE company_id=? AND action='void' AND at>=?", [cid(), date('Y-m-d', strtotime('-7 days'))]);
    if ($big > 2) $insights[] = ['level' => 'bad', 'key' => 'ins_voids', 'n' => $big];
    $sold = array_column($sales['by_product'], 'name');
    $dead = 0; foreach ($stock['rows'] as $r) if ($r['qty'] > 0 && !in_array($r['name'], $sold, true)) $dead++;
    if ($dead) $insights[] = ['level' => 'info', 'key' => 'ins_dead', 'n' => $dead];
    $openJobs = 0; foreach (rec_list('job') as $j) if (!in_array($j['status'] ?? '', ['delivered', 'cancelled'])) $openJobs++;
    $y = date('Y-m-d', strtotime('-1 day')); $pm0 = date('Y-m-01', strtotime('first day of last month')); $pmT = date('Y-m-d', min(strtotime('last day of last month'), strtotime('-1 month')));
    $hours = array_fill(0, 24, 0.0); $tz = (new DateTimeZone(date_default_timezone_get()))->getOffset(new DateTime()) / 3600;
    foreach (all("SELECT created_at, total_base, type FROM docs WHERE company_id=? AND type IN ('sale','sale_return') AND status<>'void' AND date=?", [cid(), $t]) as $r) { $h = ((int)substr((string)$r['created_at'], 11, 2) + (int)$tz + 24) % 24; $hours[$h] += ($r['type'] === 'sale' ? 1 : -1) * (float)$r['total_base']; }
    $todayN = (int)val("SELECT COUNT(*) FROM docs WHERE company_id=? AND type='sale' AND status<>'void' AND date=?", [cid(), $t]);
    $customersN = (int)val("SELECT COUNT(DISTINCT party_id) FROM docs WHERE company_id=? AND type='sale' AND status<>'void' AND date>=? AND party_id IS NOT NULL", [cid(), $m0]);
    return ['today' => r2($sum($t, $t)), 'month' => r2($sum($m0, $t)), 'series' => $series, 'gross_profit' => can('cost.view') ? $pl['gross_profit'] : null, 'net_profit' => can('accounting.view') ? $pl['net_profit'] : null,
        'ar' => r2($ar), 'ap' => r2($ap), 'low_stock' => array_slice($low, 0, 8), 'low_count' => count($low), 'expiring' => array_slice($exp, 0, 8), 'expiring_count' => count($exp),
        'top' => array_slice($sales['by_product'], 0, 6), 'cash' => rpt_cash(), 'recent' => $recent, 'insights' => $insights, 'invoices_month' => $sales['invoices'], 'open_jobs' => $openJobs,
        'by_category' => $sales['by_category'], 'by_payment' => $sales['by_payment'], 'yesterday' => r2($sum($y, $y)), 'prev_month' => r2($sum($pm0, $pmT)), 'hours' => array_map('r2', $hours), 'income_30' => can('accounting.view') || can('cost.view') ? r2((float)($pl['total_income'] ?? 0)) : null, 'today_count' => $todayN, 'customers_month' => $customersN,
        'setup' => ['products' => count($stock['rows']) + count(array_filter(rec_list('product'), fn($p) => in_array($p['type'] ?? '', ['service', 'recipe']))), 'customers' => count(rec_list('customer')) - 1, 'users' => (int)val("SELECT COUNT(*) FROM users WHERE username NOT LIKE 'pass:%'"),
            'sales' => (int)val("SELECT COUNT(*) FROM docs WHERE company_id=? AND type='sale'", [cid()]), 'rates' => (int)val('SELECT COUNT(*) FROM fx_rates WHERE company_id=?', [cid()]), 'branding' => (bool)(settings()['logo'] || settings()['phone']), 'passes' => (int)val('SELECT COUNT(*) FROM access_passes')]];
}
function rpt_integrity(): array {
    $checks = [];
    $tb = rpt_trial_balance('1900-01-01', '2999-12-31'); $checks[] = ['key' => 'chk_tb', 'ok' => $tb['balanced'], 'detail' => $tb['total_debit'] . ' / ' . $tb['total_credit']];
    $inv = (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account='1400'", [cid()]);
    $sv = (float)val('SELECT COALESCE(SUM(qty*cost_base),0) FROM stock_moves WHERE company_id=?', [cid()]);
    $checks[] = ['key' => 'chk_inventory', 'ok' => abs($inv - $sv) < max(1, abs($inv) * 0.02), 'detail' => r2($inv) . ' / ' . r2($sv)];
    $ar = (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account IN ('1300','1350')", [cid()]);
    $arp = (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account IN ('1300','1350') AND party_id IS NOT NULL", [cid()]);
    $checks[] = ['key' => 'chk_ar', 'ok' => abs($ar - $arp) < 1, 'detail' => r2($ar) . ' / ' . r2($arp)];
    $cashBase = (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND dim IS NOT NULL AND account IN ('1100','1200')", [cid()]);
    $cm = 0.0; foreach (rpt_cash()['cashboxes'] as $b) { if ($b['currency'] === base_cur()) $cm += $b['balance']; }
    foreach (all('SELECT qty, avg_rate FROM fx_positions WHERE company_id=?', [cid()]) as $p) $cm += (float)$p['qty'] * (float)$p['avg_rate'];
    $checks[] = ['key' => 'chk_cash', 'ok' => abs($cashBase - $cm) < max(1, abs($cm) * 0.001), 'detail' => r2($cashBase) . ' / ' . r2($cm)];
    $dupes = (int)val('SELECT COUNT(*) FROM (SELECT client_uuid FROM docs WHERE client_uuid IS NOT NULL GROUP BY client_uuid HAVING COUNT(*)>1) x');
    $checks[] = ['key' => 'chk_dupes', 'ok' => $dupes === 0, 'detail' => (string)$dupes];
    $unb = all('SELECT doc_id, SUM(debit)-SUM(credit) d FROM journal WHERE company_id=? GROUP BY doc_id HAVING ABS(SUM(debit)-SUM(credit))>0.01', [cid()]);
    $checks[] = ['key' => 'chk_docs', 'ok' => !$unb, 'detail' => (string)count($unb)];
    $neg = (int)val('SELECT COUNT(*) FROM (SELECT product_id, warehouse_id FROM stock_moves WHERE company_id=? GROUP BY product_id, warehouse_id HAVING SUM(qty) < -0.0001) x', [cid()]);
    $checks[] = ['key' => 'chk_negative', 'ok' => $neg === 0, 'detail' => (string)$neg];
    return ['checks' => $checks, 'ok' => !array_filter($checks, fn($c) => !$c['ok'])];
}
function rpt_ledger(string $acc, string $from, string $to): array {
    $open = (float)val('SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND account=? AND date<?', [cid(), $acc, $from]);
    $rows = all('SELECT j.date, j.debit, j.credit, j.memo, j.currency, j.fx_amount, j.rate, d.number, d.type, d.id doc_id FROM journal j LEFT JOIN docs d ON d.id=j.doc_id WHERE j.company_id=? AND j.account=? AND j.date>=? AND j.date<=? ORDER BY j.date, d.created_at LIMIT 3000', [cid(), $acc, $from, $to]);
    $run = $open; foreach ($rows as &$r) { $run += (float)$r['debit'] - (float)$r['credit']; $r['balance'] = r2($run); }
    return ['opening' => r2($open), 'rows' => $rows, 'closing' => r2($run)];
}
function rpt_shift(string $id): array {
    $s = one('SELECT * FROM shifts WHERE id=? AND company_id=?', [$id, cid()]); if (!$s) fail('shift_not_found');
    $exp = shift_expected($s);
    $docs = all("SELECT type, COUNT(*) n, SUM(total_base) t FROM docs WHERE shift_id=? AND status<>'void' GROUP BY type", [$id]);
    return ['shift' => array_merge($s, ['opening' => jdec($s['opening']), 'counted' => jdec($s['counted'])]), 'expected' => $exp, 'docs' => $docs];
}
function shift_expected(array $s): array {
    $op = jdec($s['opening']); $exp = [];
    foreach ($op as $box => $amt) $exp[$box] = (float)$amt;
    foreach (all('SELECT cashbox_id, SUM(amount) a FROM cash_moves WHERE shift_id=? GROUP BY cashbox_id', [$s['id']]) as $r) $exp[$r['cashbox_id']] = ($exp[$r['cashbox_id']] ?? 0) + (float)$r['a'];
    return array_map('r2', $exp);
}

function rpt_notifications(): array {
    $n = []; $t = today();
    $add = function (string $lvl, string $icon, string $key, $num, string $href) use (&$n) { if ($num) $n[] = ['level' => $lvl, 'icon' => $icon, 'key' => $key, 'n' => $num, 'href' => $href]; };
    if (can('inventory.view')) {
        $low = 0; foreach (rpt_stock()['rows'] as $r) if ($r['low']) $low++;
        $add('warn', '▦', 'ntf_low', $low, '#/stock');
        $add('warn', '⏳', 'ntf_expiring', count(rpt_batches((int)settings()['expiry_alert_days'])['rows']), '#/batches');
        $exp = 0; foreach (rpt_batches(0)['rows'] as $r) if ($r['days_left'] < 0) $exp++;
        $add('bad', '⛔', 'ntf_expired', $exp, '#/batches');
    }
    if (can('sales.view')) {
        $od = 0; $sum = 0.0; foreach (rec_list('installment') as $i) foreach ((array)($i['schedule'] ?? []) as $s) if (($s['due'] ?? '9') < $t && (float)($s['paid'] ?? 0) < (float)($s['amount'] ?? 0)) { $od++; $sum += (float)$s['amount'] - (float)($s['paid'] ?? 0); }
        $add('bad', '💳', 'ntf_installments', $od, '#/e/installment');
        $over = 0; foreach (rpt_parties('customer')['rows'] as $c) if ($c['credit_limit'] > 0 && $c['balance'] > $c['credit_limit']) $over++;
        $add('bad', '☺', 'ntf_credit', $over, '#/parties/customer');
    }
    if (can('industry.use')) {
        $ready = 0; foreach (rec_list('job') as $j) if (($j['status'] ?? '') === 'ready') $ready++;
        $add('good', '🛠', 'ntf_jobs_ready', $ready, '#/jobs');
        $late = 0; foreach (rec_list('job') as $j) if (!empty($j['due']) && $j['due'] < $t && !in_array($j['status'] ?? '', ['ready', 'delivered'])) $late++;
        $add('bad', '⏰', 'ntf_jobs_late', $late, '#/jobs');
        $le = 0; foreach (rec_list('lease') as $l) if (!empty($l['end']) && $l['end'] >= $t && $l['end'] <= date('Y-m-d', strtotime('+30 days'))) $le++;
        $add('info', '🏢', 'ntf_leases', $le, '#/e/lease');
        $ev = 0; foreach (rec_list('event') as $e) if (($e['date'] ?? '') >= $t && ($e['date'] ?? '') <= date('Y-m-d', strtotime('+7 days'))) $ev++;
        $add('info', '🎉', 'ntf_events', $ev, '#/calendar');
    }
    if (can('admin.passes')) {
        $soon = (int)val('SELECT COUNT(*) FROM access_passes WHERE revoked=0 AND expires_at IS NOT NULL AND expires_at>? AND expires_at<?', [now(), gmdate('Y-m-d H:i:s', time() + 3600)]);
        $add('info', '🎟', 'ntf_passes', $soon, '#/admin/passes');
    }
    $sh = one("SELECT opened_at FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']]);
    if ($sh && $sh['opened_at'] < gmdate('Y-m-d H:i:s', time() - 16 * 3600)) $add('warn', '⏱', 'ntf_shift', 1, '#/pos');
    if (can('accounting.view') && !rpt_integrity()['ok']) $add('bad', '✗', 'ntf_integrity', 1, '#/integrity');
    return $n;
}

/** end-of-day (Z) summary for one day or a range — sales, returns, profit, money in/out, by payment & user */
function rpt_eod(string $from, string $to): array {
    $sales = rpt_sales($from, $to);
    $sum = fn(string $types) => (float)val("SELECT COALESCE(SUM(total_base),0) FROM docs WHERE company_id=? AND type IN ($types) AND status<>'void' AND date>=? AND date<=?", [cid(), $from, $to]);
    $cnt = fn(string $types) => (int)val("SELECT COUNT(*) FROM docs WHERE company_id=? AND type IN ($types) AND status<>'void' AND date>=? AND date<=?", [cid(), $from, $to]);
    $credit = (float)val("SELECT COALESCE(SUM(total_base - paid_base),0) FROM docs WHERE company_id=? AND type='sale' AND status IN ('unpaid','partial') AND date>=? AND date<=?", [cid(), $from, $to]);
    $moves = []; foreach (all("SELECT cm.cashbox_id, SUM(CASE WHEN cm.amount>0 THEN cm.amount ELSE 0 END) i, SUM(CASE WHEN cm.amount<0 THEN -cm.amount ELSE 0 END) o FROM cash_moves cm WHERE cm.company_id=? AND cm.date>=? AND cm.date<=? GROUP BY cm.cashbox_id", [cid(), $from, $to]) as $r) $moves[$r['cashbox_id']] = $r;
    $boxes = array_map(fn($b) => $b + ['in' => r2((float)($moves[$b['id']]['i'] ?? 0)), 'out' => r2((float)($moves[$b['id']]['o'] ?? 0))], rpt_cash()['cashboxes']);
    $exp = all("SELECT d.number, d.total_base, d.data FROM docs d WHERE d.company_id=? AND d.type='expense' AND d.status<>'void' AND d.date>=? AND d.date<=? ORDER BY d.created_at", [cid(), $from, $to]);
    return ['from' => $from, 'to' => $to, 'revenue' => $sales['revenue'], 'cost' => $sales['cost'], 'profit' => $sales['profit'], 'invoices' => $sales['invoices'],
        'returns' => r2($sum("'sale_return'")), 'returns_n' => $cnt("'sale_return'"), 'received' => r2($sum("'payment_in'")), 'paid_out' => r2($sum("'payment_out'")),
        'expenses' => r2($sum("'expense'")), 'expense_list' => array_map(fn($e) => ['number' => $e['number'], 'amount' => r2((float)$e['total_base']), 'note' => jdec($e['data'])['note'] ?? ''], $exp),
        'purchases' => r2($sum("'purchase'")), 'credit_given' => r2($credit), 'voids' => (int)val("SELECT COUNT(*) FROM docs WHERE company_id=? AND status='void' AND date>=? AND date<=?", [cid(), $from, $to]),
        'by_payment' => $sales['by_payment'], 'by_user' => $sales['by_user'], 'top' => array_slice(array_values(array_filter($sales['by_product'], fn($p) => true)), 0, 8), 'cashboxes' => $boxes,
        'avg_ticket' => $sales['invoices'] ? r2($sales['revenue'] / $sales['invoices']) : 0];
}
/** products at or below their minimum — suggested quantity to order */
function rpt_reorder(?string $wh = null): array {
    $q = []; foreach (all('SELECT product_id, SUM(qty) q FROM stock_moves WHERE company_id=?' . ($wh ? ' AND warehouse_id=?' : '') . ' GROUP BY product_id', $wh ? [cid(), $wh] : [cid()]) as $r) $q[$r['product_id']] = (float)$r['q'];
    $sold = []; foreach (all("SELECT product_id, -SUM(qty) s FROM stock_moves WHERE company_id=? AND qty<0 AND date>=? GROUP BY product_id", [cid(), date('Y-m-d', strtotime('-30 days'))]) as $r) $sold[$r['product_id']] = (float)$r['s'];
    $out = [];
    foreach (rec_list('product', '', 30000) as $p) {
        if (($p['type'] ?? 'stock') !== 'stock' || isset($p['active']) && !$p['active']) continue;
        $min = (float)($p['min_stock'] ?? 0); $on = $q[$p['id']] ?? 0; $s30 = $sold[$p['id']] ?? 0;
        if ($min <= 0 && !($s30 > 0 && $on <= $s30 * 0.25)) continue;
        if ($on > $min && !($s30 > 0 && $on <= $s30 * 0.25)) continue;
        $sug = (float)($p['reorder_qty'] ?? 0) ?: max($min * 2 - $on, ceil($s30) - $on, 1);
        $out[] = ['id' => $p['id'], 'name' => $p['name'], 'sku' => $p['sku'] ?? '', 'on_hand' => r2($on), 'min' => $min, 'sold_30' => r2($s30), 'days_left' => $s30 > 0 ? (int)floor($on / ($s30 / 30)) : null, 'suggest' => r2($sug), 'cost' => can('cost.view') ? (float)($p['cost'] ?? 0) : null, 'supplier' => $p['supplier'] ?? ''];
    }
    usort($out, fn($a, $b) => ($a['days_left'] ?? 9999) <=> ($b['days_left'] ?? 9999));
    return $out;
}
/** voided documents — who, when, why (anti-fraud log) */
function rpt_voids(string $from, string $to): array {
    return array_map(function ($d) { $x = jdec($d['data']); return ['id' => $d['id'], 'type' => $d['type'], 'number' => $d['number'], 'date' => $d['date'], 'total' => r2((float)$d['total_base']), 'user' => $x['user_name'] ?? '', 'void_by' => $x['void_by'] ?? '', 'void_at' => $x['void_at'] ?? '', 'reason' => $x['void_reason'] ?? '', 'party' => $x['party_name'] ?? '']; },
        all("SELECT id, type, number, date, total_base, data FROM docs WHERE company_id=? AND status='void' AND date>=? AND date<=? ORDER BY date DESC, created_at DESC LIMIT 1000", [cid(), $from, $to]));
}
