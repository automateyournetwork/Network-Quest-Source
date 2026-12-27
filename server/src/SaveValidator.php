<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use InvalidArgumentException;
use JsonException;
use Opis\JsonSchema\Parsers\SchemaParser;
use Opis\JsonSchema\Schema;
use Opis\JsonSchema\SchemaLoader;
use Opis\JsonSchema\Validator;
use stdClass;

/** A retained provisional result, never an HTTP decision or an authorization. */
final readonly class SaveValidationResult
{
    public bool $provisional;

    public function __construct(
        public bool $ok,
        public ?string $code,
        public string $path,
        public ?string $candidateJson = null,
    ) {
        $this->provisional = true;
    }

    /** A fresh copy: callers cannot mutate the retained validated payload. */
    public function candidate(): ?stdClass
    {
        return $this->candidateJson === null ? null : json_decode($this->candidateJson, false, SaveValidator::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
    }
}

/** A historical policy may accept data a successor cannot safely translate.
 * Preserve the entire image even on failure. A read never authorizes a write. */
final readonly class HistoricalSaveRead
{
    public false $canReplace;
    public false $canAutosave;
    public ?string $migrationBlock;

    public function __construct(
        public string $originalBytes,
        public SaveValidationResult $validation,
        ?string $issue = null,
    ) {
        $this->canReplace = $this->canAutosave = false;
        $this->migrationBlock = $validation->code ?? $issue;
    }

    /** A fresh source image in its original version. Null means preserve and stop. */
    public function forMigration(): ?stdClass
    {
        return $this->migrationBlock === null ? $this->validation->candidate() : null;
    }
}

/**
 * No HTTP, DB, session, configuration discovery or migration. Historical reads
 * have their own pinned policies. T043 resolves an authorized receipt before
 * validating new writes, then reauthorizes and rechecks receipts in its final transaction
 * before using EITHER the success or the provisional error. Preserve original
 * request bytes for fingerprints; no normalization or reserialization occurs.
 * Policy objects must be trusted, reviewed, version-specific registry projections.
 */
final class SaveValidator
{
    public const MAX_BYTES = 262144;
    public const MAX_NOTE_CODEPOINTS = 4096;
    public const MAX_JSON_DEPTH = 32;
    private readonly Validator $validator;
    private readonly Schema $schema;
    private ?Schema $campaignSchema = null;
    private ?Schema $verdictProjectionSchema = null;
    private ?CampaignChoicePolicy $campaignPolicy = null;
    private readonly array $policies;

    /** @param list<stdClass> $policies See SaveContentPolicy in the TS module. */
    public function __construct(array $policies)
    {
        $versions = array_map(static fn (stdClass $p): string => $p->contentVersion, $policies);
        if (count(array_unique($versions)) !== count($versions)) {
            throw new InvalidArgumentException('Duplicate save policy version.');
        }
        foreach ($policies as $policy) {
            if (!isset($policy->lessonSources) || !is_array($policy->lessonSources) || count(array_unique($policy->lessonSources)) !== count($policy->lessonSources)) {
                throw new InvalidArgumentException('Invalid lesson source policy.');
            }
            foreach ($policy->hints as $hint) { if (!in_array($hint->objectiveId, $policy->lessonSources, true)) { throw new InvalidArgumentException('Invalid lesson source policy.'); } }
            foreach ($policy->objectivePrerequisites as $expression) { self::checkDependency($expression); }
        }
        $this->policies = json_decode(json_encode($policies, JSON_THROW_ON_ERROR), false, 64, JSON_THROW_ON_ERROR);
        // Static bundled contract only. No resolver means no local-file or remote
        // schema retrieval. The campaign references v1 under its registered contract ID.
        $loader = new SchemaLoader(new SchemaParser(options: [
            'allowFormats' => true, 'allowFilters' => false, 'allowMappers' => false,
            'allowDefaults' => false, 'allowGlobals' => false, 'allowSlots' => false,
        ]), null, false);
        $contract = json_decode(file_get_contents(__DIR__ . '/../../specs/001-physical-layer-underworld/contracts/save.schema.json'), false, 64, JSON_THROW_ON_ERROR);
        $this->schema = $loader->loadObjectSchema($contract, 'https://network-quest.invalid/specs/001-physical-layer-underworld/contracts/save.schema.json');
        $this->validator = new Validator($loader, 1, true);
    }

    private static function fail(string $code, string $path = ''): SaveValidationResult
    {
        return new SaveValidationResult(false, $code, $path);
    }

    /** Read a complete stored image, after any transfer parts were verified.
     * The original result validates claims only. It proves neither ownership
     * nor a C12 filing, and never selects a newer schema or an empty game. */
    public static function readHistorical(string $rawBody): HistoricalSaveRead
    {
        try {
            $image = json_decode($rawBody, false, self::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return new HistoricalSaveRead($rawBody, self::fail('json'));
        }
        // JSON Schema accepts the integer-valued numeric spellings 1.0 and 2.0.
        $schema = match ($image->saveSchemaVersion ?? null) {
            1, 1.0 => 1, 2, 2.0 => 2, default => null,
        };
        $content = $image->contentVersion ?? null;
        unset($image);
        if ($schema === null) return new HistoricalSaveRead($rawBody, self::fail('schema-version', '/saveSchemaVersion'));
        if ($schema === 1 ? !in_array($content, ['0.9.1', '1.0.0'], true) : $content !== '2.0.0') {
            return new HistoricalSaveRead($rawBody, self::fail('content-version', '/contentVersion'));
        }
        $reader = self::historicalValidator($content);
        if ($reader === null) return new HistoricalSaveRead($rawBody, self::fail('policy-unavailable'));
        if ($schema === 1) {
            $checked = $reader->validatePhysical($reader->validateStructure($rawBody));
            // v1 decoded duplicate names last-wins. Retain that verdict but
            // never discard one of the values when translating a legacy slot.
            $issue = $checked->ok && self::duplicateObjectKey($rawBody) ? 'duplicate-key' : null;
            return new HistoricalSaveRead($rawBody, $checked, $issue);
        }
        require_once __DIR__ . '/CityRuns.php';
        $checked = $reader->campaignCandidate($rawBody);
        if (!$checked->ok) return new HistoricalSaveRead($rawBody, $checked);

        // The old city policy checks specific relationships, allowing other
        // qualified IDs in these lists. Do not silently drop or credit them.
        $run = $checked->candidate()->episodes->spec002->activeRun;
        if (array_any($run->completedObjectiveIds, static fn ($id) => !preg_match('/^spec002:O0[1-8]$/D', $id))) {
            return new HistoricalSaveRead($rawBody, $checked, 'unknown-city-objective');
        }
        if (array_diff(array_column($run->issuedInventory, 'itemId'), ['spec002:ITEM-hearing-docket', 'spec002:ITEM-port-mirror'])) {
            return new HistoricalSaveRead($rawBody, $checked, 'unknown-city-item');
        }
        return new HistoricalSaveRead($rawBody, $checked);
    }

    /** Only the selected pair needs its local resources. A missing or changed
     * policy cannot fall through to the application's current write registry. */
    private static function historicalValidator(string $content): ?self
    {
        static $readers = [];
        if (isset($readers[$content])) return $readers[$content];
        $physical = $content === '2.0.0' ? '1.0.0' : $content;
        $policy = __DIR__ . "/../content/history/spec001-$physical.json";
        $resources = [
            $policy => $physical === '0.9.1'
                ? 'a3ca07c045fd50485a42278b45c6c27fcb917f2ee84dd93c5f2ee91e7c52a432'
                : '296b08aefa45161d592d5e21be7ca3460d71814218cabd12868281e75b37c787',
            __DIR__ . '/../../specs/001-physical-layer-underworld/contracts/save.schema.json'
                => '5323dfc5986f5a70ff7d331e3a756f434d6993ce19aecdfa04745156096fb710',
        ];
        if ($content === '2.0.0') {
            $resources[__DIR__ . '/../../specs/002-data-link-iron-city/contracts/save-v2.schema.json']
                = '5d0da9a10ab021f8e1032c757b78b423e74ef3f238d905655c3937789571b97d';
            $resources[__DIR__ . '/../content/campaign-policy.generated.json']
                = 'cc79384427995e6cca93111080b6a070b69c2c173327fe5c5fd421e6f13f0c93';
        }
        foreach ($resources as $path => $digest) {
            if (!is_readable($path) || hash_file('sha256', $path) !== $digest) return null;
        }
        return $readers[$content] = new self([json_decode(file_get_contents($policy), false, 64, JSON_THROW_ON_ERROR)]);
    }

    /** Shared by both snapshot versions after schema validation. */
    public static function validRecruitProgress(stdClass $recruit, ?stdClass $rule): bool
    {
        $abilities = $rule?->abilityIdsByLevel->{(string) $recruit->level} ?? null;
        return $rule !== null && $recruit->level <= $rule->maxLevel && is_array($abilities)
            && count($recruit->abilityIds) === count($abilities)
            && array_diff($recruit->abilityIds, $abilities) === []
            && array_diff($recruit->abilityIds, $rule->abilityIds) === []
            && array_diff($recruit->progressFlags, $rule->progressFlagIds) === [];
    }

    public function validateStructure(string $rawBody): SaveValidationResult
    {
        if (strlen($rawBody) > self::MAX_BYTES) return self::fail('body-too-large');
        return $this->structure($rawBody, $this->schema);
    }

    /** The v1 writer remains a separate caller. A choice-policy pass is provisional. */
    public function validateCampaignChoices(string $rawBody, ?stdClass $authority): SaveValidationResult
    {
        if (strlen($rawBody) > self::MAX_BYTES) return self::fail('body-too-large');
        return $this->validateAssembledCampaign($rawBody, $authority);
    }

    /** Whole logical image after bounded transfer admission. */
    public function validateAssembledCampaign(string $rawBody, ?stdClass $authority): SaveValidationResult
    {
        $structural = $this->campaignStructure($rawBody);
        if (!$structural->ok) return $structural;
        $issue = $this->choicePolicy()->issue($structural->candidate(), $authority);
        return $issue === null ? $structural : self::fail(...$issue);
    }

    /** Semantic validation is provisional. The write transaction compares these
     * claims with the account records or binds a separately confirmed import. */
    public function campaignCandidate(string $rawBody): SaveValidationResult
    {
        $structural = $this->campaignStructure($rawBody);
        if (!$structural->ok) return $structural;
        $snapshot = $structural->candidate();
        $issue = $this->choicePolicy()->issue($snapshot, CityRuns::claimed($snapshot));
        if ($issue !== null) return self::fail(...$issue);
        return $this->validateCampaignHandover($snapshot, $structural);
    }

    /** A verdict references its recorded charter. Validate the wire projection before taking the write lock. */
    public function verdictProjection(string $rawBody): ?stdClass
    {
        // This wire shape omits the recorded charter. All other v2 types, including the
        // proposed verdict's option, repair and caveats, retain their shared definitions.
        if ($this->verdictProjectionSchema === null) {
            $schema = self::campaignDefinition();
            $schema->{'$id'} = str_replace('save-v2.schema.json', 'verdict-projection.schema.json', $schema->{'$id'});
            $choices = $schema->{'$defs'}->choices;
            unset($choices->oneOf);
            $choices->properties->{'IC-B1'} = (object)['type'=>'null'];
            $choices->properties->{'IC-B2'} = (object)['$ref'=>'#/$defs/verdict'];
            $this->verdictProjectionSchema = $this->validator->loader()->loadObjectSchema($schema);
        }
        $structural = $this->structure($rawBody, $this->verdictProjectionSchema);
        $snapshot = $structural->candidate();
        if ($snapshot === null || $snapshot->episodeId !== 'spec002' || $snapshot->episodes->spec002->archivedRuns !== []) return null;
        return $this->validateCampaignHandover($snapshot, $structural)->ok ? $snapshot : null;
    }

    /** The caller supplies the active run's immutable dispatch from the signing transaction. */
    public function bindRecordedDispatch(stdClass $projection, stdClass $dispatch): bool
    {
        $projection->episodes->spec002->activeRun->choices->{'IC-B1'} = $dispatch;
        return $this->choicePolicy()->issue($projection, CityRuns::claimed($projection), $dispatch) === null;
    }

    private function validateCampaignHandover(stdClass $snapshot, SaveValidationResult $structural): SaveValidationResult
    {
        $world = clone $snapshot->episodes->spec001;
        $physical = (object)['saveSchemaVersion'=>1, 'episodeId'=>'spec001', 'contentVersion'=>'1.0.0',
            'adventureId'=>$snapshot->adventureId, 'safeState'=>$world->safeState, 'assistance'=>$world->assistance,
            'notebook'=>$snapshot->notebook, 'outcomeHistory'=>array_values(array_map(static fn ($e)=>$e->event,
                array_filter($snapshot->outcomeHistory, static fn ($e)=>$e->episodeId === 'spec001')))];
        unset($world->safeState,$world->assistance);
        foreach ($snapshot->player as $field=>$value) $world->$field = $value;
        $cityParty = array_column($snapshot->episodes->spec002->activeRun->recruits, 'characterId');
        $world->activeAllyIds = array_values(array_diff($world->activeAllyIds, $cityParty));
        $physical->world = $world;
        // Spec 005 T513: an additive Level 2 entry point. A direct-start slot is anchored in the city with a
        // pristine Level 1 world and no handover; the marker is meaningless anywhere else.
        $direct = ($snapshot->entry ?? null) === 'direct';
        if ($direct && ($snapshot->episodeId !== 'spec002' || !self::pristineUnderworld($snapshot))) return self::fail('safe-state','/entry');
        if ($snapshot->episodeId === 'spec002' && ((!$direct && !self::canEnterCity($world,$physical->outcomeHistory))
            || !$snapshot->episodes->spec002->activeRun->journal->mapRoomIds)) return self::fail('safe-state','/episodes/spec001');
        $checked = $this->validatePhysical($this->structure(json_encode($physical, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $this->schema));
        return $checked->ok ? $structural : $checked;
    }

    /**
     * The Level 1 half of a direct-start slot: nothing earned, nothing owned, no outcome, still at the first room.
     * A direct start can therefore never carry (or be mistaken for) Level 1 progress.
     */
    public static function pristineUnderworld(stdClass $snapshot): bool
    {
        $w = $snapshot->episodes->spec001;
        $n = $snapshot->notebook;
        $p = $snapshot->player;
        foreach ($snapshot->outcomeHistory as $row) if (($row->episodeId ?? null) === 'spec001') return false;
        return $w->roomId === 'spec001:R01' && $w->safeState === 'stable-exploration' && $w->route === null && $w->continueOutcome === null
            && $w->completedObjectiveIds === [] && $w->completedQuestIds === [] && $w->achievementIds === [] && $w->dialogueEffectIds === []
            && (array)$w->flags === [] && $w->assistance === [] && $p->inventory === [] && $p->recruits === [] && $p->activeAllyIds === []
            && $p->compendiumIds === [] && $n->factIds === [] && $n->hypotheses === [] && $n->measurements === []
            && !array_diff($n->mapRoomIds, ['spec001:R01']);
    }

    /** Mirrors the shipped R12 Walk admission, including the E02 maintenance obligation. */
    private static function canEnterCity(stdClass $world, array $history): bool
    {
        $route = $world->route;
        $branches = ['copper'=>['O03','O04'], 'fiber'=>['O05','O06'], 'radio'=>['O07','O08']];
        $plans = ['copper'=>['copper-section','copper-alternate'], 'fiber'=>['fiber-A','fiber-B'], 'radio'=>['radio-A','radio-B']];
        if ($world->roomId !== 'spec001:R12' || $world->position->safePositionId !== 'spec001:R12.entry' || !isset($branches[$route])
            || !in_array($world->flags->{'spec001:FLAG-repair-executed'} ?? null,$plans[$route],true)) return false;
        foreach (['O01','O02','O09','O10','O11','O12',...$branches[$route]] as $id) {
            if (!in_array('spec001:'.$id,$world->completedObjectiveIds,true)) return false;
        }
        $events = array_values(array_filter($history,static fn ($e)=>strcasecmp($e->attemptId,$world->attemptId) === 0));
        if (count($events) !== 1 || $events[0]->route !== $route) return false;
        $event = $events[0];
        $classification = $world->flags->{'spec001:FLAG-repair-classification'} ?? null;
        if ($classification !== ($world->flags->{'spec001:FLAG-repair-duration'} ?? null)) return false;
        return ($classification === 'permanent' && $event->outcome === 'E01' && $event->caveatIds === [])
            || ($classification === 'temporary' && $event->outcome === 'E02' && $event->caveatIds === ['spec001:FACT-repair-maintenance']);
    }

    private static function campaignDefinition(): stdClass
    {
        return json_decode(file_get_contents(__DIR__ . '/../../specs/002-data-link-iron-city/contracts/save-v2.schema.json'), flags: JSON_THROW_ON_ERROR);
    }

    private function choicePolicy(): CampaignChoicePolicy
    {
        require_once __DIR__ . '/CampaignChoicePolicy.php';
        return $this->campaignPolicy ??= new CampaignChoicePolicy();
    }

    private function campaignSchema(): Schema
    {
        return $this->campaignSchema ??= $this->validator->loader()->loadObjectSchema(self::campaignDefinition());
    }

    /** Read a committed v2 image under its original structure, independently of new-write policy. */
    public function campaignStructure(string $rawBody): SaveValidationResult
    {
        return $this->structure($rawBody, $this->campaignSchema());
    }

    /** Choice records can be newer than the saved journal, or survive replacing the slot. */
    public function validStoredChoices(stdClass $choices): bool
    {
        $this->campaignSchema();
        return $this->validator->validate($choices,
            'https://network-quest.invalid/specs/002-data-link-iron-city/contracts/save-v2.schema.json#/$defs/choices')->isValid();
    }

    private function structure(string $rawBody, Schema $schema): SaveValidationResult
    {
        if (!mb_check_encoding($rawBody, 'UTF-8')) { return self::fail('json'); }
        try {
            // Native decode rejects invalid UTF-8, BOM, lone escaped surrogates,
            // malformed JSON and excess nesting without substitutions or repair.
            $candidate = json_decode($rawBody, false, self::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return self::fail('json');
        }
        if ($schema !== $this->schema && self::duplicateObjectKey($rawBody)) return self::fail('json');
        if (!self::finite($candidate) || !$this->validator->validate($candidate, $schema)->isValid()) {
            return self::fail('schema');
        }
        return new SaveValidationResult(true, null, '', $rawBody);
    }

    /** Complete images only. Reject ambiguity before version selection. Historical
     * readers retain their own duplicate-key handling and transfer size limits. */
    public static function decodeUniqueImage(string $json): mixed
    {
        $image = json_decode($json, false, self::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
        if (self::duplicateObjectKey($json)) throw new JsonException('Duplicate object member');
        return $image;
    }

    /** json_decode has already verified syntax. Compare decoded names within each object. */
    private static function duplicateObjectKey(string $json): bool
    {
        $objects = [];
        $length = strlen($json);
        for ($i = 0; $i < $length; $i++) {
            if ($json[$i] === '{') $objects[] = [];
            elseif ($json[$i] === '}') array_pop($objects);
            elseif ($json[$i] === '"') {
                $start = $i;
                while ($json[++$i] !== '"') if ($json[$i] === '\\') $i++;
                $end = $i + 1;
                while ($i + 1 < $length && str_contains(" \r\n\t", $json[$i + 1])) $i++;
                if (($json[$i + 1] ?? '') !== ':') continue;
                $key = json_decode(substr($json, $start, $end - $start), flags: JSON_THROW_ON_ERROR);
                $object = array_key_last($objects);
                if (isset($objects[$object][$key])) return true;
                $objects[$object][$key] = true;
            }
        }
        return false;
    }

    private static function finite(mixed $value): bool
    {
        if (is_float($value)) { return is_finite($value); }
        if (is_object($value) || is_array($value)) {
            foreach ($value as $child) { if (!self::finite($child)) { return false; } }
        }
        return true;
    }

    public function validateNewWrite(string $rawBody): SaveValidationResult
    {
        return $this->validatePhysical($this->validateStructure($rawBody));
    }

    private function validatePhysical(SaveValidationResult $structural): SaveValidationResult
    {
        if (!$structural->ok) { return $structural; }
        $s = $structural->candidate();
        $w = $s->world;
        $n = $s->notebook;
        $p = null;
        foreach ($this->policies as $policy) { if ($policy->contentVersion === $s->contentVersion) { $p = $policy; break; } }
        if ($p === null) { return self::fail('content-version', '/contentVersion'); }
        $refs = [
            ['room', [$w->roomId], '/world/roomId'], ['objective', $w->completedObjectiveIds, '/world/completedObjectiveIds'],
            ['quest', $w->completedQuestIds, '/world/completedQuestIds'], ['achievement', $w->achievementIds, '/world/achievementIds'],
            ['effect', $w->dialogueEffectIds, '/world/dialogueEffectIds'], ['flag', array_keys(get_object_vars($w->flags)), '/world/flags'],
            ['item', array_column($w->inventory, 'itemId'), '/world/inventory'], ['character', array_column($w->recruits, 'characterId'), '/world/recruits'],
            ['character', $w->activeAllyIds, '/world/activeAllyIds'], ['compendium', $w->compendiumIds, '/world/compendiumIds'],
            ['fact', $n->factIds, '/notebook/factIds'], ['room', $n->mapRoomIds, '/notebook/mapRoomIds'],
        ];
        foreach ($w->recruits as $i => $r) {
            $refs[] = ['ability', $r->abilityIds, "/world/recruits/$i/abilityIds"];
            $refs[] = ['flag', $r->progressFlags, "/world/recruits/$i/progressFlags"];
        }
        foreach ($n->hypotheses as $i => $r) { $refs[] = ['subject', $r->subjectIds, "/notebook/hypotheses/$i/subjectIds"]; }
        foreach ($n->measurements as $i => $r) {
            $refs[] = ['rule', [$r->ruleId], "/notebook/measurements/$i/ruleId"];
            $refs[] = ['room', [$r->roomId], "/notebook/measurements/$i/roomId"];
            $refs[] = ['subject', $r->subjectIds, "/notebook/measurements/$i/subjectIds"];
        }
        foreach ($s->assistance as $i => $r) {
            $refs[] = ['hint', [$r->hintId], "/assistance/$i/hintId"];
        }
        foreach ($s->outcomeHistory as $i => $r) { $refs[] = ['caveat', $r->caveatIds, "/outcomeHistory/$i/caveatIds"]; }
        foreach ($refs as [$kind, $ids, $path]) {
            foreach ($ids as $id) { if (!in_array($id, $p->members->{$kind}, true)) { return self::fail('reference', $path); } }
        }
        foreach ($s->assistance as $i => $hint) { if (!in_array($hint->objectiveId, $p->lessonSources, true)) { return self::fail('reference', "/assistance/$i/objectiveId"); } }
        $anchor = $p->safePositions->{$w->position->safePositionId} ?? null;
        if ($anchor === null || $anchor->roomId !== $w->roomId || !in_array($s->safeState, $anchor->eligibleStates, true)
            || ($w->continueOutcome !== null && $s->safeState !== 'safe-continue')) {
            return self::fail('safe-state', '/world/position');
        }
        foreach ($w->flags as $id => $value) {
            foreach ($p->unsafeFlags->{$id} ?? [] as $unsafe) {
                // JSON has one number type; 1 and 1.0 must match just as in JS.
                $numeric = (is_int($value) || is_float($value)) && (is_int($unsafe) || is_float($unsafe));
                if ($numeric ? $value == $unsafe : $value === $unsafe) { return self::fail('safe-state', '/world/flags'); }
            }
        }
        foreach ([
            [array_column($w->inventory, 'itemId'), '/world/inventory'], [array_column($w->recruits, 'characterId'), '/world/recruits'],
            [array_map('strtolower', array_column($n->hypotheses, 'id')), '/notebook/hypotheses'], [array_map('strtolower', array_column($n->measurements, 'id')), '/notebook/measurements'],
            [array_map('strtolower', array_column($s->outcomeHistory, 'id')), '/outcomeHistory'],
        ] as [$ids, $path]) {
            if (count(array_unique($ids)) !== count($ids)) { return self::fail('relationship', $path); }
        }
        foreach ($w->inventory as $item) {
            $max = $p->itemMaxQuantities->{$item->itemId} ?? null;
            if ($max === null || $item->quantity > $max) { return self::fail('relationship', '/world/inventory'); }
        }
        foreach ($w->recruits as $recruit) {
            $allowed = $p->recruits->{$recruit->characterId} ?? null;
            if (!self::validRecruitProgress($recruit, $allowed)) {
                return self::fail('relationship', '/world/recruits');
            }
        }
        if (array_diff($w->activeAllyIds, array_column($w->recruits, 'characterId')) !== []) { return self::fail('relationship', '/world/activeAllyIds'); }
        foreach ($s->assistance as $hint) {
            $allowed = $p->hints->{$hint->hintId} ?? null;
            if ($allowed === null || $hint->objectiveId !== $allowed->objectiveId || $hint->level != $allowed->level) {
                return self::fail('relationship', '/assistance');
            }
        }
        foreach ($w->completedObjectiveIds as $id) {
            $dependency = $p->objectivePrerequisites->{$id} ?? null;
            if ($dependency === null || !self::complete($dependency, $w->completedObjectiveIds)) { return self::fail('objective', '/world/completedObjectiveIds'); }
        }
        foreach ($n->measurements as $measurement) {
            $rule = $p->measurementRules->{$measurement->ruleId} ?? null;
            if ($rule === null || !in_array($measurement->conclusionCode, $rule->conclusionCodes, true)
                || count(array_unique(array_column($measurement->readings, 'name'))) !== count($measurement->readings)
                || (!$measurement->stale && ($measurement->configurationRevision != $w->configurationRevision || strtolower($measurement->attemptId) !== strtolower($w->attemptId)))) {
                return self::fail('measurement', '/notebook/measurements');
            }
            foreach ($measurement->readings as $reading) {
                if (($rule->readings->{$reading->name} ?? null) !== $reading->unit) { return self::fail('measurement', '/notebook/measurements'); }
            }
        }
        return $structural;
    }

    /** Only monotonic objective dependencies, preserving every all/any branch. */
    private static function checkDependency(mixed $value, int $depth = 0): void
    {
        if ($depth > 16 || !$value instanceof stdClass) { throw new InvalidArgumentException('Invalid save completion policy.'); }
        if (($value->kind ?? null) === 'always') { return; }
        if (($value->kind ?? null) === 'objective-complete' && is_string($value->objectiveId ?? null)) { return; }
        if (in_array($value->kind ?? null, ['all', 'any'], true) && is_array($value->conditions ?? null)
            && array_is_list($value->conditions) && count($value->conditions) > 0 && count($value->conditions) <= 64) {
            foreach ($value->conditions as $child) { self::checkDependency($child, $depth + 1); }
            return;
        }
        throw new InvalidArgumentException('Unsupported save completion policy.');
    }

    private static function complete(stdClass $condition, array $ids): bool
    {
        return match ($condition->kind) {
            'always' => true,
            'objective-complete' => in_array($condition->objectiveId, $ids, true),
            'all' => array_all($condition->conditions, static fn ($c) => self::complete($c, $ids)),
            'any' => array_any($condition->conditions, static fn ($c) => self::complete($c, $ids)),
            default => false,
        };
    }
}
