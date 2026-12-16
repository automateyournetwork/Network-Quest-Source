<?php
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

use NetworkQuest\CampaignChoicePolicy;
use NetworkQuest\RequestRejected;
use NetworkQuest\SaveValidator;
use NetworkQuest\Security;
use Opis\JsonSchema\Validator;

require 'server/vendor/autoload.php';
require 'server/src/SaveValidator.php';
require 'server/src/Security.php';
require_once 'server/src/CampaignChoicePolicy.php';

$case = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
$raw = $case->raw;
$snapshot = json_decode($raw, flags: JSON_THROW_ON_ERROR);
$result = (new SaveValidator([]))->validateCampaignChoices($raw, $case->authority);
$schema = new Validator();
$v1 = json_decode(file_get_contents('specs/001-physical-layer-underworld/contracts/save.schema.json'), flags: JSON_THROW_ON_ERROR);
$v2 = json_decode(file_get_contents('specs/002-data-link-iron-city/contracts/save-v2.schema.json'), flags: JSON_THROW_ON_ERROR);
$schema->resolver()->registerRaw($v1, 'https://network-quest.invalid/specs/001-physical-layer-underworld/contracts/save.schema.json');
$schema->resolver()->registerRaw($v2);
$contentValid = $schema->validate($snapshot, $v2->{'$id'})->isValid()
    && (new CampaignChoicePolicy())->issue($snapshot, $case->authority) === null;

function admit(string $raw, array $headers): string|int {
    $stream = fopen('php://memory', 'w+b');
    fwrite($stream, $raw);
    rewind($stream);
    try {
        return Security::readBody($stream, $headers, SaveValidator::MAX_BYTES) === $raw ? 'exact' : 'changed';
    } catch (RequestRejected $error) {
        return $error->status;
    } finally {
        fclose($stream);
    }
}

// Exercise the shipped slot constraint independently of the v1-only PUT route.
$db = new PDO('sqlite::memory:', options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA foreign_keys = ON');
foreach (['001_game', '002_delete_reauth'] as $migration) {
    $db->exec(file_get_contents('server/migrations/' . $migration . '.sql'));
}
$account = '00000041-0000-4000-8000-000000000001';
$db->prepare('INSERT INTO accounts(id, created_at) VALUES (?, 0)')->execute([$account]);
$previous = file_get_contents('specs/001-physical-layer-underworld/contracts/examples/save-v1.json');
$db->prepare("INSERT INTO saves
    (account_id, revision, saved_at, schema_version, content_version, adventure_id, payload_json, payload_hash, summary_json)
    VALUES (?, 1, 0, 1, '1.0.0', ?, ?, ?, '{}')")
    ->execute([$account, json_decode($previous, flags: JSON_THROW_ON_ERROR)->adventureId, $previous, hash('sha256', $previous)]);
$before = $db->query('SELECT * FROM saves')->fetchAll(PDO::FETCH_ASSOC);
try {
    $db->prepare("UPDATE saves SET revision=2, schema_version=2, content_version='2.0.0', adventure_id=?, payload_json=?, payload_hash=? WHERE account_id=?")
        ->execute([$snapshot->adventureId, $raw, hash('sha256', $raw), $account]);
    $stored = $db->query('SELECT payload_json FROM saves')->fetchAll(PDO::FETCH_COLUMN);
    $storage = $stored === [$raw] ? 'exact' : 'changed';
} catch (PDOException $error) {
    if ($error->getCode() !== '23000' || !str_contains($error->getMessage(), 'CHECK constraint failed')) throw $error;
    $storage = $db->query('SELECT * FROM saves')->fetchAll(PDO::FETCH_ASSOC) === $before ? 'previous-slot-intact' : 'changed';
}
echo json_encode([
    'bytes' => strlen($raw), 'contentValid' => $contentValid,
    'reader' => $result->ok ? ($result->candidateJson === $raw ? 'exact' : 'changed') : $result->code,
    'declaredBody' => admit($raw, ['content-length' => (string)strlen($raw)]),
    'streamedBody' => admit($raw, ['transfer-encoding' => 'chunked']), 'storage' => $storage,
], JSON_THROW_ON_ERROR);
