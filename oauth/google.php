<?php
// OAuth return address for google — see /sec/api.php
$_GET['a'] = 'cb'; $_GET['p'] = 'google';
require dirname(__DIR__) . '/api.php';
