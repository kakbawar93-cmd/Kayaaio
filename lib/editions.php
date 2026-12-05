<?php
// © 2024-2026 KayaPC Team · Ibrahim Qandily · https://www.kayapc.org — proprietary software, all rights reserved.
// Kaya Editions for AIO: a business whose type has its own edition (Pharmacy, …) gets that edition's screens,
// theme and tools inside AIO. Files come from the edition site on the same hosting account; nothing is loaded
// for other business types. Every patch uses a unique anchor; PHP must still parse or the original is kept.
declare(strict_types=1);

const KAYA_EDITIONS = [
    'pharmacy' => [
        'site' => 'pharmacy.kayapc.org', 'ver' => '2.3.0', 'theme' => 'pharma',
        'files' => ['assets/js/pharma.js', 'assets/js/pharma-pro.js', 'assets/js/pharma-data.js', 'assets/css/pharma.css',
            'assets/img/pharma-icon.svg', 'assets/img/pharma-art.webp', 'assets/img/pharma-art-rtl.webp', 'assets/img/pharma-banner.webp'],
        'css' => 'assets/css/pharma.css', 'js' => 'assets/js/pharma.js',
    ],
];

function ed_patch(string $root, string $rel, array $pairs, array &$done, string $bk): void {
    $f = "$root/$rel"; $orig = @file_get_contents($f);
    if ($orig === false) { $done[$rel] = 'missing'; return; }
    $s = $orig;
    foreach ($pairs as [$a, $b]) {
        if (str_contains($s, $b)) continue;                    // already applied
        if (substr_count($s, $a) !== 1) { $done[$rel] = 'skipped (anchor)'; return; } // all-or-nothing per file
        $s = str_replace($a, $b, $s);
    }
    if ($s === $orig) { $done[$rel] = 'already'; return; }
    if (str_ends_with($rel, '.php')) { try { token_get_all($s, TOKEN_PARSE); } catch (Throwable $e) { $done[$rel] = 'skipped (parse)'; return; } }
    @mkdir(dirname("$bk/$rel"), 0750, true); @copy($f, "$bk/$rel");
    file_put_contents("$f.sectmp", $s, LOCK_EX); rename("$f.sectmp", $f);
    $done[$rel] = 'patched';
}

function sec_editions_install(string $root, string $bk): array {
    $done = [];
    $base = dirname($root, 2); // …/domains
    // 1) copy each edition's own files from its site (only when it changed)
    foreach (KAYA_EDITIONS as $key => $ed) {
        $src = "$base/{$ed['site']}/public_html";
        if (!is_dir($src)) { $done["edition:$key"] = 'source site not found'; continue; }
        $n = 0;
        foreach ($ed['files'] as $rel) {
            if (!is_file("$src/$rel")) continue;
            if (!is_dir(dirname("$root/$rel"))) @mkdir(dirname("$root/$rel"), 0755, true);
            if (!is_file("$root/$rel") || md5_file("$src/$rel") !== md5_file("$root/$rel")) { copy("$src/$rel", "$root/$rel"); $n++; }
        }
        $done["edition:$key"] = "$n file(s) updated";
    }
    // 2) shared hooks every edition relies on (harmless for other business types)
    ed_patch($root, 'api/lib/core.php', [["'heat_unit' => ['customers.view', 'customers.edit'],",
        "'heat_unit' => ['customers.view', 'customers.edit'], 'ph_doctor' => ['customers.view', 'customers.edit'], 'ph_appt' => ['customers.view', 'customers.edit'], 'ph_visit' => ['customers.view', 'customers.edit'], 'ph_narc' => ['inventory.view', 'inventory.adjust'], 'ph_inter' => ['inventory.view', 'products.edit'], 'ph_insurer' => ['customers.view', 'customers.edit'], 'ph_lab' => ['customers.view', 'customers.edit'], 'ph_labtest' => ['customers.view', 'customers.edit'], 'ph_payout' => ['customers.view', 'cash.manage'],"]], $done, $bk);
    // same text the Pharmacy site's own installer writes, so both stay in step when it rebuilds from AIO
    ed_patch($root, 'assets/js/core.js', [['z=[{id:"kaya",n:[', 'z=[{id:"pharma",n:["دەرمانخانە · سەوز و شین","دەرمانخانە · کەسک و شین","صيدلية · أخضر وأزرق","Pharmacy · Green & Blue"],sw:["#053b38","#059669","#0284c7","#f3fbf8"]},{id:"kaya",n:[']], $done, $bk);
    ed_patch($root, 'assets/js/pos.js', [['function g(){const t=c.cart,s=mt();', 'function g(){window.kayaCartHook&&window.kayaCartHook(c.cart,c.products);const t=c.cart,s=mt();']], $done, $bk);
    ed_patch($root, 'assets/js/industry.js', [
        ['fields:["generic_name","active_ingredient","strength","dosage_form","rx_required","storage_temp"]', 'fields:["generic_name","active_ingredient","strength","dosage_form","rx_required","controlled","pack_size","manufacturer","shelf","storage_temp"]'],
        ['storage_temp:{k:"storage_temp",label:"Storage temp"},', 'storage_temp:{k:"storage_temp",label:"Storage temp"},controlled:{k:"controlled",label:"🔐 Controlled drug / دەرمانی کۆنترۆڵکراو",type:"bool"},pack_size:{k:"pack_size",label:"Units per pack / دانە لە قوتوویەک",type:"number"},manufacturer:{k:"manufacturer",label:"Manufacturer / کۆمپانیا"},shelf:{k:"shelf",label:"Shelf / ڕەفە"},'],
    ], $done, $bk);
    // 3) the app page loads an edition's files only when the open business is of that type (decided in kaya-sec.js)
    $map = []; foreach (KAYA_EDITIONS as $k => $ed) $map[$k] = ['c' => $ed['css'] . '?v=' . $ed['ver'], 'j' => $ed['js'] . '?v=' . $ed['ver']];
    $loader = '<script>/* Kaya Editions */try{var __ed=localStorage.getItem("kaya_ed"),__m=' . json_encode($map, JSON_UNESCAPED_SLASHES) . ';if(__ed&&__m[__ed]){document.write(\'<link rel="stylesheet" href="\'+__m[__ed].c+\'"><script type="module" src="\'+__m[__ed].j+\'"><\/script>\');window.__kayaEd=__ed}}catch(e){}</script>';
    $idx = (string)@file_get_contents("$root/index.html");
    if (preg_match('~<script>/\* Kaya Editions \*/.*?</script>~s', $idx, $mm)) { if ($mm[0] !== $loader) ed_patch($root, 'index.html', [[$mm[0], $loader]], $done, $bk); else $done['index.html#editions'] = 'already'; }
    else ed_patch($root, 'index.html', [['<script type="module" src="assets/js/main.js?v=21.8.0"></script>', $loader . "\n" . '<script type="module" src="assets/js/main.js?v=21.8.0"></script>']], $done, $bk);
    return $done;
}
