<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Small independent controls and the existing T059 stream. Never read a real slot.

use NetworkQuest\WildernessImageReader;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__ . '/WildernessBoundedReader.php';

function checkDraft(bool $valid, string $label): void
{
    if (!$valid) throw new RuntimeException("Check failed at $label.");
}

function attempt(string $bytes, string $label, bool $expected): string
{
    $file = tmpfile();
    $path = stream_get_meta_data($file)['uri'];
    try {
        checkDraft(fwrite($file, $bytes) === strlen($bytes) && fflush($file), $label);
        clearstatcache(true, $path);
        try {
            $report = WildernessBoundedReader::inspect($path);
        } catch (UnexpectedValueException|JsonException|LengthException $error) {
            checkDraft(!$expected, "unexpected rejection $label: " . $error->getMessage());
            return 'rejected';
        }
        checkDraft($expected, "unexpected acceptance $label");
        $image = json_decode($bytes, false, 32, JSON_THROW_ON_ERROR);
        $ledger = $image->episodes->spec007;
        checkDraft($report['bytes'] === strlen($bytes) && $report['sha256'] === hash('sha256', $bytes)
            && $report['sha256'] === hash_file('sha256', $path)
            && $report['adventureId'] === $image->adventureId
            && $report['sharedAllowed'] === (!isset($image->entry) && !isset($ledger->entry)), $label);
        foreach (['active'=>$ledger->activeRun->activeSegment->journal, 'shared'=>$image->notebook] as $name=>$journal) {
            $range = $report['notes'][$name];
            $token = substr($bytes, $range['offset'], $range['length']);
            checkDraft(WildernessBoundedReader::note($token) === $journal->personalNotes, "$label/$name");
        }
        return 'accepted';
    } finally {
        fclose($file);
    }
}

if ($argc === 2 && $argv[1] === '--parity') {
    $totals = ['accepted'=>0, 'rejected'=>0, 'unstarted'=>0];
    while (($line = fgets(STDIN)) !== false) {
        [$group, $label, $native, $encoded] = json_decode($line, false, 3, JSON_THROW_ON_ERROR);
        $bytes = base64_decode($encoded, true);
        unset($line, $encoded);
        // Successful native reads of an unstarted ledger have no active note
        // to edit. This trial deliberately refuses that subset.
        $unstarted = $native && json_decode($bytes, false, 32, JSON_THROW_ON_ERROR)->episodes->spec007->activeRun === null;
        $verdict = attempt($bytes, "$group/$label", $native && !$unstarted);
        $totals[$unstarted ? 'unstarted' : $verdict]++;
    }
    checkDraft(array_sum($totals) === 3175 && $totals['rejected'] === 2364, 'T059 inventory');
    echo json_encode($totals, JSON_THROW_ON_ERROR), PHP_EOL;
    exit;
}

$totals = ['accepted'=>0, 'rejected'=>0];
function control(string $bytes, string $label, bool $expected): void
{
    global $totals;
    $native = WildernessImageReader::readNative($bytes)->validation->ok;
    checkDraft($native === $expected, "native decision for $label");
    $totals[attempt($bytes, $label, $expected)]++;
}

$base = __DIR__ . '/../../specs/007-network-endless-wilderness/contracts/examples/campaign-';
$raw = trim(file_get_contents($base . 'maximum.json'));
$shared = strpos($raw, '"personalNotes":') + strlen('"personalNotes":');
$quoted = json_encode(json_decode($raw)->notebook->personalNotes, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
checkDraft(substr($raw, $shared, strlen($quoted)) === $quoted, 'shared token location');
$set = fn (string $token) => substr_replace($raw, $token, $shared, strlen($quoted));
$escaped = '"' . str_repeat('\ud83e\uddf5', 4096) . '"';
control($set($escaped), 'maximum escaped pairs', true);
control($set('""'), 'empty note', true);
control($set(json_encode("A\\\\\" personalNotes\": 45 \\ \"\x00 \n 🧵")), 'escaped punctuation', true);
control(str_replace('"personalNotes":', '"\u0070ersonalNotes":', $raw), 'decoded key', true);
control(str_replace('"personalNotes":', '"personalNotes":"","\u0070ersonalNotes":', $raw), 'duplicate alias', false);
control(str_replace('"text":', '"text":"x","te\u0078t":', $raw), 'duplicate hypothesis', false);

foreach ([191999, 383999] as $at) {
    $space = str_repeat(' ', $at - $shared);
    control($set($space . $escaped), "opening quote at $at", true);
    control($set($space . '"\ud800"'), "invalid split surrogate at $at", false);
}
control(str_repeat("\t", 191999) . $raw, 'whitespace before root', true);
control($raw . str_repeat(' ', 191999), 'trailing whitespace', true);
foreach (['null', 'true', '[]', '{}', '2', '"\ud800"', '"\udc01"', '"\u001z"', '"\a"', "\"\xff\"", "\"\n\"",
    '"' . str_repeat('é', 4097) . '"', '"' . str_repeat('\ud83e\uddf5', 4097) . '"'] as $index=>$token) {
    control($set($token), "bad note $index", false);
}
foreach (['"' . str_repeat('a', 4097) . '"', '"ok" ', ' "ok"', '"A","B"', '""not-a-key""', 'null', '"\udfff"'] as $token) {
    try {
        WildernessBoundedReader::note($token);
        throw new RuntimeException('Invalid patch token passed.');
    } catch (UnexpectedValueException|JsonException) {
        // Expected refusal before any patch.
    }
}
foreach (['', '🧵', str_repeat('🧵', 512), str_repeat('a', 513), false] as $index=>$value) {
    $image = json_decode($raw);
    $image->episodes->spec007->activeRun->archivedSegments[0]->journal->hypotheses[0]->text = $value;
    control(json_encode($image, JSON_THROW_ON_ERROR), "archived hypothesis $index", in_array($index, [1,2], true));
}
$image = json_decode($raw);
$image->episodes->spec002->archivedRuns[0]->journal->personalNotes = str_repeat('x', 4097);
control(json_encode($image), 'retired city note too long', false);
$image = json_decode($raw);
$image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = str_repeat('x', 4097);
control(json_encode($image), 'active Wilderness note too long', false);
$image = json_decode(file_get_contents($base . 'minimum.json'));
control(json_encode($image), 'direct start', true);
$image->episodes->spec002->activeRun->journal->personalNotes = 'not pristine';
control(json_encode($image), 'city shell changed', false);
control($raw . 'false', 'trailing value', false);
control(substr($raw, 0, -1), 'truncated', false);
control(str_replace('"saveSchemaVersion":3', '"saveSchemaVersion":3 0', $raw), 'broken number', false);
control(str_replace('"notebook":', '"notebook/personalNotes":"forged","notebook":', $raw), 'path spoof', false);
echo json_encode($totals + ['invalidPatchTokens'=>7], JSON_THROW_ON_ERROR), PHP_EOL;
