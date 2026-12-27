<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use NetworkQuest\{RecoveryAccountAccess, Router, SaveRepository, SaveValidator, Security};
use NetworkQuest\Routes\{CityChoice, Save, Wilderness};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessChoices.php';
require_once __DIR__.'/../../src/Routes/Save.php';
require_once __DIR__.'/../../src/Routes/CityChoice.php';
require_once __DIR__.'/../../src/Routes/Wilderness.php';

/**
 * The real Router, Save and Wilderness route classes over a disposable three-realm database.
 * Identity comes from synthetic sessions only. $enabled selects the one flag under test.
 */
final class WildernessHttp
{
    public readonly WildernessChoices $game;
    public readonly Router $router;
    public readonly SaveRepository $repository;
    private int $peer = 0;

    public function __construct(public readonly bool $enabled = true, int $generation = 0, ?WildernessChoices $game = null)
    {
        $this->game = $game ?? new WildernessChoices();
        $fx = $this->game->fixture;
        $access = new RecoveryAccountAccess($fx->database, $fx->ledger);
        $security = new Security($fx->database, $fx->origin, $fx->config['rateKey']);
        $policy = json_decode(file_get_contents(__DIR__.'/../../content/save-policy.generated.json'), false, 64, JSON_THROW_ON_ERROR);
        if ($generation) $fx->database->connection()->exec('PRAGMA user_version = '.$generation);
        $validator = new SaveValidator($policy->policies);
        $this->repository = new SaveRepository($fx->database, $fx->sessions, $security, $validator,
            [['saveSchemaVersion'=>1, 'contentVersion'=>'0.9.1'], ['saveSchemaVersion'=>1, 'contentVersion'=>'1.0.0'],
             ['saveSchemaVersion'=>2, 'contentVersion'=>'2.0.0']], $access, campaignWrites:true,
            episodePolicy:new \NetworkQuest\EpisodeOneSavePolicy($generation), wildernessWrites:$enabled);
        $this->router = new Router(['environment'=>'local'], null,
            new Save($fx->database, $fx->sessions, $security, $this->repository, $access),
            cityChoice:new CityChoice($fx->database, $fx->sessions, $security, $access, $validator, $this->repository),
            wilderness:$enabled ? new Wilderness($fx->database, $fx->sessions, $security, $access, $this->repository->episodePolicy, true) : null);
    }

    public function owner(string $digits, bool $google = true): array
    {
        $fx = $this->game->fixture;
        $account = $fx->account($digits, $google ? 'google' : 'github');
        return ['accountId'=>$account['id'], 'fields'=>$fx->fields($account)] + $account;
    }

    public function db(): \PDO
    {
        return $this->game->fixture->database->connection();
    }

    /** @return array{status:int,headers:array,body:string} */
    public function request(string $method, string $path, array $fields, string $body = ''): array
    {
        $stream = fopen('php://memory', 'r+');
        try {
            fwrite($stream, $body);
            rewind($stream);
            $pairs = [];
            foreach ($fields + ['Content-Length'=>(string)strlen($body)] as $name=>$value) $pairs[] = [$name, $value];
            $reply = $this->router->dispatch($method, Router::API_BASE.$path, $pairs, $stream, '192.0.2.'.(100 + $this->peer++ % 100));
            $reply['headers'] = array_change_key_case($reply['headers'], CASE_LOWER);
            return $reply;
        } finally {
            fclose($stream);
        }
    }

    public function put(array $owner, string $raw, int $revision, string $mode = 'manual', bool $replace = false,
        ?string $key = null): array
    {
        $headers = ['X-Save-Mode'=>$mode, 'Idempotency-Key'=>$key ?? sprintf('77000000-0000-4000-8000-%012d', random_int(1, 999999999999))];
        if ($revision === 0) $headers['If-None-Match'] = '*';
        else $headers['If-Match'] = '"save-'.$revision.'"';
        if ($replace) $headers['X-Confirm-Adventure-Replacement'] = 'true';
        return $this->request('PUT', '/save', $owner['fields'] + $headers, $raw);
    }

    public function get(array $owner, string $path = '/save'): array
    {
        $fields = $owner['fields'];
        unset($fields['Content-Type']);
        return $this->request('GET', $path, $fields);
    }

    public static function json(array $reply, int $status, ?string $code = null): \stdClass
    {
        \PHPUnit\Framework\Assert::assertSame($status, $reply['status'], $reply['body']);
        $body = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        if ($code !== null) \PHPUnit\Framework\Assert::assertSame($code, $body->code);
        return $body;
    }

    public function close(): void
    {
        $this->game->close();
    }
}
