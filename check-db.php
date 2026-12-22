<?php
mysqli_report(MYSQLI_REPORT_OFF);
$m = new mysqli("127.0.0.1", "root", "", "kid_n_mom", 3306);

if ($m->connect_error) {
    die("DB ERROR: " . $m->connect_error);
}

echo "Database connected successfully!";
?>
