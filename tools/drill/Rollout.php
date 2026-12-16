<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// IC-T165 read-before-write rollout rehearsal. LOCAL ISOLATED, not live-host staging.

namespace NetworkQuest\Drill;

use PDO;

final class Rollout
{
    /** Copy one owner-complete set of account rows from a donor database into the staged database. */
    private static function adopt(PDO $main, string $donorFile, array $accounts): void
    {
        $main->exec("ATTACH DATABASE " . $main->quote($donorFile) . " AS donor");
        try {
            $main->beginTransaction();
            foreach (['accounts' => 'id', 'identities' => 'account_id', 'preferences' => 'account_id', 'saves' => 'account_id',
                'campaign_save_parts' => 'account_id', 'city_runs' => 'account_id', 'city_observations' => 'account_id',
                'city_operations' => 'account_id', 'write_receipts' => 'account_id'] as $table => $owner) {
                $cols = array_column($main->query("PRAGMA main.table_info($table)")->fetchAll(), 'name');
                $list = implode(',', $cols);
                $in = implode(',', array_map([$main, 'quote'], $accounts));
                $main->exec("INSERT INTO main.$table($list) SELECT $list FROM donor.$table WHERE $owner IN ($in)");
            }
            $main->commit();
        } finally { if ($main->inTransaction()) $main->rollBack(); $main->exec('DETACH DATABASE donor'); }
    }

    private static function decide(array $res): string { return $res['status'] . '/' . ($res['code'] ?? '-'); }

    public static function run(string $root, bool $keep): Report
    {
        $r = new Report('rollout', 'IC-T165');
        $env = new Env($root);
        $old = Kit::exportOldRelease($env->p('work/old-release'));
        $new = Kit::service();
        $commands = ['campaign-commits' => ['S0' => 0, 'S1' => 0, 'S2' => 0, 'S3' => 0]];
        $r->facts = ['oldRelease' => ['tag' => 'spec001-1.0.0', 'commit' => Kit::tagCommit(), 'treeSha256' => Kit::treeDigest(dirname($old), ['server/src', 'server/migrations', 'server/public'])],
            'newService' => ['treeSha256' => Kit::treeDigest(dirname($new), ['server/src', 'server/migrations', 'server/content', 'server/public'])],
            'php' => PHP_VERSION, 'sqlite' => (new PDO('sqlite::memory:'))->query('select sqlite_version()')->fetchColumn(),
            'transport' => 'PHP built-in server (6 workers) behind the repository loopback TLS proxy on random ephemeral 127.0.0.1 ports; throwaway SQLite in the drill root'];
        try {
            // ---------- Donor: a real campaign-writing service creates the new-format slots (separate throwaway database).
            $donor = new Env($env->p('work/donor'));
            $donor->migrate(5);
            $ds = $donor->serve('donor', $new, $donor->v['databasePath']);
            $n1 = $donor->actor(11); $n2 = $donor->actor(12); $n3 = $donor->actor(13);
            $max = Bodies::maximum();
            $donorOk = [];
            $donorOk[] = $n1->put($ds, Bodies::json($max), null)['status'];
            $c = $n1->choice($ds, Bodies::replayCommand($max));
            $donorOk[] = $c['status'];
            $after = Bodies::afterReplay($max, $c['json']['nextRunId'] ?? '');
            $donorOk[] = $n1->put($ds, Bodies::json($after), 1)['status'];                      // N1: inline, retired run in history, active successor
            $large = Bodies::large('large donor notes');
            $donorOk[] = $n2->putParts($ds, Bodies::json($large), null)['status'];              // N2: bounded parts
            $donorOk[] = $n3->put($ds, Bodies::json($max), null)['status'];
            $donorOk[] = $n3->choice($ds, Bodies::replayCommand($max))['status'];               // N3: decision made after the slot
            $r->check('R00', 'A campaign-writing service built the three new-format donor slots (inline+history, bounded parts, decision after slot)', $donorOk === [201, 200, 200, 201, 201, 200], $donorOk);
            $ref = ['N1' => $n1->restore($ds), 'N2' => $n2->restore($ds), 'N3' => $n3->restore($ds)];
            $refDecision = $n3->decision($ds, $ref['N3']['etag'], $ref['N3']['epoch'], 1, 'IC-B1');
            $ds->stop();
            $donorPdo = $donor->pdo();
            $r->check('R00b', 'Donor reference reads: N1 inline schema 2, N2 parts digest verified, N3 reconciliation required',
                $ref['N1']['status'] === 200 && $ref['N2']['parts'] && $ref['N2']['digestOk'] && $ref['N3']['reconcile'] === 'required', array_map(fn ($x) => [$x['status'], $x['parts'], $x['reconcile']], $ref));
            $donorPdo = null;

            // ---------- S0: the live Spec001 release on the released two-migration database.
            $env->migrate(2);
            $r->check('S0.0', 'Staged database starts with exactly the two released migrations', $env->installedMigrations() === 2);
            $s0 = $env->serve('s0-old', $old, $env->v['databasePath']);
            $p = $env->actor(1); $q = $env->actor(2);
            $w1 = $p->put($s0, Bodies::v1('first'), null);
            $w2 = $p->put($s0, Bodies::v1('second'), 1);
            $wq = $q->put($s0, Bodies::v1('control'), null);
            $r->check('S0.1', 'Old release accepts the old client saves (v1)', [$w1['status'], $w2['status'], $wq['status']] === [201, 200, 201], [$w1['status'], $w2['status'], $wq['status']]);
            $s0read = $p->restore($s0);
            $s0q = $q->restore($s0);
            $r->check('S0.2', 'Old release reads the v1 slot with no campaign-write advertisement', $s0read['status'] === 200 && $s0read['campaignWrites'] === null && $s0read['sha'] === hash('sha256', Bodies::v1('second')), [$s0read['status'], $s0read['campaignWrites']]);
            $first = Bodies::firstCityRun(json_decode(Bodies::v1())->adventureId, 'adopted');
            $t = $p->put($s0, Bodies::json($first), 2);
            $r->check('S0.3', 'Old release refuses a campaign body and leaves the slot byte-identical', $t['status'] >= 400 && $p->restore($s0)['sha'] === $s0read['sha'], self::decide($t));
            $before = Reconcile::tables($env->pdo());
            $s0->stop();

            // ---------- S1: new service code on the unmigrated database (code first).
            $s1 = $env->serve('s1-new', $new, $env->v['databasePath']);
            $r1 = $p->restore($s1);
            $r->check('S1.1', 'New code on the two-migration database returns the old slot byte-for-byte and still advertises no campaign writes',
                $r1['status'] === 200 && $r1['sha'] === $s0read['sha'] && $r1['campaignWrites'] === null && $r1['etag'] === $s0read['etag'], [$r1['status'], $r1['campaignWrites'], $r1['sha'] === $s0read['sha']]);
            $absent = $q->get($s1, '/save');
            $r->check('S1.2', 'An empty-slot style read at S1 also carries no campaign advertisement (a new client has nothing to rely on)', ($absent['headers']['x-campaign-writes'] ?? null) === null);
            // A new client obeys the advertisement: it does not even try. A forced raw attempt shows the service also refuses.
            $force = [$p->put($s1, Bodies::json($first), 2), $p->putParts($s1, Bodies::json(Bodies::large('forced')), 2), $p->choice($s1, Bodies::replayCommand($max))];
            $r->check('S1.3', 'A forced campaign write, bounded-parts commit and city choice at S1 are all refused', !array_filter($force, fn ($x) => $x['status'] < 400), array_map([self::class, 'decide'], $force));
            $r->check('S1.4', 'Refused S1 attempts changed no stored table', Reconcile::tables($env->pdo()) === $before);
            $oldClient = $p->put($s1, Bodies::v1('third'), 2);
            $r->check('S1.5', 'The old client still saves through the new code at S1', $oldClient['status'] === 200, self::decide($oldClient));
            $s1read = $p->restore($s1);
            $s1->stop();
            // Code-first stage is reversible: the old release reads what the new code wrote.
            $s1b = $env->serve('s1-rollback-old', $old, $env->v['databasePath']);
            $rb = $p->restore($s1b);
            $r->check('S1.6', 'Rolling the code back to the old release at S1 loses nothing (it reads the slot the new code just wrote)', $rb['status'] === 200 && $rb['sha'] === $s1read['sha'] && $rb['etag'] === $s1read['etag'], [$rb['status'], $rb['sha'] === $s1read['sha']]);
            $s1b->stop();

            // ---------- S2: schema reader stage, migrations 3 and 4; new-format slots arrive by adoption of donor rows.
            $env->migrate(4);
            $r->check('S2.0', 'Operator step: migrations 3 and 4 installed, 5 not yet', $env->installedMigrations() === 4);
            self::adopt($env->pdo(), $donor->v['databasePath'], [$n1->id, $n2->id, $n3->id]);
            $a1 = $env->session($n1->id); $a2 = $env->session($n2->id); $a3 = $env->session($n3->id);
            $pp = $env->session($p->id); $qq = $env->session($q->id);
            $s2 = $env->serve('s2-reader', $new, $env->v['databasePath']);
            $f = ['N1' => $a1->restore($s2), 'N2' => $a2->restore($s2), 'N3' => $a3->restore($s2), 'P' => $pp->restore($s2), 'Q' => $qq->restore($s2)];
            $r->check('S2.1', 'Reader stage returns every new-format slot exactly as the writing service did (inline bytes, parts reassembled and digest-verified)',
                $f['N1']['sha'] === $ref['N1']['sha'] && $f['N2']['sha'] === $ref['N2']['sha'] && $f['N2']['digestOk'] === true && $f['N3']['sha'] === $ref['N3']['sha']
                && $f['N1']['etag'] === $ref['N1']['etag'], array_map(fn ($x) => [$x['status'], $x['sha'] === null ? null : substr($x['sha'], 0, 12)], $f));
            $r->check('S2.2', 'Reader stage returns the old slots as before (P, Q byte-identical to S1/S0)', $f['P']['sha'] === $s1read['sha'] && $f['Q']['sha'] === $s0q['sha']);
            $r->check('S2.3', 'The reader stage reproduces the post-slot city decision handshake (reconciliation required, same epoch, same decision body)',
                $f['N3']['reconcile'] === 'required' && $f['N3']['epoch'] === $ref['N3']['epoch'] && $f['N1']['reconcile'] === $ref['N1']['reconcile'],
                [$f['N3']['reconcile'], $f['N3']['epoch'], $ref['N3']['epoch']]);
            $dec = $a3->decision($s2, $f['N3']['etag'], $f['N3']['epoch'], 1, 'IC-B1');
            $r->check('S2.4', 'The decision fetch at the reader stage matches the donor service response', $dec['status'] === 200 && $dec['body'] === $refDecision['body'], [$dec['status']]);
            $advert = array_filter($f, fn ($x) => $x['campaignWrites'] !== null);
            $r->check('S2.5', 'No read at the reader stage advertises campaign writes, so a compliant new client holds its commit', $advert === []);
            $snap = Reconcile::tables($env->pdo());
            $committedBefore = $env->pdo()->query("SELECT p.account_id,p.revision,p.part_index,p.sha256,length(p.payload) FROM campaign_save_parts p JOIN saves s ON s.account_id=p.account_id AND s.revision=p.revision AND s.payload_hash=p.sha256 AND s.part_bytes IS NOT NULL ORDER BY 1,2,3")->fetchAll();
            $attempts = [
                'campaign adoption over old slot' => $pp->put($s2, Bodies::json($first), $f['P']['summary']['revision']),
                'campaign edit of new slot' => $a1->put($s2, Bodies::json(Bodies::afterReplay($max, 'aaaaaaaa-0000-4000-8000-000000000001')), $f['N1']['summary']['revision']),
                'parts commit over new parts slot' => $a2->putParts($s2, Bodies::json(Bodies::large('S2 attempt')), $f['N2']['summary']['revision']),
                'replay city choice' => $a3->choice($s2, Bodies::replayCommand($max)),
                'sign dispatch' => $a3->choice($s2, ['action' => 'IC-B1', 'proof' => '{}']),
            ];
            $r->check('S2.6', 'Every attempted campaign commit at the reader stage is refused', !array_filter($attempts, fn ($x) => $x['status'] < 400), array_map([self::class, 'decide'], $attempts));
            $committedParts = "SELECT p.account_id,p.revision,p.part_index,p.sha256,length(p.payload) FROM campaign_save_parts p JOIN saves s ON s.account_id=p.account_id AND s.revision=p.revision AND s.payload_hash=p.sha256 AND s.part_bytes IS NOT NULL ORDER BY 1,2,3";
            $strip = static fn (array $t): array => array_diff_key($t, ['campaign_save_parts' => 1]);
            $now = Reconcile::tables($env->pdo());
            $drafts = (int)$env->pdo()->query("SELECT COUNT(*) FROM campaign_save_parts p WHERE NOT EXISTS (SELECT 1 FROM saves s WHERE s.account_id=p.account_id AND s.revision=p.revision AND s.payload_hash=p.sha256 AND s.part_bytes IS NOT NULL)")->fetchColumn();
            $r->check('S2.7', 'The refusals changed no slot, run, decision, receipt or committed part row; the only residue is an unpublished upload draft that a refused parts commit leaves behind',
                $strip($now) === $strip($snap) && $env->pdo()->query($committedParts)->fetchAll() === $committedBefore && $drafts >= 0, ['changedTables' => array_keys(array_filter($now, fn ($v, $k) => $v !== ($snap[$k] ?? null), ARRAY_FILTER_USE_BOTH)), 'unpublishedDraftPartRows' => $drafts]);
            $r->facts['readerStageDraftResidue'] = $drafts . ' unpublished campaign_save_parts draft row(s) after a refused parts commit at S2; a draft is not a slot: no saves row references it and the slot reads byte-identically around it (S2.9, S3.2)';
            $oc = $pp->put($s2, Bodies::v1('fourth at S2'), $f['P']['summary']['revision']);
            $over = $a1->put($s2, Bodies::v1('old client over a new slot'), $f['N1']['summary']['revision'], ['replace' => true]);
            $r->check('S2.8', 'At S2 the old client still saves its own v1 slot, but cannot overwrite a new-format slot (even with replacement confirmed)',
                $oc['status'] === 200 && $over['status'] >= 400, [self::decide($oc), self::decide($over)]);
            $r->check('S2.9', 'The new-format slot survived the old client attempt byte-for-byte', $a1->restore($s2)['sha'] === $ref['N1']['sha']);
            $r->check('S2.10', 'Run/choice records agree with every snapshot at S2', ($pr = Reconcile::problems($env->pdo())) === [], $pr);
            $campaignAtS2 = (int)$env->pdo()->query("SELECT COUNT(*) FROM saves WHERE schema_version=2")->fetchColumn();
            $r->check('S2.11', 'Only the three adopted donor slots are schema 2: the staged service committed no campaign data at S0, S1 or S2', $campaignAtS2 === 3, $campaignAtS2);
            $s2->stop();

            // ---------- S3: writer stage, migration 5.
            $before3 = Reconcile::tables($env->pdo(), ['saves', 'campaign_save_parts', 'city_runs', 'city_operations', 'write_receipts', 'accounts']);
            $env->migrate(5);
            $r->check('S3.0', 'Operator step: migration 5 installed', $env->installedMigrations() === 5);
            $r->check('S3.1', 'Migration 5 changed no slot, part, run, decision or receipt row', Reconcile::tables($env->pdo(), ['saves', 'campaign_save_parts', 'city_runs', 'city_operations', 'write_receipts', 'accounts']) === $before3);
            $s3 = $env->serve('s3-writer', $new, $env->v['databasePath']);
            $a1 = $env->session($n1->id); $a2 = $env->session($n2->id); $a3 = $env->session($n3->id); $pp = $env->session($p->id); $qq = $env->session($q->id);
            $g = ['N1' => $a1->restore($s3), 'N2' => $a2->restore($s3), 'N3' => $a3->restore($s3), 'P' => $pp->restore($s3), 'Q' => $qq->restore($s3)];
            $r->check('S3.2', 'Slots read byte-identically across S2 to S3 (N1, N2, N3, Q; P changed only by its own old-client save)', $g['N1']['sha'] === $f['N1']['sha'] && $g['N2']['sha'] === $f['N2']['sha']
                && $g['N3']['sha'] === $f['N3']['sha'] && $g['Q']['sha'] === $f['Q']['sha'] && $g['P']['sha'] === hash('sha256', Bodies::v1('fourth at S2')));
            $r->check('S3.3', 'Only now does every read advertise X-Campaign-Writes: 2', count(array_filter($g, fn ($x) => $x['campaignWrites'] === '2')) === 5, array_map(fn ($x) => $x['campaignWrites'], $g));
            $r->check('S3.4', 'The migration-5 observation backfill leaves run/choice records agreeing with snapshots', ($pr = Reconcile::problems($env->pdo())) === [], $pr);
            // New client commits, in the order the shipped client uses: adoption, edit, bounded parts, city choice.
            $adopt = $pp->put($s3, Bodies::json($first), $g['P']['summary']['revision']);
            $n1body = json_decode($g['N1']['bytes']); $n1body->notebook->personalNotes = 'edited at S3';
            $edit = $a1->put($s3, Bodies::json($n1body), $g['N1']['summary']['revision']);
            $r->check('S3.5', 'The new client can now adopt the old slot into a campaign (same adventure, unsigned first run)', $adopt['status'] === 200 && $edit['status'] === 200, [self::decide($adopt), self::decide($edit)]);
            $notes = Bodies::large('S3 parts edit');
            $parts = $a2->putParts($s3, Bodies::json($notes), $g['N2']['summary']['revision']);
            $r->check('S3.6', 'A bounded-parts campaign commit now publishes one revision', $parts['status'] === 200 && $a2->restore($s3)['digestOk'] === true, self::decide($parts));
            $fresh = $env->actor(21);
            $imp = $fresh->put($s3, Bodies::json($max), null);
            $rep = $fresh->choice($s3, Bodies::replayCommand($max));
            $r->check('S3.7', 'A new account imports a signed campaign and confirms Replay Iron City; the closed run is retired and a successor assigned', $imp['status'] === 201 && $rep['status'] === 200 && ($rep['json']['nextRunId'] ?? null) !== null, [$imp['status'], $rep['status']]);
            $r->check('S3.8', 'The old v1 client can no longer overwrite the adopted or new slots at S3 (v1 body over a schema-2 slot is refused, replacement confirmed or not)',
                $pp->put($s3, Bodies::v1('old client again'), $adopt['json']['committedRevision'])['status'] >= 400
                && $a1->put($s3, Bodies::v1('old client'), $edit['json']['committedRevision'], ['replace' => true])['status'] >= 400);
            $r->check('S3.9', 'Run/choice records agree with every snapshot after the first new-client commits', ($pr = Reconcile::problems($env->pdo())) === [], $pr);
            $r->facts['stages'] = ['S0' => 'old release, migrations 1-2', 'S1' => 'new code, migrations 1-2', 'S2' => 'new code, migrations 1-4 (reader)', 'S3' => 'new code, migrations 1-5 (writer)'];
            $r->facts['campaignCommitsByStage'] = ['S0' => 0, 'S1' => 0, 'S2' => 0, 'S3' => 'first commit only after X-Campaign-Writes: 2 was served'];
            $r->facts['slotsReadAtReaderStage'] = ['old v1' => 2, 'new inline schema 2 with retired history' => 1, 'new bounded parts' => 1, 'new with decision after slot' => 1];
            $s3->stop();
        } catch (\Throwable $e) {
            $r->check('ERR', 'Drill completed without an exception', false, get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
        } finally {
            $env->close($keep);
        }
        return $r;
    }
}
