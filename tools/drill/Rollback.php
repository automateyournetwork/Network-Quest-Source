<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// IC-T168 mixed-version rollback drill. LOCAL ISOLATED, not live-host staging.

namespace NetworkQuest\Drill;

use NetworkQuest\Database;
use PDO;

final class Rollback
{
    private static function d(array $res): string { return $res['status'] . '/' . ($res['code'] ?? '-'); }

    /** What a player would call "my progress", read independently from the store. */
    private static function summary(PDO $db, string $id): array
    {
        $acct = $db->prepare('SELECT a.id,(SELECT group_concat(provider||":"||subject) FROM identities WHERE account_id=a.id) AS identity FROM accounts a WHERE a.id=?');
        $acct->execute([$id]); $account = $acct->fetch(); $acct->closeCursor();
        $slot = $db->prepare('SELECT revision,payload_hash,payload_json,schema_version,adventure_id,city_epoch FROM saves WHERE account_id=?');
        $slot->execute([$id]); $s = $slot->fetch(); $slot->closeCursor();
        $out = ['identity' => $account['identity'] ?? null, 'revision' => $s['revision'] ?? null, 'sha' => $s['payload_hash'] ?? null, 'schema' => $s['schema_version'] ?? null, 'epoch' => $s['city_epoch'] ?? null];
        $rc = $db->prepare('SELECT request_id,committed_revision FROM write_receipts WHERE account_id=? ORDER BY request_id'); $rc->execute([$id]); $out['receipts'] = $rc->fetchAll();
        $ops = $db->prepare('SELECT operation_id,fingerprint,receipt FROM city_operations WHERE account_id=? ORDER BY operation_id'); $ops->execute([$id]); $out['cityOperations'] = $ops->fetchAll();
        $runs = $db->prepare('SELECT generation,run_id,dispatch,verdict FROM city_runs WHERE account_id=? ORDER BY generation'); $runs->execute([$id]); $out['cityRuns'] = $runs->fetchAll();
        if ($s && (int)$s['schema_version'] === 2) {
            $b = json_decode($s['payload_json']);
            $city = $b->episodes->spec002;
            $out['notes'] = $b->notebook->personalNotes;
            $out['caveats'] = array_values(array_filter(array_map(fn ($h) => $h->event->caveatIds ?? ($h->caveatIds ?? null), $b->outcomeHistory)));
            $out['restorePath'] = ['runId' => $city->activeRun->runId, 'roomId' => $city->activeRun->roomId, 'safeState' => $city->activeRun->safeState, 'safePositionId' => $city->activeRun->safePositionId];
            $sig = fn ($run) => [$run->choices->{'IC-B1'}->option ?? null, $run->choices->{'IC-B2'}->option ?? null];
            $out['activeChoices'] = $sig($city->activeRun);
            $out['closedPath'] = array_map(fn ($run) => array_merge([$run->runId], $sig($run)), $city->archivedRuns);
        } elseif ($s) {
            $b = json_decode($s['payload_json']); $out['notes'] = $b->notebook->personalNotes; $out['restorePath'] = ['roomId' => $b->world->roomId];
        }
        return $out;
    }

    public static function run(string $root, bool $keep): Report
    {
        $r = new Report('rollback', 'IC-T168');
        $env = new Env($root);
        $old = Kit::exportOldRelease($env->p('work/old-release'));
        $new = Kit::service();
        $r->facts = ['php' => PHP_VERSION, 'oldRelease' => ['tag' => 'spec001-1.0.0', 'commit' => Kit::tagCommit()],
            'newService' => (getenv('NQ_DRILL_PACKAGE') ? 'the extracted release archive private service' : 'current working-tree server') . ', migrations 1-5',
            'transport' => 'PHP built-in server (6 workers) behind the repository loopback TLS proxy on random ephemeral 127.0.0.1 ports',
            'oldClient' => 'v1 snapshot writes (the Spec001 client wire behaviour, from the published save-v1 example), including automatic and confirmed-replacement modes',
            'compatibleClient' => 'campaign (schema 2) snapshots, bounded parts and POST /city/choice as the shipped client sends them, gated on X-Campaign-Writes: 2'];
        try {
            // ---- Phase 1: the live release serves old-format players.
            $env->migrate(2);
            $s0 = $env->serve('old-live', $old, $env->v['databasePath']);
            $P = $env->actor(1); $Q = $env->actor(2);
            $adventure = json_decode(Bodies::v1())->adventureId;
            $ph1 = [$P->put($s0, Bodies::v1('p one'), null)['status'], $P->put($s0, Bodies::v1('p two'), 1)['status'], $Q->put($s0, Bodies::v1('q one'), null)['status']];
            $r->check('B00', 'Pre-upgrade: the old release serves two v1 players', $ph1 === [201, 200, 201], $ph1);
            $s0->stop();
            $a0 = $env->cli('game'); $a0l = $env->cli('ledger');
            $r->check('B01', 'Pre-upgrade backup A0 (game and ledger) sealed', $a0['exit'] === 0 && $a0l['exit'] === 0, [$a0['exit'], $a0l['exit']]);

            // ---- Phase 2: upgrade, then real Iron City progress through the compatible service.
            $env->migrate(5);
            $up = $env->serve('upgraded', $new, $env->v['databasePath']);
            $pr = $P->restore($up);
            $adopt = $P->put($up, Bodies::json(Bodies::firstCityRun($adventure, 'P adopted')), $pr['summary']['revision']);
            $R = $env->actor(3); $S = $env->actor(4); $T = $env->actor(5);
            $rBody = Bodies::maximum(); $rBody->notebook->personalNotes = 'R signed run';
            $up1 = [$adopt['status'], $R->put($up, Bodies::json($rBody), null)['status']];
            $sBody = Bodies::maximum(); $sBody->notebook->personalNotes = 'S closed run';
            $up1[] = $S->put($up, Bodies::json($sBody), null)['status'];
            $rs = $S->choice($up, Bodies::replayCommand($sBody)); $up1[] = $rs['status'];
            $sAfter = Bodies::afterReplay($sBody, $rs['json']['nextRunId']);
            $up1[] = $S->put($up, Bodies::json($sAfter), 1)['status'];
            $tBody = Bodies::maximum(); $tBody->notebook->personalNotes = 'T decision after slot';
            $up1[] = $T->put($up, Bodies::json($tBody), null)['status'];
            $rt = $T->choice($up, Bodies::replayCommand($tBody)); $up1[] = $rt['status'];
            $r->check('B02', 'Upgrade: adoption (P), signed active run (R), retired run plus successor saved (S), decision after the slot (T) all committed through the compatible service', $up1 === [200, 201, 201, 200, 200, 201, 200], $up1);
            $a1 = $env->cli('game');
            $r->check('B03', 'Post-upgrade backup A1 sealed', $a1['exit'] === 0, $a1['exit']);
            $accounts = ['P' => $P, 'Q' => $Q, 'R' => $R, 'S' => $S, 'T' => $T];
            $sum = fn (string $k) => self::summary($env->pdo(), $accounts[$k]->id);
            $live0 = []; foreach ($accounts as $k => $_) $live0[$k] = $sum($k);
            $r->check('B04', 'Baseline reconciles (run/choice records equal every snapshot) and the Iron City slots are schema 2', Reconcile::problems($env->pdo()) === [] && $live0['R']['schema'] === 2 && $live0['S']['schema'] === 2 && $live0['Q']['schema'] === 1);
            $up->stop();

            // ---- Phase 3: roll the service code back to the old release against the upgraded database.
            $before3 = Reconcile::tables($env->pdo());
            $oldOnNew = $env->serve('old-on-upgraded', $old, $env->v['databasePath']);
            $held = [];
            foreach ($accounts as $k => $a) {
                $sess = $env->session($a->id);
                $held[$k . ' read'] = $sess->get($oldOnNew)['status'];
                $held[$k . ' v1 save'] = $sess->put($oldOnNew, Bodies::v1('old release write'), (int)$live0[$k]['revision'])['status'];
                $held[$k . ' v1 replace'] = $sess->put($oldOnNew, Bodies::v1('old release replace'), (int)$live0[$k]['revision'], ['replace' => true])['status'];
            }
            $r->check('B05', 'Rolled-back code (old release) on the upgraded store holds: every read and every old-client write, even a confirmed replacement, is refused rather than served by a reader that cannot interpret the schema', !array_filter($held, fn ($s) => $s < 500), $held);
            $r->check('B06', 'The held attempts changed no table: slots, receipts, runs, decisions and parts are identical', Reconcile::tables($env->pdo()) === $before3);
            $oldOnNew->stop();

            // ---- Phase 4: compatible service back (rollback target), old client races compatible client on already-saved Iron City adventures.
            $mix = $env->serve('mixed', $new, $env->v['databasePath']);
            $acts = ['P' => $env->session($P->id), 'Q' => $env->session($Q->id), 'R' => $env->session($R->id), 'S' => $env->session($S->id), 'T' => $env->session($T->id)];
            $cur = ['R' => $live0['R']['revision'], 'S' => $live0['S']['revision'], 'P' => $live0['P']['revision'], 'Q' => $live0['Q']['revision']];
            $oldKeys = []; $codes = []; $violations = []; $qOk = [];
            for ($round = 1; $round <= 3; $round++) {
                $beforeCity = ['R' => self::summary($env->pdo(), $R->id)['cityRuns'], 'S' => self::summary($env->pdo(), $S->id)['cityRuns'], 'P' => self::summary($env->pdo(), $P->id)['cityRuns']];
                $rb = json_decode(json_encode($rBody)); $rb->notebook->personalNotes = 'R compat round ' . $round;
                $specs = []; $tags = [];
                $add = function (string $tag, array $spec) use (&$specs, &$tags): void { $specs[] = $spec; $tags[] = $tag; };
                $add('compat R edit', $acts['R']->putSpec($mix, Bodies::json($rb), $cur['R']));
                foreach (['R', 'S', 'P'] as $k) {
                    foreach ([['old manual replace', ['replace' => true]], ['old automatic', ['mode' => 'automatic']], ['old manual', []]] as [$label, $o]) {
                        $key = sprintf('%08x-0000-4000-8000-%012x', 168000 + $round, count($oldKeys) + 1);
                        $oldKeys[] = $key;
                        $add("$k $label", $acts[$k]->putSpec($mix, Bodies::v1('old client ' . $label . ' ' . $round), $cur[$k], $o + ['key' => $key]));
                    }
                    $key = sprintf('%08x-0000-4000-8000-%012x', 168000 + $round, count($oldKeys) + 1); $oldKeys[] = $key;
                    $add("$k old believes slot empty", $acts[$k]->putSpec($mix, Bodies::v1('old empty-slot ' . $round), null, ['key' => $key]));
                }
                $add('old Q own slot', $acts['Q']->putSpec($mix, Bodies::v1('q old client round ' . $round), $cur['Q']));
                // Interleave order differently each round.
                $order = array_keys($specs); if ($round === 2) $order = array_reverse($order); if ($round === 3) { shuffle($order); }
                $res = Http::multi($mix, array_map(fn ($i) => $specs[$i], $order));
                $by = []; foreach ($order as $pos => $i) $by[$tags[$i]] = $res[$pos];
                foreach ($by as $tag => $x) {
                    if (str_starts_with($tag, 'compat') || $tag === 'old Q own slot') continue;
                    $codes[$x['status'] . '/' . ($x['code'] ?? '-')] = ($codes[$x['status'] . '/' . ($x['code'] ?? '-')] ?? 0) + 1;
                    if ($x['status'] < 400) $violations[] = $tag . ' round ' . $round . ' -> ' . $x['status'];
                }
                $qOk[] = $by['old Q own slot']['status'];
                if (($by['compat R edit']['status'] ?? 0) !== 200) $violations[] = 'compat edit failed round ' . $round . ': ' . self::d($by['compat R edit']);
                $cur['R'] = $by['compat R edit']['json']['committedRevision'] ?? $cur['R'];
                $cur['Q'] = $by['old Q own slot']['json']['committedRevision'] ?? $cur['Q'];
                $after = ['R' => self::summary($env->pdo(), $R->id), 'S' => self::summary($env->pdo(), $S->id), 'P' => self::summary($env->pdo(), $P->id)];
                foreach (['R', 'S', 'P'] as $k) if ($after[$k]['cityRuns'] !== $beforeCity[$k]) $violations[] = "choice history of $k changed in round $round";
                if ($after['S']['revision'] !== $cur['S'] || $after['P']['revision'] !== $cur['P']) $violations[] = 'S or P revision moved in round ' . $round;
                if ($after['R']['notes'] !== 'R compat round ' . $round) $violations[] = 'R notes are not the compatible writer\'s in round ' . $round;
            }
            $r->check('B07', 'Three rounds of simultaneous writers (a compatible edit racing 3 old-client modes on each of R, S and P, plus an old client on its own v1 slot): every old-client attempt on an Iron City slot is refused', $violations === [], ['violations' => $violations, 'refusalCodes' => $codes]);
            $r->check('B08', 'The old client on its own untouched v1 slot (Q) keeps working at the same time', $qOk === [200, 200, 200], $qOk);
            $leaked = (int)$env->pdo()->query("SELECT COUNT(*) FROM write_receipts WHERE request_id IN ('" . implode("','", $oldKeys) . "')")->fetchColumn();
            $r->check('B09', 'No refused old-client attempt left a write receipt (so a retry cannot be mistaken for a committed save)', $leaked === 0, $leaked);
            $r->check('B10', 'After the races only the compatible writer\'s edits exist on R: three revisions, final notes from the compatible writer; S and P are byte-identical to the upgrade baseline', $sum('R')['revision'] === $live0['R']['revision'] + 3 && $sum('S')['sha'] === $live0['S']['sha'] && $sum('P')['sha'] === $live0['P']['sha'], [$sum('R')['revision'], $live0['R']['revision']]);
            $r->check('B11', 'Run/choice records still equal the snapshots', ($pr = Reconcile::problems($env->pdo())) === [], $pr);
            $liveDec = $acts['T']->decision($mix, $acts['T']->restore($mix)['etag'], $acts['T']->restore($mix)['epoch'], 2, 'IC-B1');
            $liveReads = []; foreach ($acts as $k => $a) $liveReads[$k] = $a->restore($mix);
            $mix->stop();

            // ---- Phase 5: database-level rollback is only permitted to a state equal to the present one.
            $dir = $env->p('isolated');
            $sum5 = []; foreach ($accounts as $k => $_) $sum5[$k] = $sum($k);
            $tables5 = Reconcile::tables($env->pdo());
            $noDrain = $env->cli('rollback', [$a0['out']['archive'], $dir . '/rb-nodrain.sqlite']);
            $r->check('B12', 'A rollback restore is refused while the service is not drained', $noDrain['exit'] === 1 && !file_exists($dir . '/rb-nodrain.sqlite'), $noDrain['exit']);
            $env->cli('drain');
            $hold = $env->serve('drained', $new, $env->v['databasePath']);
            $g = $env->session($R->id)->get($hold);
            $w = $env->session($R->id)->put($hold, Bodies::json($rBody), $cur['R']);
            $r->check('B13', 'While drained for recovery the service holds new writes (and reads) with 503 instead of serving a half-recovered store', $g['status'] === 503 && $w['status'] === 503, [$g['status'], $w['status']]);
            $hold->stop();
            $olderA0 = $env->cli('rollback', [$a0['out']['archive'], $dir . '/rb-a0.sqlite']);
            $olderA1 = $env->cli('rollback', [$a1['out']['archive'], $dir . '/rb-a1.sqlite']);
            $r->check('B14', 'Restoring an older database over newer legitimate progress is refused for both the pre-upgrade backup A0 and the post-upgrade backup A1, and neither creates a restore file', $olderA0['exit'] === 1 && $olderA1['exit'] === 1
                && !file_exists($dir . '/rb-a0.sqlite') && !file_exists($dir . '/rb-a1.sqlite'), [$olderA0['exit'], $olderA1['exit']]);
            $r->check('B15', 'The refused rollbacks did not touch the live store', Reconcile::tables($env->pdo()) === $tables5);
            $a2 = $env->cli('game');
            $rolled = $env->cli('rollback', [$a2['out']['archive'], $dir . '/rolled.sqlite']);
            $r->check('B16', 'A current backup A2 taken while drained rolls back into an isolated copy (the store-equality barrier passes)', $a2['exit'] === 0 && $rolled['exit'] === 0 && is_file($dir . '/rolled.sqlite'), [$a2['exit'], $rolled['exit']]);
            $rdb = Reconcile::open($dir . '/rolled.sqlite');
            $cmp = [];
            foreach ($accounts as $k => $a) {
                $copy = self::summary($rdb, $a->id);
                foreach (['identity', 'sha', 'revision', 'receipts', 'cityOperations', 'cityRuns', 'caveats', 'notes', 'restorePath', 'activeChoices', 'closedPath', 'epoch'] as $field) {
                    $cmp[$k][$field] = ($copy[$field] ?? null) === ($sum5[$k][$field] ?? null);
                }
            }
            $bad = []; foreach ($cmp as $k => $fields) foreach ($fields as $f => $ok) if (!$ok) $bad[] = "$k.$f";
            $r->check('B17', 'In the isolated copy every player keeps identity, byte hash, revision, save receipts, city operations and run/choice history, caveats, notes, active restore path and closed path', $bad === [], $bad);
            $r->facts['comparedFields'] = ['identity', 'sha (byte hash)', 'revision', 'write receipts', 'city operations', 'city runs/choices', 'caveat ids', 'notes', 'active run restore path', 'active choices', 'closed path (retired runs and their choices)', 'city epoch'];
            $r->check('B18', 'The isolated copy reconciles independently', ($pr = Reconcile::problems($rdb)) === [], $pr);
            $r->check('B17b', 'The comparison is not vacuous: the compared fields are populated for the Iron City players (receipts, caveats, notes, restore path, closed path)', $sum5['R']['receipts'] !== [] && $sum5['R']['notes'] === 'R compat round 3' && $sum5['S']['closedPath'] !== []
                && $sum5['R']['restorePath']['roomId'] !== null && $sum5['S']['cityOperations'] !== [] && $sum5['R']['caveats'] !== [], ['Rcaveats' => $sum5['R']['caveats'], 'Rnotes' => $sum5['R']['notes']]);
            $r->facts['sampleProgress'] = ['R' => ['revision' => $sum5['R']['revision'], 'notes' => $sum5['R']['notes'], 'caveats' => $sum5['R']['caveats'], 'restorePath' => $sum5['R']['restorePath'], 'activeChoices' => $sum5['R']['activeChoices']],
                'S' => ['closedPath' => $sum5['S']['closedPath'], 'activeRunId' => $sum5['S']['restorePath']['runId']]];
            $env->cli('resume');
            $rdb = null;

            // ---- Phase 6: compatible service on the rolled-back copy; old client attempt; active run and closed path.
            $rolledDb = Database::open($dir . '/rolled.sqlite', [$env->p('web')]);
            $rb = $env->serve('rolled-back', $new, $dir . '/rolled.sqlite');
            $ra = []; foreach ($accounts as $k => $a) $ra[$k] = $env->session($a->id, $rolledDb);
            $views = []; foreach ($ra as $k => $a) $views[$k] = $a->restore($rb);
            $r->check('B19', 'A compatible client on the rolled-back copy restores every slot with the same bytes as before the rollback (R, S, T parts-era none: all inline)', !array_filter(['P', 'Q', 'R', 'S', 'T'], fn ($k) => $views[$k]['sha'] !== $liveReads[$k]['sha'] || $views[$k]['etag'] !== $liveReads[$k]['etag']), array_map(fn ($v) => $v['status'], $views));
            $rv = json_decode($views['R']['bytes'])->episodes->spec002->activeRun;
            $r->check('B20', 'R\'s active run restores intact: same run id, room and safe state, with both signatures recorded and the closed charter path unchanged', $rv->runId === $sum5['R']['restorePath']['runId'] && [$rv->roomId, $rv->safeState, $rv->safePositionId] === [$sum5['R']['restorePath']['roomId'], $sum5['R']['restorePath']['safeState'], $sum5['R']['restorePath']['safePositionId']]
                && [$rv->choices->{'IC-B1'}->option, $rv->choices->{'IC-B2'}->option] === $sum5['R']['activeChoices'], [$rv->runId, $rv->roomId, $rv->safeState, $sum5['R']['activeChoices']]);
            $sv = json_decode($views['S']['bytes'])->episodes->spec002;
            $closed = array_map(fn ($x) => [$x->runId, $x->choices->{'IC-B1'}->option ?? null, $x->choices->{'IC-B2'}->option ?? null], $sv->archivedRuns);
            $r->check('B21', 'S\'s successor run is the active run and both retired runs keep their recorded charters and verdicts', $sv->activeRun->runId === $rs['json']['nextRunId'] && $closed === $sum5['S']['closedPath'] && count($closed) === 2, [$sv->activeRun->runId, $closed]);
            $decRolled = $ra['T']->decision($rb, $views['T']['etag'], $views['T']['epoch'], 2, 'IC-B1');
            $r->check('B22', 'T\'s decision made after its slot is still fetched on the rolled-back copy exactly as the live service returned it (successor, signature, proof)', $decRolled['status'] === 200 && $decRolled['body'] === $liveDec['body'] && $views['T']['reconcile'] === 'required', [$decRolled['status'], $decRolled['body'] === $liveDec['body']]);
            $tamper = json_decode($views['R']['bytes']); $tamper->episodes->spec002->activeRun->choices->{'IC-B1'}->operationId = '99999999-0000-4000-8000-000000000001';
            $alter = $ra['R']->put($rb, Bodies::json($tamper), $views['R']['summary']['revision']);
            $again = $ra['S']->choice($rb, Bodies::replayCommand($sBody), $rs['json']['operationId']);
            $second = $ra['S']->choice($rb, Bodies::replayCommand($sBody));
            $r->check('B23', 'Closed path: rewriting R\'s recorded charter is refused; re-sending S\'s original replay key returns its original result; a new replay of the already-retired run is refused',
                $alter['status'] >= 400 && $again['status'] === 200 && ($again['json']['nextRunId'] ?? null) === $rs['json']['nextRunId'] && $second['status'] === 409 && $second['code'] === 'city-conflict', [self::d($alter), self::d($again), self::d($second)]);
            $oldTry = [$ra['R']->put($rb, Bodies::v1('old client on rolled copy'), $views['R']['summary']['revision'], ['replace' => true]), $ra['S']->put($rb, Bodies::v1('old'), $views['S']['summary']['revision']), $ra['P']->put($rb, Bodies::v1('old p'), $views['P']['summary']['revision'])];
            $r->check('B24', 'An old client cannot overwrite the rolled-back copy\'s Iron City slots either', !array_filter($oldTry, fn ($x) => $x['status'] < 400), array_map([self::class, 'd'], $oldTry));
            $r->check('B25', 'The rolled-back copy\'s slots and run/choice history are still identical after all those attempts (only the idempotent re-send ran)', self::summary($rolledDb->connection(), $R->id)['sha'] === $sum5['R']['sha'] && self::summary($rolledDb->connection(), $S->id)['cityRuns'] === $sum5['S']['cityRuns']
                && ($pr = Reconcile::problems($rolledDb->connection())) === [], $pr);
            $tb = json_decode($views['R']['bytes']); $tb->notebook->personalNotes = 'R after rollback';
            $edit = $ra['R']->put($rb, Bodies::json($tb), $views['R']['summary']['revision']);
            $r->check('B26', 'The compatible client can keep playing on the rolled-back copy (R edit commits one revision; Q\'s old client still saves its own v1 slot)', $edit['status'] === 200 && $ra['Q']->put($rb, Bodies::v1('q after rollback'), $views['Q']['summary']['revision'])['status'] === 200, self::d($edit));
            $rb->stop();
        } catch (\Throwable $e) {
            $r->check('ERR', 'Drill completed without an exception', false, get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
        } finally {
            $env->close($keep);
        }
        return $r;
    }
}
