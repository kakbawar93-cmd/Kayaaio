<?php
// Kaya Security Layer — installer (owner button in /sec/ or the one-time server task install-cli.php)
declare(strict_types=1);
/* ================= installer ================= */
function sec_installed(): bool {
    $root = dirname(__DIR__, 2);
    return str_contains((string)@file_get_contents("$root/api/index.php"), 'sec_login_gate') && str_contains((string)@file_get_contents("$root/index.html"), 'sec/kaya-sec.js');
}
function sec_install(): array {
    $root = dirname(__DIR__, 2); $done = [];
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
    // 4) offline service worker: never cache the Security Center / sign-in pages as the app shell
    $patch('sw.js', fn(string $s) => str_contains($s, '"/sec/"') ? $s : str_replace('t.pathname.includes("/data/"))', 't.pathname.includes("/data/")||t.pathname.includes("/sec/"))', $s));
    // 5) only the Super Admin can change the Super Admin account
    $patch('api/index.php', fn(string $s) => str_contains($s, 'sec_user_save_gate') ? $s : str_replace("        case 'user_save':\n            need('admin.users');", "        case 'user_save':\n            need('admin.users');\n            if (function_exists('sec_user_save_gate')) sec_user_save_gate(\$in); // Kaya Security Layer", $s));
    // 6) roles: Super Admin, Admin, Cashier, Business owner
    sec_ensure_roles();
    // 7) public legal pages at the site root (Google / Meta / Apple ask for these links)
    foreach (['privacy.html', 'terms.html', 'delete-account.html'] as $pg) {
        $src = dirname(__DIR__) . "/pages/$pg"; $dst = "$root/$pg";
        if (is_file($src) && @file_get_contents($dst) !== file_get_contents($src)) { copy($src, $dst); $done[$pg] = 'published'; } else $done[$pg] = 'already';
    }
    $mv = 'sec:installed_ver';
    if (val('SELECT 1 FROM meta WHERE k=?', [$mv])) q('UPDATE meta SET v=? WHERE k=?', [KAYA_SEC_VERSION, $mv]); else ins('meta', ['k' => $mv, 'v' => KAYA_SEC_VERSION]);
    audit('sec_installed', 'system', '', $done);
    return ['result' => $done, 'backup' => basename($bk), 'installed' => sec_installed()];
}

/** after the owner installed once, newer versions of this layer re-apply their (fixed, idempotent) patch by themselves */
function sec_autoupdate(): void {
    if (val("SELECT v FROM meta WHERE k='sec:installed_ver'") === KAYA_SEC_VERSION) return;
    if (!sec_installed()) return;
    try { sec_install(); } catch (Throwable $e) { error_log('[kaya-sec] autoupdate: ' . $e->getMessage()); }
}

function sec_ensure_roles(): void {
    foreach (sec_role_defs() as $id => $r) {
        if (one('SELECT 1 FROM roles WHERE id=?', [$id])) q('UPDATE roles SET perms=? WHERE id=?', [jd($r['perms']), $id]);
        else ins('roles', ['id' => $id, 'name' => $r['name'], 'perms' => jd($r['perms']), 'max_discount' => $r['max_discount'], 'system' => 1]);
    }
    q("UPDATE roles SET name=? WHERE id='owner'", ['سوپەر ئەدمین · Super Admin']);
}
