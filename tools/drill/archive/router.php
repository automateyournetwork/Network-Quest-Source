<?php
// Emulates the documented game.htaccess on PHP's built-in server (LOCAL ISOLATED). Not Apache; real rule evaluation is PENDING-OWNER.
$base = getenv('NQ_GAME_BASE'); $uri = $_SERVER['REQUEST_URI']; $path = rawurldecode(parse_url($uri, PHP_URL_PATH) ?? '/');
$pub = $_SERVER['DOCUMENT_ROOT']; $site = getenv('SITE_DIR');
if (str_starts_with($path, $base . 'api/v1/') || $path === $base . 'api/v1') { require $pub . $base . 'api/v1/index.php'; return true; }
$serve = function (string $file, string $type) { header('Content-Type: ' . $type); header('X-Content-Type-Options: nosniff'); readfile($file); return true; };
if ($path === '/' ) { header('Cache-Control: no-cache'); return $serve("$site/index.html", 'text/html; charset=utf-8'); }
if ($path === '/arcade/' ) { header('Cache-Control: no-cache'); return $serve("$site/arcade.html", 'text/html; charset=utf-8'); }
if ($path . '/' === $base) { http_response_code(301); header('Location: ' . $base); return true; }
if (!str_starts_with($path, $base)) { http_response_code(404); header('Content-Type: text/plain'); echo "not found\n"; return true; }
$rel = substr($path, strlen($base));
if (str_contains($rel, '..') || str_contains($rel, "\0") || preg_match('~(^|/)\.~', $rel)) { http_response_code(404); return true; }
$real = realpath($pub . $base . $rel);
$gameRoot = realpath($pub . $base);
if ($real === false || !str_starts_with($real . '/', $gameRoot . '/')) { http_response_code(404); header('Content-Type: text/plain'); echo "not found\n"; return true; }
if (is_dir($real)) {
  if (!str_ends_with($path, '/')) { http_response_code(301); header('Location: ' . $path . '/'); return true; }   // mod_dir behaviour
  $real .= '/index.html'; if (!is_file($real)) { http_response_code(403); return true; }                        // Options -Indexes
}
$ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
$mime = ['html'=>'text/html; charset=utf-8','js'=>'text/javascript; charset=utf-8','css'=>'text/css; charset=utf-8','json'=>'application/json','mp3'=>'audio/mpeg','png'=>'image/png','jpg'=>'image/jpeg','webp'=>'image/webp','glb'=>'model/gltf-binary','txt'=>'text/plain; charset=utf-8','pdf'=>'application/pdf','svg'=>'image/svg+xml'][$ext] ?? 'application/octet-stream';
$name = basename($real);
if ($ext === 'html') {
  header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self'; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
  header('Referrer-Policy: no-referrer');
}
if (preg_match('/-[A-Za-z0-9_-]{8}\.(?:js|css)$/', $name)) header('Cache-Control: public, max-age=31536000, immutable');
elseif (preg_match('/\.(?:html|json|mp3|png|jpg|webp|glb|txt|pdf)$/', $name)) header('Cache-Control: no-cache');
if (!is_file($real) || filesize($real) === 0 && false) { http_response_code(404); return true; }
$size = filesize($real); $range = $_SERVER['HTTP_RANGE'] ?? null;
header('Accept-Ranges: bytes');
if ($range && preg_match('/^bytes=(\d*)-(\d*)$/', $range, $m) && ($m[1] !== '' || $m[2] !== '')) {
  $a = $m[1] === '' ? max(0, $size - (int)$m[2]) : (int)$m[1]; $b = $m[2] === '' || $m[1] === '' ? $size - 1 : min((int)$m[2], $size - 1);
  if ($a > $b || $a >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); return true; }
  http_response_code(206); header("Content-Range: bytes $a-$b/$size"); header('Content-Length: ' . ($b - $a + 1)); header('Content-Type: ' . $mime); header('X-Content-Type-Options: nosniff');
  $f = fopen($real, 'rb'); fseek($f, $a); echo fread($f, $b - $a + 1); fclose($f); return true;
}
header('Content-Length: ' . $size);
return $serve($real, $mime);
