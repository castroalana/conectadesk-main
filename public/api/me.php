<?php
require __DIR__ . '/_bootstrap.php';
$u = current_user();
json_ok($u);
