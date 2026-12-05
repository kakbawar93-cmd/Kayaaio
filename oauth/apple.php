<?php
// OAuth return address for apple — see /sec/api.php
$_GET['a'] = 'cb'; $_GET['p'] = 'apple';
require dirname(__DIR__) . '/api.php';
