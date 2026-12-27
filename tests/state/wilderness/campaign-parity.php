<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// One synthetic image per line. Base64 preserves invalid UTF-8 and duplicate keys.
use NetworkQuest\WildernessImageReader;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__ . '/../../../server/vendor/autoload.php';
require_once __DIR__ . '/../../../server/src/WildernessImageReader.php';

while (($line = fgets(STDIN)) !== false) {
    $raw = base64_decode(trim($line), true);
    if ($raw === false) throw new RuntimeException('Invalid fixture transport');
    $read = WildernessImageReader::readNative($raw);
    $result = $read->validation;
    if ($read->originalBytes !== $raw || $read->canReplace || $read->canAutosave || !$result->provisional
        || $result->candidateJson !== ($result->ok ? $raw : null) || ($result->ok !== ($result->code === null))) {
        throw new RuntimeException('Reader discarded bytes, retained a rejected image or permitted a write');
    }
    echo json_encode([$result->code ?? 'ready', $result->path], JSON_THROW_ON_ERROR), PHP_EOL;
}
