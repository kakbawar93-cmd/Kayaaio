<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved. Unauthorized copying or redistribution is prohibited.
// Posting engine: every business document updates stock, cash, parties and the double-entry ledger in ONE transaction.
declare(strict_types=1);

const INDUSTRIES = ['mobile' => 1, 'computer' => 1, 'supermarket' => 1, 'retail' => 1, 'clothing' => 1, 'cosmetics' => 1, 'pharmacy' => 1,
    'exchange' => 1, 'vape' => 1, 'realestate' => 1, 'automotive' => 1, 'furniture' => 1, 'construction' => 1, 'appliances' => 1, 'gold' => 1,
    'bookshop' => 1, 'restaurant' => 1, 'wholesale' => 1, 'printing' => 1, 'online' => 1, 'hospitality' => 1, 'service' => 1, 'heating' => 1];

const NON_POSTING = ['quote', 'order', 'po', 'kot', 'delivery_note'];

final class JE {
    public array $lines = [];
    public function add(string|int $acc, float $dr, float $cr, ?string $party = null, ?string $dim = null, ?string $cur = null, ?float $fx = null, ?float $rate = null, string $memo = ''): void {
        if (abs($dr) < 0.000001 && abs($cr) < 0.000001) return;
        if ($dr < 0) { $cr -= $dr; $dr = 0; }
        if ($cr < 0) { $dr -= $cr; $cr = 0; }
        $acc = (string)$acc; $this->lines[] = compact('acc', 'dr', 'cr', 'party', 'dim', 'cur', 'fx', 'rate', 'memo');
    }
    public function diff(): float { return array_sum(array_column($this->lines, 'dr')) - array_sum(array_column($this->lines, 'cr')); }
}

function fx_rate(string $cur, ?string $date = null): float {
    if ($cur === base_cur()) return 1.0;
    $r = val('SELECT rate FROM fx_rates WHERE company_id=? AND currency=? AND date<=? ORDER BY date DESC, id DESC LIMIT 1', [cid(), $cur, $date ?: today()]);
    if (!$r) $r = val('SELECT rate FROM fx_rates WHERE company_id=? AND currency=? ORDER BY date DESC, id DESC LIMIT 1', [cid(), $cur]);
    if (!$r) fail('no_rate:' . $cur);
    return (float)$r;
}

// ---------- cash with FX positions (realized gains) ----------
function cash(JE $je, array $doc, string $boxId, float $amount, float $rate, string $memo = ''): float {
    $box = rec_get($boxId, 'cashbox');
    if (!$box) fail('cashbox_not_found');
    if (!empty($box['branch_only']) && false) {}
    $cur = $box['currency'];
    $acc = $box['account'] ?? '1100';
    $base = base_cur();
    if ($cur === $base) $rate = 1.0;
    $valBase = $amount * $rate;
    if ($cur === $base) {
        $je->add($acc, max($valBase, 0), max(-$valBase, 0), null, $boxId, $cur, $amount, 1, $memo);
    } else {
        $pos = one('SELECT * FROM fx_positions WHERE company_id=? AND currency=?', [cid(), $cur]) ?: ['qty' => 0, 'avg_rate' => $rate];
        $qty = (float)$pos['qty']; $avg = (float)$pos['avg_rate'] ?: $rate;
        if ($amount >= 0) {
            $nq = max($qty, 0) + $amount;
            $navg = $nq > 0 ? (max($qty, 0) * $avg + $amount * $rate) / $nq : $rate;
            $je->add($acc, $valBase, 0, null, $boxId, $cur, $amount, $rate, $memo);
            $newQty = $qty + $amount;
        } else {
            $out = -$amount; $book = $out * $avg;
            $je->add($acc, 0, $book, null, $boxId, $cur, $amount, $avg, $memo);
            $gain = $out * $rate - $book; // proceeds at today's rate minus book value
            if (abs($gain) > 0.000001) $je->add('4300', $gain < 0 ? -$gain : 0, $gain > 0 ? $gain : 0, null, null, $cur, null, null, 'FX realized');
            $navg = $avg; $newQty = $qty - $out;
        }
        if (one('SELECT 1 FROM fx_positions WHERE company_id=? AND currency=?', [cid(), $cur])) q('UPDATE fx_positions SET qty=?, avg_rate=? WHERE company_id=? AND currency=?', [$newQty, $navg, cid(), $cur]);
        else ins('fx_positions', ['company_id' => cid(), 'currency' => $cur, 'qty' => $newQty, 'avg_rate' => $navg]);
    }
    $shift = one("SELECT id FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']]);
    ins('cash_moves', ['id' => uid(), 'company_id' => cid(), 'cashbox_id' => $boxId, 'doc_id' => $doc['id'], 'shift_id' => $shift['id'] ?? null,
        'amount' => $amount, 'currency' => $cur, 'rate' => $rate, 'date' => $doc['date'], 'memo' => mb_substr($memo, 0, 250)]);
    return $valBase;
}

// ---------- stock ----------
function onhand(string $pid, ?string $wh = null, ?string $batch = null, ?string $serial = null): float {
    $sql = 'SELECT COALESCE(SUM(qty),0) FROM stock_moves WHERE company_id=? AND product_id=?'; $p = [cid(), $pid];
    if ($wh) { $sql .= ' AND warehouse_id=?'; $p[] = $wh; }
    if ($batch !== null) { $sql .= ' AND batch=?'; $p[] = $batch; }
    if ($serial !== null) { $sql .= ' AND serial=?'; $p[] = $serial; }
    return (float)val($sql, $p);
}
function avg_cost(string $pid, ?array $prod = null): float {
    $c = val('SELECT avg_cost FROM item_costs WHERE company_id=? AND product_id=?', [cid(), $pid]);
    if ($c !== null) return (float)$c;
    $prod = $prod ?: rec_get($pid, 'product');
    return (float)($prod['cost'] ?? 0);
}
function set_avg(string $pid, float $c): void {
    if (val('SELECT 1 FROM item_costs WHERE company_id=? AND product_id=?', [cid(), $pid])) q('UPDATE item_costs SET avg_cost=? WHERE company_id=? AND product_id=?', [$c, cid(), $pid]);
    else ins('item_costs', ['company_id' => cid(), 'product_id' => $pid, 'avg_cost' => $c]);
}
function move(array $doc, string $pid, string $wh, float $qty, float $cost, string $batch = '', string $expiry = '', string $serial = ''): void {
    ins('stock_moves', ['id' => uid(), 'company_id' => cid(), 'doc_id' => $doc['id'], 'product_id' => $pid, 'warehouse_id' => $wh, 'batch' => $batch,
        'serial' => $serial, 'expiry' => $expiry, 'qty' => $qty, 'cost_base' => $cost, 'date' => $doc['date']]);
}
function stock_in(array $doc, array $p, string $wh, float $qty, float $unit, string $batch = '', string $expiry = '', array $serials = [], bool $updAvg = true): float {
    if ($updAvg) {
        $tq = onhand($p['id']); $old = avg_cost($p['id'], $p);
        $new = ($tq <= 0) ? $unit : (($tq * $old + $qty * $unit) / ($tq + $qty));
        set_avg($p['id'], $new);
    }
    if (($p['track'] ?? 'none') === 'serial') {
        if (count($serials) !== (int)round($qty)) fail('serials_required:' . $p['name']);
        foreach ($serials as $s) {
            $s = trim((string)$s);
            if ($s === '') fail('serial_empty');
            if ($doc['type'] !== 'sale_return' && onhand($p['id'], null, null, $s) > 0) fail('serial_exists:' . $s);
            move($doc, $p['id'], $wh, 1, $unit, $batch, $expiry, $s);
        }
    } else {
        if (($p['track'] ?? 'none') === 'batch' && $batch === '') $batch = 'NB';
        move($doc, $p['id'], $wh, $qty, $unit, $batch, $expiry);
    }
    return $qty * $unit;
}
/** @return array{cost: float, moves: array} */
function stock_out(array $doc, array $p, string $wh, float $qty, ?string $batch = null, array $serials = []): array {
    $s = settings(); $avg = avg_cost($p['id'], $p); $moves = [];
    $track = $p['track'] ?? 'none';
    if ($track === 'serial') {
        if (count($serials) !== (int)round($qty)) fail('serials_required:' . $p['name']);
        foreach ($serials as $sr) {
            $sr = trim((string)$sr);
            $row = one('SELECT batch, expiry, cost_base FROM stock_moves WHERE company_id=? AND product_id=? AND serial=? AND qty>0 ORDER BY date DESC LIMIT 1', [cid(), $p['id'], $sr]);
            if (onhand($p['id'], $wh, null, $sr) < 1) fail('serial_not_available:' . $sr);
            $c = (float)($row['cost_base'] ?? $avg); // specific identification for serial items
            move($doc, $p['id'], $wh, -1, $c, $row['batch'] ?? '', $row['expiry'] ?? '', $sr);
            $moves[] = ['batch' => $row['batch'] ?? '', 'expiry' => $row['expiry'] ?? '', 'serial' => $sr, 'qty' => 1, 'cost' => $c];
        }
        return ['cost' => array_sum(array_column($moves, 'cost')), 'moves' => $moves];
    }
    if ($track === 'batch') {
        $sql = "SELECT batch, expiry, SUM(qty) q FROM stock_moves WHERE company_id=? AND product_id=? AND warehouse_id=?" . ($batch ? ' AND batch=?' : '') .
            " GROUP BY batch, expiry HAVING SUM(qty) > 0.000001 ORDER BY CASE WHEN expiry='' THEN 1 ELSE 0 END, expiry, batch";
        $rows = all($sql, $batch ? [cid(), $p['id'], $wh, $batch] : [cid(), $p['id'], $wh]);
        $left = $qty;
        foreach ($rows as $r) {
            if ($left <= 0.000001) break;
            if ($r['expiry'] !== '' && $r['expiry'] < $doc['date'] && $s['block_expired'] && in_array($doc['type'], ['sale', 'transfer'])) {
                if ($batch) fail('batch_expired:' . $r['batch']);
                continue;
            }
            $take = min($left, (float)$r['q']);
            move($doc, $p['id'], $wh, -$take, $avg, $r['batch'], $r['expiry']);
            $moves[] = ['batch' => $r['batch'], 'expiry' => $r['expiry'], 'serial' => '', 'qty' => $take, 'cost' => $take * $avg];
            $left -= $take;
        }
        if ($left > 0.000001) {
            if (!$s['allow_negative_stock']) fail('insufficient_stock:' . $p['name']);
            move($doc, $p['id'], $wh, -$left, $avg, 'NEG');
            $moves[] = ['batch' => 'NEG', 'expiry' => '', 'serial' => '', 'qty' => $left, 'cost' => $left * $avg];
        }
        return ['cost' => $qty * $avg, 'moves' => $moves];
    }
    if (!$s['allow_negative_stock'] && onhand($p['id'], $wh) + 0.000001 < $qty) fail('insufficient_stock:' . $p['name']);
    move($doc, $p['id'], $wh, -$qty, $avg);
    return ['cost' => $qty * $avg, 'moves' => [['batch' => '', 'expiry' => '', 'serial' => '', 'qty' => $qty, 'cost' => $qty * $avg]]];
}
function consume(array $doc, array $p, string $wh, float $qty, ?string $batch, array $serials): float {
    $type = $p['type'] ?? 'stock';
    if ($type === 'service' || $type === 'non_stock') return (float)($p['cost'] ?? 0) * $qty;
    if ($type === 'recipe' || $type === 'kit') {
        $c = 0.0;
        foreach (($p['recipe'] ?? []) as $comp) {
            $cp = rec_get($comp['product_id'], 'product');
            if ($cp) $c += consume($doc, $cp, $wh, $qty * (float)$comp['qty'], null, []);
        }
        return $c;
    }
    return stock_out($doc, $p, $wh, $qty, $batch ?: null, $serials)['cost'];
}

function list_price(array $p, ?array $cust, float $rate, string $pl = 'retail'): array {
    if (!empty($p['gold_priced'])) {
        $s = settings(); $gr = (float)($s['gold_rates'][(string)($p['karat'] ?? '21')] ?? 0); $w = (float)($p['weight_g'] ?? 0);
        $mk = ($p['making_type'] ?? 'per_g') === 'fixed' ? (float)($p['making_charge'] ?? 0) : $w * (float)($p['making_charge'] ?? 0);
        $v = $w * $gr + $mk + (float)($p['stone_value'] ?? 0);
        return [$v / $rate, $v / $rate];
    }
    $pc = (string)($p['price_currency'] ?? '') ?: base_cur(); $k = $pc === base_cur() ? 1.0 : fx_rate($pc);
    $r = (float)($p['price'] ?? 0) * $k; $w = ((float)($p['wholesale_price'] ?? 0) * $k) ?: $r;
    $sp = $cust['special_prices'][$p['id'] ?? ''] ?? null; // negotiated customer price (base currency)
    if ($sp !== null && $sp !== '' && (float)$sp > 0) return [$r / $rate, (float)$sp / $rate];
    $tier = $pl !== 'retail' && $pl !== '' ? $pl : (string)($cust['price_list'] ?? 'retail');
    $f = ['wholesale' => 'wholesale_price', 'master' => 'master_price', 'company' => 'company_price'][$tier] ?? null;
    if (!$f) return [$r / $rate, $r / $rate];
    $v = ((float)($p[$f] ?? 0) * $k) ?: $w;
    return [$r / $rate, $v / $rate];
}

function load_party(?string $id): ?array {
    if (!$id) return null;
    $r = rec_get($id);
    if (!$r) fail('party_not_found');
    return $r;
}
function party_balance(string $pid, array $accs = ['1300', '1350']): float {
    $in = implode(',', array_fill(0, count($accs), '?'));
    return (float)val("SELECT COALESCE(SUM(debit-credit),0) FROM journal WHERE company_id=? AND party_id=? AND account IN ($in)", array_merge([cid(), $pid], $accs));
}

// ---------- main entry ----------
function post_doc(array $in): array {
    $type = (string)($in['type'] ?? '');
    $perm = ['sale' => ['pos.sell', 'sales.create'], 'sale_return' => ['pos.return', 'sales.create'], 'purchase' => ['purchases.create'], 'purchase_return' => ['purchases.create'],
        'opening_stock' => ['inventory.adjust'], 'transfer' => ['inventory.transfer'], 'adjustment' => ['inventory.adjust'], 'payment_in' => ['cash.manage', 'sales.create', 'pos.credit'],
        'payment_out' => ['cash.manage', 'purchases.create'], 'expense' => ['cash.manage'], 'cash_in' => ['cash.manage'], 'cash_out' => ['cash.manage'], 'cash_transfer' => ['cash.manage'],
        'fx_deal' => ['fx.manage'], 'journal' => ['accounting.journal'], 'payroll' => ['payroll.run'], 'giftcard_issue' => ['pos.sell', 'sales.create'], 'depreciation' => ['accounting.journal'],
        'quote' => ['sales.create', 'pos.sell'], 'order' => ['sales.create', 'pos.sell'], 'po' => ['purchases.create'], 'kot' => ['pos.sell'], 'delivery_note' => ['sales.create']][$type] ?? null;
    if (!$perm) fail('unknown_doc_type');
    if (!array_filter($perm, 'can')) fail('permission_denied:' . $perm[0], 403);

    if (!empty($in['client_uuid'])) {
        $ex = one('SELECT id FROM docs WHERE client_uuid=?', [$in['client_uuid']]);
        if ($ex) { $d = doc_get($ex['id']); $d['duplicate'] = true; return $d; }
    }
    $s = settings();
    $date = substr((string)($in['date'] ?? today()), 0, 10) ?: today();
    if (!empty($s['lock_date']) && $date <= $s['lock_date']) fail('period_locked:' . $s['lock_date']);
    $cur = (string)($in['currency'] ?? base_cur()) ?: base_cur();
    $rate = $cur === base_cur() ? 1.0 : ((float)($in['rate'] ?? 0) ?: fx_rate($cur, $date));
    $whs = rec_list('warehouse');
    $wh = (string)($in['warehouse_id'] ?? '') ?: ($whs[0]['id'] ?? '');
    $doc = ['id' => uid(), 'type' => $type, 'date' => $date];
    $data = ['note' => (string)($in['note'] ?? ''), 'lines' => [], 'payments' => [], 'meta' => $in['meta'] ?? new stdClass()];
    foreach (['table', 'channel', 'coupon', 'price_list', 'from_warehouse_id', 'to_warehouse_id', 'side', 'party_name', 'party_phone', 'due_date', 'month', 'prescription', 'age_verified', 'status_flow'] as $k)
        if (isset($in[$k])) $data[$k] = $in[$k];
    $party = load_party($in['party_id'] ?? null);
    $je = new JE();
    $total = 0.0; $totalBase = 0.0; $paidBase = 0.0; $costBase = 0.0; $status = 'posted';

    $own = !db()->inTransaction();
    if ($own) db()->beginTransaction();
    if ($own && !empty($in['client_uuid']) && ($__ex = val('SELECT id FROM docs WHERE company_id=? AND client_uuid=?', [cid(), (string)$in['client_uuid']]))) { db()->rollBack(); $__d = doc_get((string)$__ex); $__d['duplicate'] = true; return $__d; } // re-checked under the write lock: two retries arriving together still make one document
    try {
        if (in_array($type, NON_POSTING, true)) {
            foreach (($in['lines'] ?? []) as $l) {
                $p = !empty($l['product_id']) ? rec_get($l['product_id'], 'product') : null;
                $q = (float)($l['qty'] ?? 1); $pr = (float)($l['price'] ?? ($p['price'] ?? 0));
                $data['lines'][] = ['product_id' => $p['id'] ?? null, 'name' => $l['name'] ?? ($p['name'] ?? ''), 'qty' => $q, 'price' => $pr, 'discount' => (float)($l['discount'] ?? 0), 'note' => $l['note'] ?? '', 'done' => false];
                $total += $q * $pr * (1 - (float)($l['discount'] ?? 0) / 100);
            }
            $totalBase = $total * $rate; $status = $in['status'] ?? ($type === 'kot' ? 'new' : 'open');
        } elseif ($type === 'sale') {
            if (!empty($in['age_restricted_ack']) === false) {}
            $coupon = null; $cpPct = 0; $cpFixed = 0;
            if (!empty($in['coupon'])) {
                foreach (rec_list('promotion') as $pr) if (strcasecmp((string)($pr['code'] ?? ''), (string)$in['coupon']) === 0 && !empty($pr['active'])) $coupon = $pr;
                if (!$coupon) fail('coupon_invalid');
                if (!empty($coupon['ends']) && $coupon['ends'] < $date) fail('coupon_expired');
            }
            $docPct = (float)($in['discount_pct'] ?? 0);
            $sub = 0.0; $lines = [];
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)($l['product_id'] ?? ''), 'product');
                if (!$p) fail('product_not_found');
                $q = (float)$l['qty']; if ($q <= 0) fail('qty_invalid');
                [$lpR, $lpW] = list_price($p, $party, $rate, (string)($in['price_list'] ?? 'retail'));
                $price = isset($l['price']) ? (float)$l['price'] : $lpW;
                $okPrice = !empty($p['open_price']) || abs($price - $lpR) <= max(0.01, $lpR * 0.0001) || abs($price - $lpW) <= max(0.01, $lpW * 0.0001);
                if (!$okPrice && !empty($l['pack']) && (float)($p['pack_qty'] ?? 0) > 0 && (float)($p['pack_price'] ?? 0) > 0) { // carton / pack pricing
                    $pc = (string)($p['price_currency'] ?? '') ?: base_cur(); $pu = (float)$p['pack_price'] * ($pc === base_cur() ? 1.0 : fx_rate($pc)) / (float)$p['pack_qty'] / $rate;
                    $okPrice = abs($price - $pu) <= max(0.01, $pu * 0.001); if ($okPrice) $price = $pu; }
                if (!$okPrice && !can('pos.price_override')) fail('price_override_denied:' . $p['name'], 403);
                if (!empty($p['rx_required']) && empty($in['prescription'])) fail('prescription_required:' . $p['name']);
                if (!empty($p['age_restricted']) && empty($in['age_verified'])) fail('age_verification_required:' . $p['name']);
                $ld = (float)($l['discount'] ?? 0);
                $eff = 100 * (1 - (1 - $ld / 100) * (1 - $docPct / 100));
                if ($eff > 0.0001 && (!can('pos.discount') || $eff > Ctx::$maxDiscount + 0.0001)) fail('discount_limit:' . Ctx::$maxDiscount, 403);
                $ls = $q * $price * (1 - $ld / 100);
                $sub += $ls;
                $lines[] = ['p' => $p, 'q' => $q, 'price' => $price, 'disc' => $ld, 'sub' => $ls, 'tax' => (float)($l['tax_pct'] ?? ($p['tax_pct'] ?? $s['default_tax'])), 'batch' => $l['batch'] ?? null, 'serials' => $l['serials'] ?? [], 'note' => $l['note'] ?? '', 'unit' => $l['unit'] ?? ''];
            }
            if (!$lines) fail('no_lines');
            $net = $sub * (1 - $docPct / 100);
            if ($coupon) {
                if ((float)($coupon['min_total'] ?? 0) > $net * $rate) fail('coupon_min_total');
                if (($coupon['kind'] ?? 'pct') === 'pct') $net *= (1 - (float)$coupon['value'] / 100); else $net = max(0, $net - (float)$coupon['value'] / $rate);
                $data['coupon_name'] = $coupon['name'];
            }
            $factor = $sub > 0 ? $net / $sub : 1;
            $revBase = ['4100' => 0.0, '4200' => 0.0]; $taxBase = 0.0;
            foreach ($lines as $L) {
                $ln = $L['sub'] * $factor; $t = $L['tax'] / 100;
                $rev = $s['tax_inclusive'] ? $ln / (1 + $t) : $ln;
                $tax = $s['tax_inclusive'] ? $ln - $rev : $ln * $t;
                $acc = in_array($L['p']['type'] ?? 'stock', ['service']) ? '4200' : '4100';
                $revBase[$acc] += $rev * $rate; $taxBase += $tax * $rate;
                $c = consume($doc, $L['p'], $wh, $L['q'], $L['batch'], (array)$L['serials']);
                $costBase += $c;
                $data['lines'][] = ['product_id' => $L['p']['id'], 'name' => $L['p']['name'], 'sku' => $L['p']['sku'] ?? '', 'qty' => $L['q'], 'unit' => $L['unit'] ?: ($L['p']['unit'] ?? ''), 'price' => $L['price'], 'discount' => $L['disc'],
                    'tax_pct' => $L['tax'], 'total' => r2($rev + $tax), 'revenue_base' => $rev * $rate, 'cost_base' => $c, 'serials' => array_values((array)$L['serials']), 'note' => $L['note'],
                    'warranty_months' => $L['p']['warranty_months'] ?? null, 'karat' => $L['p']['karat'] ?? null, 'weight_g' => $L['p']['weight_g'] ?? null];
                $total += $rev + $tax;
            }
            $svc = (float)($in['service_charge_pct'] ?? 0);
            if ($svc > 0) { $sc = $net * $svc / 100; $revBase['4200'] += $sc * $rate; $total += $sc; $data['service_charge'] = $sc; }
            $totalBase = $total * $rate;
            [$paidBase, $changeBase] = take_payments($je, $doc, $in['payments'] ?? [], $totalBase, true, $data);
            $ar = $totalBase - ($paidBase - $changeBase);
            if ($ar > 0.5) {
                if (!$party || !empty($party['walk_in'])) fail('customer_required_for_credit');
                if (!can('pos.credit') && !can('sales.create')) fail('permission_denied:pos.credit', 403);
                $lim = (float)($party['credit_limit'] ?? 0);
                if ($lim > 0 && party_balance($party['id']) + $ar > $lim + 0.5 && !can('admin.settings')) fail('credit_limit_exceeded');
                $je->add(!empty($in['installments']) ? '1350' : '1300', $ar, 0, $party['id'], null, $cur, $ar / $rate, $rate, 'Credit sale');
            } elseif ($ar < -0.5) fail('overpaid_without_change');
            foreach ($revBase as $acc => $v) $je->add($acc, 0, $v, null, null, $cur, $v / $rate, $rate, 'Sales');
            $je->add('2200', 0, $taxBase, null, null, $cur, $taxBase / $rate, $rate, 'Tax');
            $je->add('5000', $costBase, 0, null, null, null, null, null, 'COGS');
            $je->add('1400', 0, $costBase, null, null, null, null, null, 'Inventory out');
            $status = $ar > 0.5 ? ($paidBase - $changeBase > 0.5 ? 'partial' : 'unpaid') : 'paid';
            if ($party && empty($party['walk_in']) && (int)$s['points_per'] > 0) {
                rec_save('customer', ['id' => $party['id'], 'points' => (int)($party['points'] ?? 0) + (int)floor($totalBase / (int)$s['points_per']), 'last_purchase' => $date], false);
            }
        } elseif ($type === 'sale_return') {
            $revB = 0.0; $taxB = 0.0;
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)$l['product_id'], 'product'); if (!$p) fail('product_not_found');
                $q = (float)$l['qty']; $price = (float)$l['price']; $t = (float)($l['tax_pct'] ?? ($p['tax_pct'] ?? 0)) / 100;
                $ln = $q * $price * (1 - (float)($l['discount'] ?? 0) / 100);
                $rev = $s['tax_inclusive'] ? $ln / (1 + $t) : $ln; $tax = $s['tax_inclusive'] ? $ln - $rev : $ln * $t;
                $revB += $rev * $rate; $taxB += $tax * $rate; $total += $rev + $tax;
                $c = 0.0;
                if (!in_array($p['type'] ?? 'stock', ['service', 'non_stock', 'recipe'])) {
                    $unit = avg_cost($p['id'], $p);
                    if (!empty($l['damaged'])) { $c = 0; } else $c = stock_in($doc, $p, $wh, $q, $unit, (string)($l['batch'] ?? ''), (string)($l['expiry'] ?? ''), (array)($l['serials'] ?? []), false);
                }
                $costBase += $c;
                $data['lines'][] = ['product_id' => $p['id'], 'name' => $p['name'], 'qty' => $q, 'price' => $price, 'total' => r2($rev + $tax), 'revenue_base' => -$rev * $rate, 'cost_base' => -$c, 'serials' => $l['serials'] ?? [], 'reason' => $l['reason'] ?? ''];
            }
            $totalBase = $total * $rate;
            $refundBase = 0.0;
            foreach (($in['payments'] ?? []) as $py) {
                $box = rec_get((string)$py['cashbox_id'], 'cashbox'); if (!$box) fail('cashbox_not_found');
                $pr = $box['currency'] === base_cur() ? 1.0 : ((float)($py['rate'] ?? 0) ?: fx_rate($box['currency'], $date));
                $refundBase += (float)$py['amount'] * $pr;
                cash($je, $doc, $box['id'], -(float)$py['amount'], $pr, 'Refund');
                $data['payments'][] = ['cashbox_id' => $box['id'], 'cashbox' => $box['name'], 'currency' => $box['currency'], 'amount' => -(float)$py['amount'], 'rate' => $pr, 'method' => $py['method'] ?? 'cash'];
            }
            $paidBase = -$refundBase;
            $rest = $totalBase - $refundBase;
            if ($rest > 0.5) { if (!$party) fail('customer_required_for_credit_note'); $je->add('1300', 0, $rest, $party['id'], null, $cur, $rest / $rate, $rate, 'Credit note'); }
            $je->add('4100', $revB, 0, null, null, $cur, $revB / $rate, $rate, 'Sales return');
            $je->add('2200', $taxB, 0, null, null, $cur, null, null, 'Tax return');
            $je->add('1400', $costBase, 0, null, null, null, null, null, 'Inventory back');
            $je->add('5000', 0, $costBase, null, null, null, null, null, 'COGS reversal');
            $doc['ref_id'] = $in['ref_id'] ?? null;
        } elseif (in_array($type, ['purchase', 'opening_stock'], true)) {
            $vals = []; $sumBase = 0.0;
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)$l['product_id'], 'product'); if (!$p) fail('product_not_found');
                $q = (float)$l['qty']; if ($q <= 0) fail('qty_invalid');
                $unitDoc = (float)$l['price'] * (1 - (float)($l['discount'] ?? 0) / 100);
                $vb = $q * $unitDoc * $rate; $sumBase += $vb; $total += $q * $unitDoc;
                $vals[] = [$p, $q, $unitDoc, $vb, $l];
            }
            if (!$vals) fail('no_lines');
            $landedTotal = 0.0;
            foreach (($in['landed'] ?? []) as $lc) {
                $amt = (float)$lc['amount']; if ($amt <= 0) continue; $landedTotal += $amt;
                if (!empty($lc['cashbox_id'])) { $b = rec_get($lc['cashbox_id'], 'cashbox'); cash($je, $doc, $lc['cashbox_id'], -$amt / ($b['currency'] === base_cur() ? 1 : fx_rate($b['currency'])), $b['currency'] === base_cur() ? 1 : fx_rate($b['currency']), 'Landed: ' . ($lc['label'] ?? '')); }
                else $je->add('2150', 0, $amt, null, null, base_cur(), $amt, 1, 'Landed: ' . ($lc['label'] ?? ''));
                $data['landed'][] = ['label' => $lc['label'] ?? '', 'amount' => $amt];
            }
            foreach ($vals as [$p, $q, $unitDoc, $vb, $l]) {
                $share = $sumBase > 0 ? $landedTotal * $vb / $sumBase : 0;
                $unitBase = ($vb + $share) / $q;
                if (in_array($p['type'] ?? 'stock', ['service', 'non_stock'])) { $costBase += $vb + $share; }
                else $costBase += stock_in($doc, $p, $wh, $q, $unitBase, (string)($l['batch'] ?? ''), (string)($l['expiry'] ?? ''), (array)($l['serials'] ?? []));
                if (!empty($l['sell_price']) && can('products.edit')) rec_save('product', ['id' => $p['id'], 'price' => (float)$l['sell_price']], false);
                $data['lines'][] = ['product_id' => $p['id'], 'name' => $p['name'], 'qty' => $q, 'price' => $unitDoc, 'total' => r2($q * $unitDoc), 'unit_cost_base' => $unitBase, 'batch' => $l['batch'] ?? '', 'expiry' => $l['expiry'] ?? '', 'serials' => $l['serials'] ?? []];
            }
            $totalBase = $sumBase;
            $je->add('1400', $costBase, 0, null, null, null, null, null, 'Inventory in');
            if ($type === 'opening_stock') { $je->add('3300', 0, $sumBase, null, null, null, null, null, 'Opening stock'); }
            else {
                $je->add('2100', 0, $sumBase, $party['id'] ?? null, null, $cur, $total, $rate, 'Supplier invoice');
                foreach (($in['payments'] ?? []) as $py) {
                    $box = rec_get((string)$py['cashbox_id'], 'cashbox'); if (!$box) fail('cashbox_not_found');
                    $pr = $box['currency'] === base_cur() ? 1.0 : ((float)($py['rate'] ?? 0) ?: fx_rate($box['currency'], $date));
                    $b = (float)$py['amount'] * $pr; $paidBase += $b;
                    cash($je, $doc, $box['id'], -(float)$py['amount'], $pr, 'Supplier payment');
                    $je->add('2100', $b, 0, $party['id'] ?? null, null, $box['currency'], (float)$py['amount'], $pr, 'Paid');
                    $data['payments'][] = ['cashbox_id' => $box['id'], 'cashbox' => $box['name'], 'currency' => $box['currency'], 'amount' => (float)$py['amount'], 'rate' => $pr];
                }
                if ($sumBase - $paidBase > 0.5 && !$party) fail('supplier_required_for_credit');
                $status = $sumBase - $paidBase > 0.5 ? ($paidBase > 0 ? 'partial' : 'unpaid') : 'paid';
            }
        } elseif ($type === 'purchase_return') {
            if (!$party) fail('supplier_required');
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)$l['product_id'], 'product'); if (!$p) fail('product_not_found');
                $q = (float)$l['qty']; $v = $q * (float)$l['price'];
                $c = stock_out($doc, $p, $wh, $q, $l['batch'] ?? null, (array)($l['serials'] ?? []))['cost'];
                $costBase += $c; $total += $v;
                $data['lines'][] = ['product_id' => $p['id'], 'name' => $p['name'], 'qty' => $q, 'price' => (float)$l['price'], 'total' => r2($v), 'cost_base' => $c];
            }
            $totalBase = $total * $rate;
            $je->add('2100', $totalBase, 0, $party['id'], null, $cur, $total, $rate, 'Purchase return');
            $je->add('1400', 0, $costBase, null, null, null, null, null, 'Inventory out');
            $je->add('5100', $costBase - $totalBase, 0, null, null, null, null, null, 'Return price variance');
        } elseif ($type === 'transfer') {
            $from = (string)($in['from_warehouse_id'] ?? ''); $to = (string)($in['to_warehouse_id'] ?? '');
            if (!$from || !$to || $from === $to) fail('transfer_warehouses_invalid');
            $wh = $from;
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)$l['product_id'], 'product'); if (!$p) fail('product_not_found');
                if (in_array($p['type'] ?? 'stock', ['service', 'non_stock', 'recipe'])) continue;
                $q = (float)$l['qty'];
                $out = stock_out($doc, $p, $from, $q, $l['batch'] ?? null, (array)($l['serials'] ?? []));
                foreach ($out['moves'] as $m) move($doc, $p['id'], $to, $m['qty'], $m['cost'] / max($m['qty'], 0.000001), $m['batch'], $m['expiry'], $m['serial']);
                $data['lines'][] = ['product_id' => $p['id'], 'name' => $p['name'], 'qty' => $q, 'serials' => $l['serials'] ?? [], 'cost_base' => $out['cost']];
                $costBase += $out['cost'];
            }
            $data['to_warehouse_id'] = $to;
        } elseif ($type === 'adjustment') {
            foreach (($in['lines'] ?? []) as $l) {
                $p = rec_get((string)$l['product_id'], 'product'); if (!$p) fail('product_not_found');
                $q = (float)$l['qty']; if (abs($q) < 0.000001) continue;
                if ($q > 0) $c = stock_in($doc, $p, $wh, $q, avg_cost($p['id'], $p), (string)($l['batch'] ?? ''), (string)($l['expiry'] ?? ''), (array)($l['serials'] ?? []), false);
                else $c = -stock_out($doc, $p, $wh, -$q, $l['batch'] ?? null, (array)($l['serials'] ?? []))['cost'];
                $costBase += $c;
                $data['lines'][] = ['product_id' => $p['id'], 'name' => $p['name'], 'qty' => $q, 'reason' => $l['reason'] ?? ($in['reason'] ?? ''), 'cost_base' => $c];
            }
            $je->add('1400', $costBase, 0, null, null, null, null, null, 'Adjustment');
            $je->add('6400', 0, $costBase, null, null, null, null, null, 'Adjustment: ' . ($in['reason'] ?? ''));
            $totalBase = $costBase;
        } elseif (in_array($type, ['payment_in', 'payment_out', 'expense', 'cash_in', 'cash_out'], true)) {
            $box = rec_get((string)($in['cashbox_id'] ?? ''), 'cashbox'); if (!$box) fail('cashbox_not_found');
            $amt = (float)($in['amount'] ?? 0); if ($amt <= 0) fail('amount_invalid');
            $cur = $box['currency']; $rate = $cur === base_cur() ? 1.0 : ((float)($in['rate'] ?? 0) ?: fx_rate($cur, $date));
            $default = ['payment_in' => '1300', 'payment_out' => '2100', 'expense' => '6900', 'cash_in' => '3100', 'cash_out' => '3100'][$type];
            $acc = (string)($in['account'] ?? '') ?: $default;
            if (!val('SELECT 1 FROM accounts WHERE company_id=? AND code=?', [cid(), $acc])) fail('account_not_found:' . $acc);
            $inflow = in_array($type, ['payment_in', 'cash_in'], true);
            $b = abs(cash($je, $doc, $box['id'], $inflow ? $amt : -$amt, $rate, $data['note']));
            $je->add($acc, $inflow ? 0 : $b, $inflow ? $b : 0, $party['id'] ?? null, null, $cur, $amt, $rate, $data['note']);
            $total = $amt; $totalBase = $b; $paidBase = $b;
            $data['cashbox'] = $box['name']; $data['account'] = $acc;
            $data['payments'][] = ['cashbox_id' => $box['id'], 'cashbox' => $box['name'], 'currency' => $cur, 'amount' => $amt, 'rate' => $rate];
        } elseif ($type === 'cash_transfer') {
            $a = rec_get((string)$in['from_cashbox_id'], 'cashbox'); $b = rec_get((string)$in['to_cashbox_id'], 'cashbox');
            if (!$a || !$b || $a['id'] === $b['id']) fail('cashbox_invalid');
            $amt = (float)$in['amount']; $toAmt = (float)($in['to_amount'] ?? 0) ?: $amt;
            if ($a['currency'] === $b['currency']) $toAmt = $amt;
            $ra = $a['currency'] === base_cur() ? 1.0 : fx_rate($a['currency'], $date);
            $vb = abs(cash($je, $doc, $a['id'], -$amt, $ra, 'Transfer out'));
            cash($je, $doc, $b['id'], $toAmt, $vb / $toAmt, 'Transfer in');
            $cur = $a['currency']; $rate = $ra; $total = $amt; $totalBase = $vb;
            $data['from'] = $a['name']; $data['to'] = $b['name']; $data['to_amount'] = $toAmt; $data['to_currency'] = $b['currency'];
        } elseif ($type === 'fx_deal') {
            $fx = rec_get((string)$in['fx_cashbox_id'], 'cashbox'); $bs = rec_get((string)$in['base_cashbox_id'], 'cashbox');
            if (!$fx || !$bs || $bs['currency'] !== base_cur() || $fx['currency'] === base_cur()) fail('fx_cashboxes_invalid');
            $amt = (float)$in['amount']; $dr = (float)$in['deal_rate']; if ($amt <= 0 || $dr <= 0) fail('amount_invalid');
            $side = $in['side'] === 'sell' ? 'sell' : 'buy';
            $limit = (float)($s['fx_limit_base'] ?? 0);
            if ($limit > 0 && $amt * $dr > $limit && !$party) fail('customer_id_required_above_limit');
            $avgBefore = (float)(val('SELECT avg_rate FROM fx_positions WHERE company_id=? AND currency=?', [cid(), $fx['currency']]) ?? $dr);
            if ($side === 'buy') { cash($je, $doc, $fx['id'], $amt, $dr, 'FX buy'); cash($je, $doc, $bs['id'], -$amt * $dr, 1, 'FX buy'); }
            else { cash($je, $doc, $bs['id'], $amt * $dr, 1, 'FX sell'); cash($je, $doc, $fx['id'], -$amt, $dr, 'FX sell'); }
            $com = (float)($in['commission'] ?? 0);
            if ($com > 0) { cash($je, $doc, $bs['id'], $com, 1, 'Commission'); $je->add('4400', 0, $com, null, null, null, null, null, 'FX commission'); }
            $cur = $fx['currency']; $rate = $dr; $total = $amt; $totalBase = $amt * $dr;
            $data['side'] = $side; $data['profit_base'] = $side === 'sell' ? ($dr - $avgBefore) * $amt + $com : $com; $data['avg_before'] = $avgBefore;
        } elseif ($type === 'journal') {
            foreach (($in['lines'] ?? []) as $l) {
                $acc = (string)$l['account'];
                if (!val('SELECT 1 FROM accounts WHERE company_id=? AND code=?', [cid(), $acc])) fail('account_not_found:' . $acc);
                $je->add($acc, (float)($l['debit'] ?? 0) * $rate, (float)($l['credit'] ?? 0) * $rate, $l['party_id'] ?? null, null, $cur, (float)($l['debit'] ?? 0) - (float)($l['credit'] ?? 0), $rate, (string)($l['memo'] ?? ''));
                $total += (float)($l['debit'] ?? 0);
            }
            if (abs($je->diff()) > 0.01) fail('journal_unbalanced');
            $totalBase = $total * $rate;
        } elseif ($type === 'giftcard_issue') {
            $box = rec_get((string)($in['cashbox_id'] ?? ''), 'cashbox'); if (!$box) fail('cashbox_not_found');
            if ($box['currency'] !== base_cur()) fail('giftcard_base_currency_only');
            $amt = (float)($in['amount'] ?? 0); if ($amt <= 0) fail('amount_invalid');
            $code = strtoupper(trim((string)($in['code'] ?? ''))) ?: 'GC-' . strtoupper(bin2hex(random_bytes(2))) . '-' . strtoupper(bin2hex(random_bytes(2)));
            $gc = null; foreach (rec_list('giftcard') as $g) if (strcasecmp((string)($g['code'] ?? ''), $code) === 0) $gc = $g;
            cash($je, $doc, $box['id'], $amt, 1, 'Gift card ' . $code);
            $je->add('2300', 0, $amt, $party['id'] ?? null, null, base_cur(), $amt, 1, 'Gift card ' . $code);
            rec_save('giftcard', ['id' => $gc['id'] ?? null, 'name' => $code, 'code' => $code, 'balance' => (float)($gc['balance'] ?? 0) + $amt, 'customer_id' => $party['id'] ?? ($gc['customer_id'] ?? null), 'customer_name' => $party['name'] ?? ($gc['customer_name'] ?? ''), 'active' => true, 'issued_at' => $gc['issued_at'] ?? $date], false);
            $total = $amt; $totalBase = $amt; $paidBase = $amt; $data['code'] = $code; $data['cashbox'] = $box['name'];
        } elseif ($type === 'depreciation') {
            $month = (string)($in['month'] ?? substr($date, 0, 7));
            foreach (rec_list('asset') as $a) {
                $cost = (float)($a['cost'] ?? 0); $life = (float)($a['life_years'] ?? 0); $acc = (float)($a['accumulated'] ?? 0);
                if ($cost <= 0 || $life <= 0 || empty($a['purchase_date']) || substr($a['purchase_date'], 0, 7) > $month || in_array($month, (array)($a['dep_months'] ?? []), true)) continue;
                $amt = round(min($cost / ($life * 12), $cost - (float)($a['salvage'] ?? 0) - $acc), 2); if ($amt <= 0) continue;
                $je->add('6850', $amt, 0, null, null, null, null, null, 'Depreciation ' . $a['name'] . ' ' . $month);
                $je->add('1650', 0, $amt, null, null, null, null, null, 'Depreciation ' . $a['name'] . ' ' . $month);
                rec_save('asset', ['id' => $a['id'], 'accumulated' => $acc + $amt, 'dep_months' => array_values(array_merge((array)($a['dep_months'] ?? []), [$month]))], false);
                $data['lines'][] = ['name' => $a['name'], 'qty' => 1, 'price' => $amt, 'total' => $amt, 'asset_id' => $a['id']]; $total += $amt;
            }
            if (!$data['lines']) fail('nothing_to_depreciate');
            $totalBase = $total; $data['month'] = $month;
        } elseif ($type === 'payroll') {
            foreach (($in['lines'] ?? []) as $l) {
                $amt = (float)$l['amount']; if ($amt <= 0) continue;
                $je->add('6100', $amt, 0, null, null, null, null, null, 'Payroll ' . ($in['month'] ?? ''));
                $je->add('2400', 0, $amt, $l['employee_id'] ?? null, null, null, null, null, 'Payroll ' . ($l['name'] ?? ''));
                $data['lines'][] = $l; $total += $amt;
            }
            $totalBase = $total;
        }

        if (!in_array($type, NON_POSTING, true)) {
            $diff = $je->diff();
            if (abs($diff) > 1.0) fail('engine_unbalanced:' . $type . ':' . round($diff, 2) . (cfg('debug') ? ' ' . jd($je->lines) : ''));
            if (abs($diff) > 0.0000001) $je->add('4300', $diff < 0 ? -$diff : 0, $diff > 0 ? $diff : 0, null, null, null, null, null, 'Rounding');
            $branch = null; foreach ($whs as $w) if ($w['id'] === $wh) $branch = $w['branch_id'] ?? null;
            foreach ($je->lines as $L) {
                ins('journal', ['id' => uid(), 'company_id' => cid(), 'doc_id' => $doc['id'], 'date' => $date, 'account' => $L['acc'], 'party_id' => $L['party'], 'dim' => $L['dim'],
                    'debit' => round($L['dr'], 4), 'credit' => round($L['cr'], 4), 'currency' => $L['cur'], 'fx_amount' => $L['fx'], 'rate' => $L['rate'], 'memo' => mb_substr($L['memo'], 0, 250), 'branch_id' => $branch]);
            }
        }
        $shift = one("SELECT id FROM shifts WHERE company_id=? AND user_id=? AND status='open'", [cid(), Ctx::$user['id']]);
        if ($s['require_shift'] && $type === 'sale' && !$shift) fail('shift_required');
        $data['party_name'] = $party['name'] ?? ($in['party_name'] ?? '');
        $data['user_name'] = Ctx::$user['name'];
        $data['totals'] = ['subtotal' => r2($total), 'total_base' => r2($totalBase), 'paid_base' => r2($paidBase), 'cost_base' => r2($costBase)];
        ins('docs', ['id' => $doc['id'], 'company_id' => cid(), 'type' => $type, 'number' => next_no($type), 'date' => $date, 'party_id' => $party['id'] ?? null,
            'branch_id' => $in['branch_id'] ?? null, 'warehouse_id' => $wh ?: null, 'currency' => $cur, 'rate' => $rate, 'total' => r4($total), 'total_base' => r4($totalBase),
            'paid_base' => r4($paidBase), 'cost_base' => r4($costBase), 'status' => $status, 'client_uuid' => $in['client_uuid'] ?? null, 'user_id' => Ctx::$user['id'],
            'shift_id' => $shift['id'] ?? null, 'ref_id' => $doc['ref_id'] ?? ($in['ref_id'] ?? null), 'data' => jd($data), 'created_at' => now()]);
        audit('post', $type, $doc['id'], ['number' => (string)val('SELECT number FROM docs WHERE id=?', [$doc['id']]), 'total' => r2($total), 'currency' => $cur, 'party' => $data['party_name'] ?? '', 'paid_base' => r2($paidBase ?? 0), 'note' => $data['note'] ?? '']);
        if ($own) db()->commit();
    } catch (Throwable $e) {
        if ($own && db()->inTransaction()) db()->rollBack();
        throw $e;
    }
    return doc_get($doc['id']);
}

function take_payments(JE $je, array $doc, array $pays, float $totalBase, bool $allowChange, array &$data): array {
    $paid = 0.0; $firstBaseCash = null;
    foreach ($pays as $py) {
        $amt = (float)($py['amount'] ?? 0); if ($amt <= 0) continue;
        if (!empty($py['giftcard'])) {
            $gc = null; foreach (rec_list('giftcard') as $g) if (strcasecmp((string)($g['code'] ?? ''), (string)$py['giftcard']) === 0) $gc = $g;
            if (!$gc || empty($gc['active'])) fail('giftcard_invalid');
            if ((float)$gc['balance'] + 0.001 < $amt) fail('giftcard_balance:' . (float)$gc['balance']);
            if ($amt > $totalBase + 0.5) fail('giftcard_overpay');
            $je->add('2300', $amt, 0, $gc['customer_id'] ?? null, null, base_cur(), $amt, 1, 'Gift card ' . $gc['code']);
            rec_save('giftcard', ['id' => $gc['id'], 'balance' => round((float)$gc['balance'] - $amt, 2), 'last_used' => $doc['date']], false);
            $paid += $amt;
            $data['payments'][] = ['giftcard' => $gc['code'], 'cashbox' => '🎁 ' . $gc['code'], 'currency' => base_cur(), 'amount' => $amt, 'rate' => 1, 'method' => 'giftcard'];
            continue;
        }
        $box = rec_get((string)($py['cashbox_id'] ?? ''), 'cashbox'); if (!$box) fail('cashbox_not_found');
        if (!empty($py['currency']) && $py['currency'] !== $box['currency']) fail('payment_currency_mismatch');
        $r = $box['currency'] === base_cur() ? 1.0 : ((float)($py['rate'] ?? 0) ?: fx_rate($box['currency'], $doc['date']));
        $paid += cash($je, $doc, $box['id'], $amt, $r, 'Payment ' . ($py['method'] ?? ''));
        if (!$firstBaseCash && $box['currency'] === base_cur() && ($box['kind'] ?? 'cash') === 'cash') $firstBaseCash = $box['id'];
        $data['payments'][] = ['cashbox_id' => $box['id'], 'cashbox' => $box['name'], 'currency' => $box['currency'], 'amount' => $amt, 'rate' => $r, 'method' => $py['method'] ?? ($box['kind'] ?? 'cash'), 'ref' => $py['ref'] ?? ''];
    }
    $change = 0.0;
    if ($paid > $totalBase + 0.5) {
        if (!$allowChange) fail('overpaid');
        $change = $paid - $totalBase;
        if (!$firstBaseCash) foreach (rec_list('cashbox') as $b) if ($b['currency'] === base_cur() && ($b['kind'] ?? 'cash') === 'cash') { $firstBaseCash = $b['id']; break; }
        if (!$firstBaseCash) fail('no_base_cashbox_for_change');
        cash($je, $doc, $firstBaseCash, -$change, 1, 'Change');
        $data['change_base'] = r2($change);
    }
    return [$paid, $change];
}

function doc_get(string $id): array {
    $d = one('SELECT * FROM docs WHERE id=? AND company_id=?', [$id, cid()]);
    if (!$d) fail('doc_not_found', 404);
    $d['data'] = jdec($d['data']);
    if (!can('cost.view')) { unset($d['cost_base'], $d['data']['totals']['cost_base']); foreach ($d['data']['lines'] as &$l) unset($l['cost_base'], $l['unit_cost_base']); }
    if (can('accounting.view')) $d['journal'] = all('SELECT account, party_id, debit, credit, currency, fx_amount, rate, memo FROM journal WHERE doc_id=? ORDER BY debit DESC', [$id]);
    return $d;
}

function void_doc(string $id, string $reason): array {
    $d = one('SELECT * FROM docs WHERE id=? AND company_id=?', [$id, cid()]);
    if (!$d) fail('doc_not_found', 404);
    if ($d['status'] === 'void') fail('already_void');
    in_array($d['type'], ['sale', 'sale_return', 'giftcard_issue'], true) ? need('pos.void') : need('accounting.journal');
    $s = settings();
    if (!empty($s['lock_date']) && $d['date'] <= $s['lock_date']) fail('period_locked:' . $s['lock_date']);
    db()->beginTransaction();
    try {
        if (q("UPDATE docs SET status='void' WHERE id=? AND status<>'void'", [$id])->rowCount() !== 1) fail('already_void'); // claim once: a double tap can never reverse twice
        $rev = ['id' => $id, 'date' => today()];
        foreach (all('SELECT * FROM stock_moves WHERE doc_id=?', [$id]) as $m) move($rev, $m['product_id'], $m['warehouse_id'], -(float)$m['qty'], (float)$m['cost_base'], $m['batch'], $m['expiry'], $m['serial']);
        foreach (all('SELECT * FROM journal WHERE doc_id=? AND date<>?', [$id, 'VOID']) as $j)
            ins('journal', ['id' => uid(), 'company_id' => cid(), 'doc_id' => $id, 'date' => today(), 'account' => $j['account'], 'party_id' => $j['party_id'], 'dim' => $j['dim'],
                'debit' => $j['credit'], 'credit' => $j['debit'], 'currency' => $j['currency'], 'fx_amount' => $j['fx_amount'] === null ? null : -(float)$j['fx_amount'], 'rate' => $j['rate'], 'memo' => 'VOID ' . $d['number'], 'branch_id' => $j['branch_id']]);
        foreach (all('SELECT * FROM cash_moves WHERE doc_id=?', [$id]) as $c) {
            ins('cash_moves', ['id' => uid(), 'company_id' => cid(), 'cashbox_id' => $c['cashbox_id'], 'doc_id' => $id, 'shift_id' => null, 'amount' => -(float)$c['amount'], 'currency' => $c['currency'], 'rate' => $c['rate'], 'date' => today(), 'memo' => 'VOID']);
            if ($c['currency'] !== base_cur()) q('UPDATE fx_positions SET qty=qty-? WHERE company_id=? AND currency=?', [(float)$c['amount'], cid(), $c['currency']]);
        }
        $data = jdec($d['data']);
        foreach (($data['payments'] ?? []) as $py) if (!empty($py['giftcard'])) foreach (rec_list('giftcard') as $g) if ($g['code'] === $py['giftcard']) rec_save('giftcard', ['id' => $g['id'], 'balance' => (float)$g['balance'] + (float)$py['amount']], false);
        if ($d['type'] === 'giftcard_issue') foreach (rec_list('giftcard') as $g) if ($g['code'] === ($data['code'] ?? '')) rec_save('giftcard', ['id' => $g['id'], 'balance' => (float)$g['balance'] - (float)$d['total']], false);
        if ($d['type'] === 'depreciation') foreach (($data['lines'] ?? []) as $l) if ($a = rec_get((string)($l['asset_id'] ?? ''), 'asset')) rec_save('asset', ['id' => $a['id'], 'accumulated' => (float)$a['accumulated'] - (float)$l['total'], 'dep_months' => array_values(array_diff((array)($a['dep_months'] ?? []), [$data['month'] ?? '']))], false);
        $data['void_reason'] = $reason; $data['void_by'] = Ctx::$user['name']; $data['void_at'] = now();
        q('UPDATE docs SET data=? WHERE id=?', [jd($data), $id]);
        audit('void', $d['type'], $id, ['number' => $d['number'], 'reason' => $reason]);
        db()->commit();
    } catch (Throwable $e) { db()->rollBack(); throw $e; }
    return doc_get($id);
}
