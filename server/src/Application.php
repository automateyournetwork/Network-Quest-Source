<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use InvalidArgumentException;
use NetworkQuest\Identity\AuthTransactions;
use NetworkQuest\Identity\Google;
use NetworkQuest\Identity\GitHub;
use NetworkQuest\Routes\Auth;
use NetworkQuest\Routes\Save;
use NetworkQuest\Routes\Preferences;
use NetworkQuest\Routes\Account;
use NetworkQuest\Routes\Commerce;
use NetworkQuest\Routes\DeletionStatus;
use Throwable;

require_once __DIR__.'/../vendor/autoload.php';
require_once __DIR__.'/Operations/PrivatePaths.php';
require_once __DIR__.'/Operations/RequestLog.php';
foreach (['Router','Configuration','HttpRequest','Database','Security','Sessions','AccountAccess','DeletionLedger','RecoveryAccountAccess','AccountDeletion','DeletionReceipts',
    'Identity/AuthTransactions','Identity/ProviderHttp','Identity/Google','Identity/GitHub','SaveValidator','SaveRepository',
    'StripeOrders','Routes/Commerce','Routes/Auth','Routes/Save','Routes/Preferences','Routes/Account','Routes/DeletionStatus'] as $source) require_once __DIR__.'/'.$source.'.php';

/** Explicit production composition. No migrations, provisioners, fake identities or HTTP test handlers. */
final class Application
{
    private ?Router $router = null;
    private function __construct(private readonly Configuration $configuration, private readonly array $documentRoots,
        private readonly array $routing, private readonly ?string $proxyToken, private readonly ?string $logDir) {}

    public static function fromEnvironment(array $environment): self
    {
        // Existing environment guard denies even false/empty test/fixture/bypass toggles.
        $routeEnvironment=$environment;
        unset($routeEnvironment['NQ_CONFIG_FILE'],$routeEnvironment['NQ_DOCUMENT_ROOTS_JSON']);
        Router::fromEnvironment($routeEnvironment);
        $file=$environment['NQ_CONFIG_FILE'] ?? null; $rawRoots=$environment['NQ_DOCUMENT_ROOTS_JSON'] ?? null;
        if (!is_string($file) || !is_string($rawRoots) || strlen($rawRoots)>16384) throw new InvalidArgumentException('Explicit private configuration and document roots are required.');
        try { $roots=json_decode($rawRoots,true,4,JSON_THROW_ON_ERROR); }
        catch (\JsonException) { throw new InvalidArgumentException('Explicit private document roots are invalid.'); }
        if (!is_array($roots) || count($roots)>32) throw new InvalidArgumentException('Explicit private document roots are invalid.');
        $config=Configuration::load($file,$roots);
        if ((isset($environment['NQ_GAME_BASE']) && $environment['NQ_GAME_BASE']!==$config->gamePath)
            || (isset($environment['NQ_API_BASE']) && $environment['NQ_API_BASE']!==$config->apiPath)) throw new InvalidArgumentException('Routing and private configuration disagree.');
        $routing=['environment'=>$environment['NQ_ENVIRONMENT'] ?? 'production','game_base'=>$config->gamePath,'api_base'=>$config->apiPath];
        $proxy=$environment['NQ_DEV_PROXY_TOKEN'] ?? null;
        if ($proxy!==null) $routing['proxy_token']=$proxy;
        new Router($routing);
        $logDir = $environment['NQ_REQUEST_LOG_DIR'] ?? null;
        if ($logDir !== null) {
            Operations\PrivatePaths::directory($logDir);
            Operations\PrivatePaths::outside($logDir, array_merge($roots, $config->rollbackRoots,
                [dirname($config->ledgerFile), dirname($file)]));
        }
        return new self($config,$roots,$routing,$proxy,$logDir);
    }

    /** The entry supplies PHP_SAPI/getallheaders/$_SERVER directly; caller cannot choose these over HTTP. */
    public function handleSapi(array $server,array $headers,mixed $body,string $sapi=PHP_SAPI): array
    {
        $start = hrtime(true);
        try {
            // Early TLS/token/known-path/method admission can answer without opening storage.
            $config = $this->configuration;
            $reader = $config->wildernessRollout !== 'off'
                || ($config->wildernessSlot && $this->routing['environment'] !== 'production');
            $preflight = (new Router($this->routing, wildernessReader:$reader))->handleServer($server);
            if ($preflight['status'] !== 503) {
                $response = $preflight;
            } else {
                $fields=(new HttpRequest($this->configuration->origin,$this->proxyToken))->fields($server,$headers,$sapi);
                $response=$this->services()->handleServer($server,$fields,$body);
            }
        } catch (Throwable $error) {
            $response = Security::problem($error);
        }
        if ($this->logDir !== null) {
            // A log sink outage must never replace an already committed acknowledgement.
            try { Operations\RequestLog::append($this->logDir, $this->configuration->apiPath, $server, $response, $start); }
            catch (Throwable) { error_log('Network Quest request metadata sink unavailable.'); }
        }
        return $this->response($response,$server);
    }

    private function response(array $response,array $server): array
    {
        $response['headers']['X-Robots-Tag']='noindex, nofollow';
        $path=explode('?',is_string($server['REQUEST_URI'] ?? null) ? $server['REQUEST_URI'] : '',2)[0];
        if (($server['REQUEST_METHOD'] ?? null)==='GET' && in_array($path,[$this->configuration->apiPath.'/auth/google/callback',
            $this->configuration->apiPath.'/auth/github/callback'],true)
            && !str_starts_with($response['headers']['Content-Type'] ?? '', 'text/html')) {
            $response['headers']['Content-Type']='text/html; charset=utf-8';
            $response['body']='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign-in unavailable — Network Quest</title><main><h1>Sign-in could not be completed</h1><p>Return to your game tab to check your account status.</p></main></html>';
        }
        return $response;
    }

    private function services(): Router
    {
        if ($this->router!==null) return $this->router;
        $config=$this->configuration;
        // Database::open can create empty files for explicit setup callers. Requests cannot.
        clearstatcache(true,$config->databasePath); $metadata=@lstat($config->databasePath);
        if ($metadata===false || $metadata['size']===0) throw new RequestRejected('unavailable');
        $database=Database::open($config->databasePath,$this->documentRoots);
        $expected=[];
        foreach (Database::MIGRATIONS as $version=>$file) $expected[]=['version'=>$version,'checksum'=>hash_file('sha256',__DIR__.'/../migrations/'.$file)];
        if ($config->stripeMode !== null || $config->episodeOneLaunchGeneration === 1) $database->verifyWebSchema();
        $installed = $database->readMigrationChecksums();
        // The old local database has a different 003. Never admit that history
        // in a release. The issued rollout keeps 001–005 and adds migration 006.
        $fixture = $config->wildernessSlot;
        $issued = $config->wildernessRollout !== 'off';
        $wilderness = $fixture || $issued;
        $writes = $fixture || $config->wildernessRollout === 'write';
        if ($fixture) {
            if ($this->routing['environment'] === 'production') throw new RequestRejected('unavailable');
            require_once __DIR__.'/WildernessLocalSchema.php';
        }
        if ($issued && $config->episodeOneLaunchGeneration !== 1) throw new RequestRejected('unavailable');
        // The released two-migration database still serves inline slots. Operators install the parts migration explicitly.
        // (Game ledger schema_migrations 1-5 belong to Iron City; the commerce ledger web_commerce_migrations is separate.)
        if (count($installed) >= 3) {
            $expected[] = ['version'=>3,'checksum'=>$fixture ? WildernessLocalSchema::checksum(3)
                : hash_file('sha256', __DIR__.'/../migrations/003_campaign_parts.sql')];
        }
        if (count($installed) >= 4) {
            $expected[] = ['version'=>4,'checksum'=>hash_file('sha256', __DIR__.'/../migrations/004_city_choices.sql')];
            require_once __DIR__.'/CityRuns.php';
            require_once __DIR__.'/CampaignSaveParts.php';
            require_once __DIR__.'/Routes/CityChoice.php';
        }
        $campaignWrites = count($installed) === ($wilderness ? 6 : 5);
        if ($campaignWrites) {
            $expected[] = ['version'=>5,'checksum'=>hash_file('sha256', __DIR__.'/../migrations/005_city_observation_freshness.sql')];
            if ($wilderness) $expected[] = ['version'=>6,'checksum'=>$fixture ? WildernessLocalSchema::checksum(6)
                : hash_file('sha256', __DIR__.'/../migrations/wilderness/006_issued.sql')];
        }
        if ($wilderness && !$campaignWrites) throw new RequestRejected('unavailable');
        if ($wilderness) require_once __DIR__.'/Routes/Wilderness.php';
        if ($installed!==$expected) throw new RequestRejected('unavailable');
        $ledger=DeletionLedger::open($config->ledgerFile,$this->documentRoots,$config->rollbackRoots,
            new DeletionRetentionPolicy($config->backupSeconds,$config->restorationSeconds,$config->retentionEvidence));
        $access=new RecoveryAccountAccess($database,$ledger);
        $sessions=new Sessions($database,null,$config->gamePath);
        $security=new Security($database,$config->origin,$config->rateKey);
        $transactions=new AuthTransactions($database,$sessions,$access);
        $google=new Google($transactions,$config->googleClientId,$config->googleClientSecret,$config->googleCallback);
        $github=new GitHub($transactions,$config->githubClientId,$config->githubClientSecret,$config->githubCallback);
        $episodePolicy = new EpisodeOneSavePolicy($config->episodeOneLaunchGeneration,
            $this->routing['environment'] === 'production' ? 'live' : 'test');
        $episodePolicy->checkDatabase($database->connection());
        $auth=new Auth($database,$sessions,$security,$google,$github,$access,$config->origin,episodePolicy:$episodePolicy);
        // Packaged authored policy only; no operator/request/test fixture selects content.
        $policy=json_decode(file_get_contents(__DIR__.'/../content/save-policy.generated.json'),false,64,JSON_THROW_ON_ERROR);
        if (($policy->formatVersion ?? null)!==1 || ($policy->scope ?? null)!=='authored-spec001-twelve-room-gameplay' || !is_array($policy->policies ?? null)) throw new RequestRejected('unavailable');
        // The reader can migrate the hypothetical 0.9.1 stored slot. New
        // request bodies must still pass the current authored policy above.
        $replaceable = [
            ['saveSchemaVersion'=>1,'contentVersion'=>'0.9.1'],
            ['saveSchemaVersion'=>1,'contentVersion'=>'1.0.0'],
        ];
        if ($campaignWrites) $replaceable[] = ['saveSchemaVersion'=>2,'contentVersion'=>'2.0.0'];
        $validator = new SaveValidator($policy->policies);
        $repository=new SaveRepository($database,$sessions,$security,$validator,
            $replaceable,$access,route:$config->apiPath.'/save',campaignWrites:$campaignWrites,episodePolicy:$episodePolicy,
            wildernessWrites:$writes);
        return $this->router=new Router($this->routing,$auth,new Save($database,$sessions,$security,$repository,$access),
            new Preferences($database,$sessions,$security,$access),
            new Account($database,$sessions,$security,$access,new AccountDeletion($database,$sessions,$security,$access,$ledger)),
            new DeletionStatus(new DeletionReceipts($ledger,$security)),
            Commerce::configured($database,$sessions,$security,$access,$config,$this->routing['environment']),
            $campaignWrites ? new Routes\CityChoice($database,$sessions,$security,$access,$validator,$repository) : null,
            $wilderness ? new Routes\Wilderness($database,$sessions,$security,$access,$episodePolicy,$writes) : null);
    }
}
