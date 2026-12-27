<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use RuntimeException;
use stdClass;

require_once __DIR__.'/TestEnvironment.php';

/** Independent T056 examples as assembled for T059, before and after each fork.
 * Keep raw strings between tests so a negative control cannot edit a later case. */
final class WildernessVerdictCases
{
    private static function stories(): array
    {
        static $cases;
        if (isset($cases)) return $cases;
        $script = <<<'JS'
            import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs'
            for (const {label, image} of paths()) {
              if (label.endsWith('/core')) console.log(label, JSON.stringify(image))
            }
            JS;
        $root = dirname(__DIR__, 3);
        $p = proc_open([TestEnvironment::nodeBinary(), '--permission', '--allow-fs-read='.$root,
            '--input-type=module', '--eval', $script],
            [0=>['file','/dev/null','r'], 1=>['pipe','w'], 2=>['file','/dev/null','w']],
            $pipes, $root, ['LANG'=>'C', 'LC_ALL'=>'C']);
        if (!is_resource($p)) throw new RuntimeException('Could not start the T059 hearing examples.');
        $all = [];
        while (($line = fgets($pipes[1])) !== false) {
            [$name, $json] = explode(' ', $line, 2);
            $all[$name] = $json;
        }
        fclose($pipes[1]);
        if (proc_close($p) !== 0 || count($all) !== 40) throw new RuntimeException('Incomplete T059 hearing examples.');
        return $cases = $all;
    }

    public static function hearing(string $accord, int $ending, string $route = 'minimum'): stdClass
    {
        return json_decode(self::stories()["$route/$accord/E$ending/core"], false, flags: JSON_THROW_ON_ERROR);
    }

    /** The same run just before or just after confirming EW-B1 at W09.
     * Use the recorded trail through O09. No later proof or reward is present. */
    public static function observatory(stdClass $hearing, bool $signed = false): stdClass
    {
        $image = json_decode(json_encode($hearing, JSON_THROW_ON_ERROR), false, flags: JSON_THROW_ON_ERROR);
        $ledger = $image->episodes->spec007;
        $run = $ledger->activeRun;
        $segment = $run->activeSegment;
        $journal = $segment->journal;
        $first = array_find_key($journal->evidence, static fn ($row) => $row->stepId === 'field-09');
        if ($first === null || $run->archivedSegments || $ledger->archivedRuns) {
            throw new RuntimeException('Expected a first hearing with O09.');
        }
        $run->roomId = 'spec007:W09';
        $run->safePositionId = 'spec007:W09.entry';
        $run->safeState = 'safe-preparation';
        $journal->evidence = array_slice($journal->evidence, 0, $first + 1);
        $journal->mapRoomIds = array_map(static fn ($i) => "spec007:W0$i", range(1, 9));
        $journal->discoveryIds = $journal->completedQuestIds = $journal->hypotheses = $journal->assistance = [];
        $journal->personalNotes = '';
        $segment->proofs = new stdClass();
        foreach ($journal->evidence as $row) {
            if ($row->kind === 'proof') $segment->proofs->{$row->subjectId} = $row->id;
        }
        if (!$signed) $segment->choices->{'spec007:EW-B1'} = null;
        $segment->choices->{'spec007:EW-B2'} = null;
        array_pop($image->outcomeHistory);
        $ledger->collection->itemIds = $ledger->collection->recruits = $ledger->collection->compendiumIds = [];
        $image->player->activeAllyIds = [];
        return $image;
    }
}
