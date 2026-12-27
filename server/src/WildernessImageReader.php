<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;
use JsonException;
use Opis\JsonSchema\Parsers\SchemaParser;
use Opis\JsonSchema\SchemaLoader;
use Opis\JsonSchema\Validator;

require_once __DIR__ . '/SaveValidator.php';
require_once __DIR__ . '/WildernessOrigins.php';
require_once __DIR__ . '/WildernessLedger.php';

final readonly class WildernessImageRead
{
    public false $canReplace;
    public false $canAutosave;

    public function __construct(public string $originalBytes, public SaveValidationResult $validation)
    {
        $this->canReplace = $this->canAutosave = false;
    }
}

/** Read an assembled v3 image in memory. An internally consistent claim has
 * no account authority. No route, write path, transfer or service dependency. */
final readonly class WildernessImageReader
{
    private const PHYSICAL = 'specs/001-physical-layer-underworld/contracts/save.schema.json';
    private const CITY = 'specs/002-data-link-iron-city/contracts/save-v2.schema.json';
    private const CAMPAIGN = 'specs/007-network-endless-wilderness/contracts/campaign.schema.json';
    private const CITY_RULES = 'server/content/campaign-policy.generated.json';
    private const RULES = 'server/content/wilderness-policy.generated.json';

    private function __construct(
        private Validator $validator,
        private \Opis\JsonSchema\Schema $schema,
        private stdClass $policy,
        private stdClass $city,
    ) {}

    /** Pin the schemas and rules together. Never resolve a reference from a request. */
    private static function load(): ?self
    {
        static $reader = null;
        if ($reader !== null) return $reader;
        $resources = [
            self::PHYSICAL => '5323dfc5986f5a70ff7d331e3a756f434d6993ce19aecdfa04745156096fb710',
            self::CITY => '5d0da9a10ab021f8e1032c757b78b423e74ef3f238d905655c3937789571b97d',
            self::CAMPAIGN => 'afc393ce3fc938a507a25f30c1cb7d36b6aee844a301507005e959729cf0be6e',
            self::CITY_RULES => 'cc79384427995e6cca93111080b6a070b69c2c173327fe5c5fd421e6f13f0c93',
            self::RULES => 'c0a5900d2d012a25cff203499d3fc213d0a12468a7cc9d3258a78119aea0f8bb',
        ];
        $data = [];
        foreach ($resources as $file => $digest) {
            $path = __DIR__ . '/../../' . $file;
            if (!is_readable($path)) return null;
            $bytes = file_get_contents($path);
            if ($bytes === false || hash('sha256', $bytes) !== $digest) return null;
            $data[$file] = json_decode($bytes, false, 64, JSON_THROW_ON_ERROR);
        }
        $loader = new SchemaLoader(new SchemaParser(options: [
            'allowFormats' => true, 'allowFilters' => false, 'allowMappers' => false,
            'allowDefaults' => false, 'allowGlobals' => false, 'allowSlots' => false,
        ]), null, false);
        $loader->loadObjectSchema($data[self::PHYSICAL], 'https://network-quest.invalid/' . self::PHYSICAL);
        $loader->loadObjectSchema($data[self::CITY]);
        $schema = $loader->loadObjectSchema($data[self::CAMPAIGN]);
        return $reader = new self(new Validator($loader, 1, true), $schema, $data[self::RULES], $data[self::CITY_RULES]);
    }

    /** Integer-valued JSON numbers compare equally. Only adjust the working
     * view. In particular leave strings, booleans and the original bytes alone. */
    private static function numbers(mixed &$value): bool
    {
        if (is_float($value)) {
            if (!is_finite($value)) return false;
            if (abs($value) <= 9007199254740991 && floor($value) === $value) $value = (int)$value;
        } elseif (is_array($value) || is_object($value)) {
            foreach ($value as &$child) if (!self::numbers($child)) return false;
        }
        return true;
    }

    public static function readNative(string $bytes): WildernessImageRead
    {
        $invalid = static fn (string $code, string $path = '') =>
            new WildernessImageRead($bytes, new SaveValidationResult(false, $code, $path));
        try {
            $image = SaveValidator::decodeUniqueImage($bytes);
        } catch (JsonException) {
            return $invalid('json');
        }
        if (!self::numbers($image)) return $invalid('schema');
        $version = $image->saveSchemaVersion ?? null;
        if (!is_int($version) || $version < 1 || $version > 9007199254740991) return $invalid('schema');
        if ($version !== 3) return $invalid('schema-version', '/saveSchemaVersion');
        $content = $image->contentVersion ?? null;
        if (!is_string($content) || strlen($content) > 32 || !preg_match('/^[0-9]+\.[0-9]+\.[0-9]+$/D', $content)) {
            return $invalid('schema');
        }
        if ($content !== '3.0.0') return $invalid('content-version', '/contentVersion');
        $reader = self::load();
        if (!$reader) return $invalid('policy-unavailable');
        $issue = $reader->issue($image);
        if ($issue !== null) return $invalid(...$issue);
        return new WildernessImageRead($bytes, new SaveValidationResult(true, null, '', $bytes));
    }

    /** Detached operation data uses the same closed shapes as the saved
     * campaign. Resolve only these fixed local fragments, never a wire URI. */
    public static function validDecisionFields(stdClass $receipt): bool
    {
        $reader = self::load();
        if (!$reader) return false;
        $valid = static fn (mixed $value, string $fragment) => $reader->validator->uriValidation(
            $value, 'https://network-quest.invalid/' . self::CAMPAIGN . '#/$defs/' . $fragment) === null;
        foreach (['operationId', 'adventureId', 'runId', 'segmentId'] as $key) {
            if (!$valid($receipt->$key, 'uuid')) return false;
        }
        if (property_exists($receipt, 'signature')) {
            return $valid($receipt->signature, $receipt->action === WildernessRecords::ACCORD ? 'accord' : 'verdict')
                && strcasecmp($receipt->operationId, $receipt->signature->operationId) === 0;
        }
        if (!$valid($receipt->nextRunId, 'uuid') || !$valid($receipt->nextSegmentId, 'uuid')
            || !$valid($receipt->origin, 'origin') || !$valid($receipt->retained, 'segment/properties/proofs')
            || !$valid($receipt->roomId, 'room') || $receipt->safePositionId !== $receipt->roomId . '.entry'
            || $receipt->warningVersion !== 1 || !in_array($receipt->dispatch, ['preserved', 'eligible', 'historical'], true)
            || !is_array($receipt->retired)) return false;
        foreach ($receipt->retired as $id) {
            if (!is_string($id) || !preg_match('/^spec007:(O(0[1-9]|1[0-9]|2[0-4])|X[1-8])$/D', $id)) return false;
        }
        return true;
    }

    public static function invitation(): string
    {
        return self::load()?->policy->collection->invitation ?? throw new WildernessConflict();
    }

    /** For a native-admitted image only. Return fresh data from the same
     * pinned rules used to validate history. No account authority is implied. */
    public static function replayRules(stdClass $image, string $action): ?array
    {
        $reader = self::load();
        if (!$reader || !in_array($action, ['return', 'replay'], true)
            || !($image->episodes->spec007->activeRun ?? null)) return null;
        $policy = $reader->policy;
        $rule = $policy->history->$action;
        $eligible = $action === 'replay'
            ? (new WildernessOrigins($image, $policy->entry, $reader->city))->currentDispatch($image)
            : null;
        return ['roomId'=>$rule->roomId, 'safePositionId'=>$policy->rooms->{$rule->roomId}->safePositionId,
            'warningVersion'=>$rule->warningVersion, 'retained'=>$rule->retained,
            'verdictObjective'=>$policy->choices->verdictObjective, 'eligible'=>$eligible];
    }

    private function issue(stdClass $image): ?array
    {
        if (!$this->validator->validate($image, $this->schema)->isValid()) return ['schema'];
        $earlier = WildernessOrigins::project($image, $this->policy->collection->partyLimit);
        if (!$earlier) return ['reference', '/player/activeAllyIds'];
        $read = SaveValidator::readHistorical(json_encode($earlier, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        if (!$read->validation->ok) return [$read->validation->code, $read->validation->path];
        if ($read->migrationBlock !== null) return ['reference', '/episodes/spec002/activeRun'];
        return (new WildernessLedger($this->policy))->issue($image, $earlier, $this->city);
    }
}
