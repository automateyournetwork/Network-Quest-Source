<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use PDO;
use stdClass;

require_once __DIR__.'/WildernessOperationService.php';
require_once __DIR__.'/WildernessVerdict.php';

final readonly class WildernessChoiceService extends WildernessOperationService
{
    protected static function prepare(stdClass $command, string $key, callable $load): array
    {
        $reference = property_exists($command, 'base');
        if (count((array)$command) !== ($reference ? 5 : 4)
            || !in_array($command->action ?? null, [WildernessRecords::ACCORD, WildernessRecords::VERDICT], true)
            || !($command->proof ?? null) instanceof stdClass) {
            throw new RequestRejected('invalid-request');
        }
        $proof = $reference ? WildernessReference::proposal($load(), $command->proof, $command->action) : $command->proof;
        $json = json_encode($proof, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        unset($proof);
        $image = WildernessImageReader::readNative($json)->validation->candidate();
        if (!$image || $image->episodeId !== 'spec007' || !$image->episodes->spec007->activeRun) {
            throw new RequestRejected('invalid-choice');
        }
        return [$image, null];
    }

    protected static function commit(PDO $db, string $owner, stdClass $image, stdClass $command,
        string $key, mixed $transition): array
    {
        $action = $command->action;
        $revision = $command->revision;
        $known = WildernessRecords::check($db, $owner, $image, $action);
        if ($action === WildernessRecords::ACCORD) {
            $signature = CampaignChoicePolicy::wildernessAccord($image, $key);
            $column = 'accord';
        } else {
            if ($known['accord'] === null) throw new WildernessConflict();
            $accord = json_decode($known['accord'], flags: JSON_THROW_ON_ERROR);
            $signature = WildernessVerdict::check($image, $accord, $key);
            $column = 'verdict';
        }
        WildernessRecords::observations($db, $owner, $image);
        $write = $db->prepare("UPDATE wilderness_segments SET $column=?
            WHERE account_id=? AND adventure_id=? AND ordinal=? AND run_id=? AND segment_id=? AND $column IS NULL");
        $write->execute([json_encode($signature, JSON_THROW_ON_ERROR), $owner, $image->adventureId,
            $known['ordinal'], $known['run_id'], $known['segment_id']]);
        if ($write->rowCount() !== 1) throw new WildernessConflict();
        return ['operationId'=>$key, 'action'=>$action, 'adventureId'=>$image->adventureId, 'runId'=>$known['run_id'],
            'segmentId'=>$known['segment_id'], 'signature'=>$signature, 'revision'=>$revision];
    }
}
