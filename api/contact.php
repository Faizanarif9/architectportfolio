<?php
// Contact form endpoint for static hosting (PHP). Mirrors the Node /api/contact response shape.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const MAIL_TO   = 'ar.rahulkalita98@gmail.com';
const STUDIO    = 'RKAAYStudio';
const TYPES     = ['Residential','Commercial','Sports and public','Pavilion or structure','Working drawings','Other'];

function out($code, $arr) { http_response_code($code); echo json_encode($arr); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'Method not allowed.']);

$raw = file_get_contents('php://input');
if (strlen($raw) > 20000) out(413, ['error' => 'Invalid request.']);
$b = json_decode($raw, true);
if (!is_array($b)) out(400, ['error' => 'Invalid request.']);

// Honeypot or implausibly fast submit: pretend success.
if (!empty($b['website']) || (isset($b['ms']) && is_numeric($b['ms']) && $b['ms'] < 1200)) out(200, ['ok' => true]);

$clean = function ($v, $max) {
  $v = is_string($v) ? trim($v) : '';
  $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $v);
  return mb_substr($v, 0, $max);
};
$name  = $clean($b['name'] ?? '', 100);
$email = $clean($b['email'] ?? '', 160);
$phone = $clean($b['phone'] ?? '', 30);
$type  = $clean($b['projectType'] ?? '', 40);
$msg   = $clean($b['message'] ?? '', 4000);

if (mb_strlen($name) < 2) out(400, ['error' => 'Please enter your name.']);
if (preg_match('/(https?:|www\.|@|[<>]|\.[a-z]{2,}\/)/i', $name)) out(400, ['error' => 'Please enter your name only, without links or email addresses.']);
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !preg_match('/\.[A-Za-z]{2,}$/', $email)) out(400, ['error' => 'Please enter a valid email address.']);
if ($phone !== '' && (!preg_match('/^[0-9\s-]+$/', $phone) || strlen(preg_replace('/\D/', '', $phone)) !== 10)) out(400, ['error' => 'Please enter a 10-digit phone number.']);
if ($type !== '' && !in_array($type, TYPES, true)) out(400, ['error' => 'Please choose a project type from the list.']);
if (mb_strlen($msg) < 10) out(400, ['error' => 'Please tell us a little about your project.']);

// Simple per-IP rate limit: 5 enquiries per 15 minutes.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
$f = sys_get_temp_dir() . '/rk_rl_' . md5($ip);
$hits = [];
if (is_file($f)) { $hits = array_filter(array_map('intval', explode(',', (string)@file_get_contents($f))), function ($t) { return $t > time() - 900; }); }
if (count($hits) >= 5) out(429, ['error' => 'Too many enquiries from this connection. Please try again later.']);
$hits[] = time(); @file_put_contents($f, implode(',', $hits));

// Header values must never contain line breaks.
$nl = function ($s) { return str_replace(["\r", "\n"], ' ', $s); };
$host = preg_replace('/^www\./', '', $_SERVER['HTTP_HOST'] ?? 'rkaaystudio.com');
$host = preg_replace('/[^a-z0-9.\-]/i', '', $host);
$from = 'no-reply@' . $host;

$subject = '=?UTF-8?B?' . base64_encode('Website enquiry: ' . ($type ?: 'General') . ' - ' . $nl($name)) . '?=';
$body = "New enquiry from the " . STUDIO . " website\r\n\r\n"
      . "Name: $name\r\nEmail: $email\r\nPhone: " . ($phone ?: '-') . "\r\nProject type: " . ($type ?: '-') . "\r\n\r\n"
      . "Message:\r\n" . str_replace("\n", "\r\n", $msg) . "\r\n";
$headers = "From: " . STUDIO . " <$from>\r\n"
         . "Reply-To: " . trim(preg_replace('/[<>\",;:\\\\()\[\]]/', '', $nl($name))) . " <$email>\r\n"
         . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n";

$sent = @mail(MAIL_TO, $subject, $body, $headers, '-f' . $from);
if (!$sent) $sent = @mail(MAIL_TO, $subject, $body, $headers);
if (!$sent) out(503, ['error' => 'We could not take your message right now. Please email or call us directly.']);
out(200, ['ok' => true, 'delivered' => true]);
