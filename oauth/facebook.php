<?php
// OAuth return address for facebook — see /sec/api.php
$_GET['a'] = 'cb'; $_GET['p'] = 'facebook';
require dirname(__DIR__) . '/api.php';
