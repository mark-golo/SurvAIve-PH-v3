<?php
// Copy this file to database.php and fill in real values.
// database.php is gitignored — never commit credentials.
//
// REQUIRED after copy:
//   1. Set a strong, unique JWT_SECRET (rotate the placeholder below on every deployment).
//   2. Set DB_PASS to the actual MySQL user password (never leave it empty in production).
//   3. Keep this file's placeholder values only — do not paste real credentials here.

define('DB_HOST', 'localhost');
define('DB_USER', 'your_db_user');
define('DB_PASS', 'your_strong_password');
define('DB_NAME', 'survAIve_ph');
define('JWT_SECRET', 'replace-with-a-long-random-secret-min-32-chars');

function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::MYSQL_ATTR_FOUND_ROWS   => true,
        ]);
    }
    return $pdo;
}
