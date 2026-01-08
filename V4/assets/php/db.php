<?php

$db_host = 'DB_HOST';
$db_name = 'DB_NAME';
$db_user = 'DB_USER';
$db_pass = 'DB_PASS';

try {
    $db = new PDO("mysql:host=$db_host;dbname=$db_name", $db_user, $db_pass);
} catch (Exception $e) {
    echo "DATABASE CONNEXION ERROR : $e";
    exit;
}