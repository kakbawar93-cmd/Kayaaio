<?php
// Copy to config.php (optional). Without config.php Kaya uses SQLite in /data (zero setup).
return [
    // 'db_driver' => 'mysql', 'db_host' => 'localhost', 'db_name' => 'u123_kaya', 'db_user' => 'u123_kaya', 'db_pass' => 'secret',
    'db_driver' => 'sqlite',
    'db_path' => __DIR__ . '/data/kaya.sqlite',   // keep outside public_html if your host allows, e.g. __DIR__ . '/../kaya-data/kaya.sqlite'
    'session_hours' => 12,
    'debug' => false,
    // licensed domains for this customer (KayaPC adds these); *.kayapc.org and localhost always work
    'license_domains' => [],
];
