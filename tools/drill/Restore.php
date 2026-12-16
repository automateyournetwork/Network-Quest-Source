<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// IC-T167 backup restore and deletion replay drill. LOCAL ISOLATED, not live-host staging.

namespace NetworkQuest\Drill;

use NetworkQuest\Database;
use PDO;

final class Restore
{
    private static function owned(PDO $db, string $id): array
    {
        $n = [];
        foreach (['accounts' => 'id', 'identities' => 'account_id', 'preferences' => 'account_id', 'saves' => 'account_id', 'write_receipts' => 'account_id',
            'campaign_save_parts' => 'account_id', 'city_runs' => 'account_id', 'city_observations' => 'account_id', 'city_operations' => 'account_id', 'sessions' => 'account_id'] as $t => $col) {
            $q = $db->prepare("SELECT COUNT(*) FROM $t WHERE $col=?");
            $q->execute([$id]);
            $n[$t] = (int)$q->fetchColumn();
        }
        return $n;
    }

    private static function ledgerFingerprint(string $file): string
    {
        $db = Reconcile::open($file);
        $out = [];
        foreach (['deletion_markers', 'deletion_receipts', 'spent_receipts', 'retention_policy'] as $t) {
            $cols = implode(',', array_column($db->query("PRAGMA table_info($t)")->fetchAll(), 'name'));
            $out[$t] = $db->query("SELECT * FROM $t ORDER BY $cols")->fetchAll();
        }
        return hash('sha256', json_encode($out));
    }

    public static function run(string $root, bool $keep): Report
    {
        $r = new Report('restore', 'IC-T167');
        $env = new Env($root);
        $new = Kit::service();
        $r->facts = ['php' => PHP_VERSION, 'service' => (getenv('NQ_DRILL_PACKAGE') ? 'the extracted release archive private service' : 'current working-tree server') . ' with migrations 1-5',
            'transport' => 'PHP built-in server behind the repository loopback TLS proxy on random ephemeral 127.0.0.1 ports',
            'tools' => 'server/bin/backup.php and server/bin/restore.php run unmodified in child processes against throwaway stores'];
        try {
            $env->migrate(5);
            $live = $env->serve('live', $new, $env->v['databasePath']);
            $db = $env->pdo();
            $max = Bodies::maximum();
            $A = $env->actor(1); $B = $env->actor(2); $C = $env->actor(3); $D = $env->actor(4, 'github'); $E = $env->actor(5); $F = $env->actor(6);
            $ids = ['A' => $A->id, 'B' => $B->id, 'C' => $C->id, 'D' => $D->id, 'E' => $E->id, 'F' => $F->id];
            $built = [];
            // A: bounded-parts campaign, one closed run, active successor, then a draft upload nobody committed.
            $largeA = Bodies::large('Owner A notes');
            $built[] = $A->putParts($live, Bodies::json($largeA), null)['status'];
            $ra = $A->choice($live, Bodies::replayCommand($largeA));
            $built[] = $ra['status'];
            $afterA = Bodies::afterReplay($largeA, $ra['json']['nextRunId']);
            $built[] = $A->putParts($live, Bodies::json($afterA), 1)['status'];
            // B: inline campaign whose Replay decision was made after the slot was saved.
            $bBody = Bodies::maximum(); $bBody->notebook->personalNotes = 'Owner B notes';
            $built[] = $B->put($live, Bodies::json($bBody), null)['status'];
            $rb = $B->choice($live, Bodies::replayCommand($bBody));
            $built[] = $rb['status'];
            // C: old Underworld slot only.
            $built[] = $C->put($live, Bodies::v1('C one'), null)['status'];
            $built[] = $C->put($live, Bodies::v1('C two'), 1)['status'];
            // D and E: same adventure and run identifiers as A and B, to prove ownership scoping.
            $dBody = Bodies::maximum(); $dBody->notebook->personalNotes = 'Owner D notes';
            $built[] = $D->put($live, Bodies::json($dBody), null)['status'];
            $eBody = Bodies::maximum(); $eBody->notebook->personalNotes = 'Owner E notes';
            $built[] = $E->put($live, Bodies::json($eBody), null)['status'];
            $re = $E->choice($live, Bodies::replayCommand($eBody));
            $built[] = $re['status'];
            $built[] = $E->put($live, Bodies::json(Bodies::afterReplay($eBody, $re['json']['nextRunId'])), 1)['status'];
            // F: small campaign, independent adventure.
            $built[] = $F->put($live, Bodies::json(Bodies::minimum()), null)['status'];
            // A stranded upload draft (first part staged, never committed).
            $draftBody = Bodies::json(Bodies::large('draft never committed'));
            $dr = $live->request('PUT', '/save/part', ['Origin' => $live->origin] + $A->fields(['If-Match' => '"save-2"', 'X-Save-Part' => '0', 'X-Save-Bytes' => (string)strlen($draftBody), 'X-Save-Sha256' => hash('sha256', $draftBody)]),
                '{"data":"' . base64_encode(substr($draftBody, 0, 192000)) . '"}');
            $built[] = $dr['status'];
            $r->check('D00', 'Six owners built through the real service: parts+history (A), decision after slot (B), v1 (C), same adventure and run ids for A,B,D,E, small campaign (F), plus an uncommitted upload draft',
                $built === [201, 200, 200, 201, 200, 201, 200, 201, 201, 200, 200, 201, 204], $built);
            $draftsLive = (int)$db->query("SELECT COUNT(*) FROM campaign_save_parts p WHERE NOT EXISTS (SELECT 1 FROM saves s WHERE s.account_id=p.account_id AND s.revision=p.revision AND s.payload_hash=p.sha256 AND s.part_bytes IS NOT NULL)")->fetchColumn();
            $r->check('D00b', 'Live database holds the unpublished draft and no run/choice defect', $draftsLive === 1 && ($pr = Reconcile::problems($db)) === [], ['drafts' => $draftsLive, 'problems' => $pr ?? null]);
            $sameIdentity = [(string)$db->query("SELECT COUNT(DISTINCT run_id) FROM city_runs WHERE generation=1")->fetchColumn(), (string)$db->query("SELECT COUNT(*) FROM city_runs WHERE generation=1")->fetchColumn()];
            $r->check('D00c', 'Several owners really do share adventure and first-run identifiers (so ownership, not uniqueness, is what separates them)', (int)$sameIdentity[0] < (int)$sameIdentity[1], $sameIdentity);

            $cap = [];
            foreach (['A' => $A, 'B' => $B, 'C' => $C, 'D' => $D, 'E' => $E, 'F' => $F] as $k => $actor) $cap[$k] = $actor->restore($live);
            $x0 = $env->cli('game'); $x0l = $env->cli('ledger');
            $r->check('X0', 'Encrypted game and ledger backups of the full state complete and self-verify (the tool validates run/choice records against snapshots before sealing)', $x0['exit'] === 0 && $x0l['exit'] === 0, [$x0['exit'], $x0l['exit']]);
            $x0name = $x0['out']['archive'];

            // ---- After the backup: more progress, one HTTP deletion, one deletion intent with the live delete not yet done.
            $afterB = Bodies::afterReplay($bBody, $rb['json']['nextRunId']);
            $post = [];
            $post[] = $B->put($live, Bodies::json($afterB), 1)['status'];
            $laterA = Bodies::afterReplay(Bodies::large('Owner A later notes'), $ra['json']['nextRunId']);
            $post[] = $A->putParts($live, Bodies::json($laterA), 2)['status'];
            $fb = Bodies::minimum(); $fb->notebook->personalNotes = 'F later';
            $post[] = $F->put($live, Bodies::json($fb), 1)['status'];
            $tokE = Actor::token(); $tokD = Actor::token();
            $del = $E->deleteAccount($live, $db, $tokE);
            $post[] = $del['status'];
            $stE = Actor::status($live, $tokE);
            $r->check('D01', 'Post-backup progress committed (B decision saved, A edit, F edit) and owner E deleted its account over HTTP; the receipt reads completed', $post === [200, 200, 200, 204] && ($stE['json']['state'] ?? '') === 'completed', [$post, $stE['json']]);
            $afterRead = []; foreach (['A' => $A, 'B' => $B, 'C' => $C, 'F' => $F] as $k => $actor) $afterRead[$k] = $actor->restore($live);
            $live->stop();
            // Deletion intent made durable, process stops before the game commit.
            $env->ledger->exclusive(fn () => $env->ledger->accept($D->id, hash('sha256', $tokD), time()));
            $liveHasD = self::owned($db, $D->id);
            $liveNoE = self::owned($db, $E->id);
            $r->check('D02', 'Live store: E is gone (all ten tables) and D still holds its rows while only its ledger marker is pending', array_sum($liveNoE) === 0 && $liveHasD['saves'] === 1 && $liveHasD['city_runs'] >= 2, ['E' => array_sum($liveNoE), 'D' => $liveHasD]);
            $markers = $env->ledger->exclusive(fn () => $env->ledger->markers());
            $r->check('D03', 'Ledger has exactly two operation-specific markers: E completed, D pending', count($markers) === 2 && array_column($markers, 'completedAt', 'accountId')[$E->id] !== null && array_column($markers, 'completedAt', 'accountId')[$D->id] === null, array_map(fn ($m) => [substr($m['accountId'], -4), $m['completedAt'] !== null], $markers));
            $x1 = $env->cli('game'); $x1l = $env->cli('ledger');
            $r->check('X1', 'A second backup taken while the deletion of D is pending also seals', $x1['exit'] === 0 && $x1l['exit'] === 0, [$x1['exit'], $x1l['exit']]);
            $ledgerBefore = self::ledgerFingerprint($env->v['ledgerFile']);
            $liveBeforeTables = Reconcile::tables($db);

            // ---- Restore point X0 (older than E's deletion and D's intent).
            $r0 = $env->p('isolated/r0.sqlite');
            $c0 = $env->cli('disaster', [$x0name, $r0]);
            $r->check('RS0', 'Isolated disaster restore of the older backup X0 succeeds', $c0['exit'] === 0 && is_file($r0), $c0);
            $rdb = Reconcile::open($r0);
            $r->check('RS1', 'Restored X0: run/choice records, snapshots, parts and receipts reconcile under an independent reading', ($pr = Reconcile::problems($rdb)) === [], $pr);
            $gone = ['D' => self::owned($rdb, $D->id), 'E' => self::owned($rdb, $E->id)];
            $r->check('RS2', 'Deletion replay removed owners D (pending) and E (completed) from X0 across every owned table, though both were present when X0 was taken', array_sum($gone['D']) === 0 && array_sum($gone['E']) === 0 && $cap['D']['status'] === 200 && $cap['E']['status'] === 200, $gone);
            $kept = [];
            foreach (['A', 'B', 'C', 'F'] as $k) $kept[$k] = self::owned($rdb, $ids[$k])['saves'];
            $r->check('RS3', 'Operation-specific replay: other owners that share the adventure and run ids (A, B) and unrelated owners (C, F) are untouched', $kept === ['A' => 1, 'B' => 1, 'C' => 1, 'F' => 1]
                && (int)$rdb->query("SELECT COUNT(*) FROM city_runs WHERE account_id IN ('" . $A->id . "','" . $B->id . "')")->fetchColumn() >= 4, $kept);
            $sx = fn (string $id, int $rev) => $rdb->query("SELECT revision,payload_hash,city_epoch,part_bytes FROM saves WHERE account_id='$id'")->fetch();
            $same = [];
            foreach (['A', 'B', 'C', 'F'] as $k) { $row = $sx($ids[$k], 0); $same[$k] = [$row['revision'] === $cap[$k]['summary']['revision'], $row['payload_hash'] === $cap[$k]['sha']]; }
            $r->check('RS4', 'Restored slots equal the revision and byte hash each owner had when X0 was taken (including the parts slot A and the pre-decision slot B)', !in_array(false, array_merge(...array_values($same)), true), $same);
            $r->check('RS5', 'The uncommitted upload draft is not in the restored store; the published parts revision is complete', (int)$rdb->query("SELECT COUNT(*) FROM campaign_save_parts p WHERE NOT EXISTS (SELECT 1 FROM saves s WHERE s.account_id=p.account_id AND s.revision=p.revision AND s.payload_hash=p.sha256 AND s.part_bytes IS NOT NULL)")->fetchColumn() === 0);
            $bq = $rdb->prepare("SELECT s.city_epoch, (SELECT COALESCE(MAX(generation)-1,0)+COUNT(dispatch)+COUNT(verdict) FROM city_runs WHERE account_id=s.account_id AND adventure_id=s.adventure_id) AS live FROM saves s WHERE account_id=?");
            $bq->execute([$B->id]); $bepoch = $bq->fetch(); $bq->closeCursor(); $bq = null;
            $r->check('RS6', 'B\'s decision made after its slot is retained in the run records and the slot keeps the older epoch, so a compatible client still sees "reconciliation required"', $bepoch['live'] > $bepoch['city_epoch'], $bepoch);
            $r->check('RS7', 'Sessions and pending authentication were not revived by restore', (int)$rdb->query('SELECT COUNT(*) FROM sessions')->fetchColumn() === 0);
            $r->check('RS8', 'Restoring never wrote the ledger (markers, receipts and spent hashes byte-identical afterwards); D is still pending', self::ledgerFingerprint($env->v['ledgerFile']) === $ledgerBefore
                && $env->ledger->exclusive(fn () => array_column($env->ledger->markers(), 'completedAt', 'accountId'))[$D->id] === null);
            $r->check('RS9', 'The live store was not touched by the isolated restore', Reconcile::tables($db) === $liveBeforeTables);
            $c0b = $env->cli('disaster', [$x0name, $env->p('isolated/r0b.sqlite')]);
            $r->check('RS10', 'Replaying the same restore twice yields the same data (idempotent)', $c0b['exit'] === 0 && Reconcile::tables(Reconcile::open($env->p('isolated/r0b.sqlite'))) === Reconcile::tables($rdb));
            $dup = $env->cli('disaster', [$x0name, $r0]);
            $r->check('RS11', 'A restore refuses to overwrite an existing destination', $dup['exit'] === 1 && $dup['err']['reason'] === 'operational-check-failed');

            // ---- Restore point X1 (newer; includes post-backup progress; D deletion pending inside it).
            $r1 = $env->p('isolated/r1.sqlite');
            $c1 = $env->cli('disaster', [$x1['out']['archive'], $r1]);
            $r1db = Reconcile::open($r1);
            $r->check('RS12', 'Restoring the newer backup X1 reconciles, removes only D (E was already absent from X1) and keeps all post-backup progress', $c1['exit'] === 0 && Reconcile::problems($r1db) === []
                && array_sum(self::owned($r1db, $D->id)) === 0 && array_sum(self::owned($r1db, $E->id)) === 0 && self::owned($r1db, $B->id)['saves'] === 1, $c1['exit']);
            $post = [];
            foreach (['A', 'B', 'C', 'F'] as $k) { $row = $r1db->query("SELECT revision,payload_hash FROM saves WHERE account_id='" . $ids[$k] . "'")->fetch(); $post[$k] = $row['revision'] === $afterRead[$k]['summary']['revision'] && $row['payload_hash'] === $afterRead[$k]['sha']; }
            $r->check('RS13', 'X1 slots equal the latest live revisions and hashes', !in_array(false, $post, true), $post);

            // ---- Serve the restored X0 copy with the real service and the live ledger.
            $rdb = $r1db = null;
            $rs = $env->serve('restored', $new, $r0);
            $stD = Actor::status($rs, $tokD); $stE2 = Actor::status($rs, $tokE);
            $r->check('SV1', 'Receipt status survives restore: E completed, D still pending (status never completes or reconciles)', ($stE2['json']['state'] ?? '') === 'completed' && ($stD['json']['state'] ?? '') === 'pending', [$stE2['json']['state'] ?? null, $stD['json']['state'] ?? null]);
            $oldCookie = $A->get($rs);
            $r->check('SV0', 'Cookies minted before the restore are rejected by the restored store', $oldCookie['status'] === 401, $oldCookie['status']);
            $rdbOpen = Database::open($r0, [$env->p('web')]);
            $sa = $env->session($A->id, $rdbOpen); $sb = $env->session($B->id, $rdbOpen); $sc = $env->session($C->id, $rdbOpen); $sf = $env->session($F->id, $rdbOpen);
            $view = ['A' => $sa->restore($rs), 'B' => $sb->restore($rs), 'C' => $sc->restore($rs), 'F' => $sf->restore($rs)];
            $r->check('SV2', 'The service serves every restored slot byte-for-byte as captured (A parts digest-verified)', $view['A']['sha'] === $cap['A']['sha'] && $view['A']['digestOk'] === true && $view['B']['sha'] === $cap['B']['sha']
                && $view['C']['sha'] === $cap['C']['sha'] && $view['F']['sha'] === $cap['F']['sha'], array_map(fn ($x) => $x['status'], $view));
            $dec = $sb->decision($rs, $view['B']['etag'], $view['B']['epoch'], 2, 'IC-B1');
            $r->check('SV3', 'B\'s post-slot decision survives restore: reconciliation is required and the decision fetch returns the retired run, its successor and the recorded signature',
                $view['B']['reconcile'] === 'required' && $dec['status'] === 200 && ($dec['json']['successor'] ?? null) === $rb['json']['nextRunId'] && ($dec['json']['signature'] ?? null) !== null, [$view['B']['reconcile'], $dec['status']]);
            $stD2 = Actor::status($rs, $tokD);
            $r->check('SV4', 'The first ordinary request after the restore replays the ledger (pending D completes); the status now reads completed and D still has no rows', ($stD2['json']['state'] ?? '') === 'completed' && array_sum(self::owned($rdbOpen->connection(), $D->id)) === 0, $stD2['json']['state'] ?? null);
            $reuse = $sf->deleteAccount($rs, $rdbOpen->connection(), $tokE);
            $fAfter = $sf->restore($rs);
            $r->check('SV5', 'Replaying a prior deletion status: E\'s spent receipt cannot be used again by another account (409), and that account keeps its data', $reuse['status'] === 409 && $reuse['code'] === 'deletion-receipt-conflict' && $fAfter['sha'] === $cap['F']['sha'], [$reuse['status'], $reuse['code']]);
            $newTok = Actor::token();
            $fresh = $sf->deleteAccount($rs, $rdbOpen->connection(), $newTok);
            $stF = Actor::status($rs, $newTok);
            $r->check('SV6', 'A genuine new deletion on the restored store is scoped to its own owner and receipt: F is deleted, A, B and C are intact', $fresh['status'] === 204 && ($stF['json']['state'] ?? '') === 'completed'
                && array_sum(self::owned($rdbOpen->connection(), $F->id)) === 0 && self::owned($rdbOpen->connection(), $A->id)['saves'] === 1 && self::owned($rdbOpen->connection(), $B->id)['saves'] === 1 && self::owned($rdbOpen->connection(), $C->id)['saves'] === 1, [$fresh['status'], $stF['json']['state'] ?? null]);
            $rs->stop();
            unset($rdbOpen);

            // ---- Controls: the reconciliation must be able to fail.
            $base = Env::controlCopy($env, $env->p('work/ctl-base'));
            $bb = $base->cli('game');
            $r->check('C0', 'Control: an unmodified copy of the live store backs up (so the failures below are caused by the defects)', $bb['exit'] === 0, $bb['exit']);
            $aId = $A->id; $bId = $B->id; $cId = $C->id; $fId = $F->id;
            $tampers = [
                'C1 active city run removed from A' => "DELETE FROM city_runs WHERE account_id='$aId' AND generation=(SELECT MAX(generation) FROM city_runs WHERE account_id='$aId')",
                'C2 slot epoch inflated for B' => "UPDATE saves SET city_epoch=city_epoch+3 WHERE account_id='$bId'",
                'C3 choice receipt re-pointed at an unknown run' => "UPDATE city_operations SET receipt=json_set(receipt,'$.runId','deadbeef-0000-4000-8000-000000000000') WHERE account_id='$aId'",
                'C4 B\'s run records handed to another owner' => "UPDATE city_runs SET account_id='$cId' WHERE account_id='$bId'",
                'C5 part payload damaged for A' => "UPDATE campaign_save_parts SET payload=CAST(randomblob(length(payload)) AS BLOB) WHERE account_id='$aId' AND part_index=0 AND revision=(SELECT revision FROM saves WHERE account_id='$aId')",
                'C6 slot bound to a different adventure' => "UPDATE saves SET adventure_id='ffffffff-0000-4000-8000-000000000000' WHERE account_id='$fId'",
            ];
            $i = 0; $fails = [];
            foreach ($tampers as $label => $sql) {
                $ctl = Env::controlCopy($env, $env->p('work/ctl-' . ++$i));
                $ctl->pdo()->exec('PRAGMA foreign_keys=OFF');
                $ctl->pdo()->exec($sql);
                $ctl->pdo()->exec('PRAGMA foreign_keys=ON');
                $before = glob($ctl->p('archive/*'));
                $res = $ctl->cli('game');
                $fails[$label] = [$res['exit'], count(glob($ctl->p('archive/*'))) === count($before)];
                $ctl->close(false);
            }
            $r->check('C1-6', 'Each injected run/choice/ownership/part defect makes the backup refuse to seal (no archive is produced), so a defective store cannot become a restore point',
                !array_filter($fails, fn ($f) => $f !== [1, true]), $fails);
            $base->close(false);
            $archive = $env->p('archive/' . $x1['out']['archive']);
            $orig = file_get_contents($archive);
            $flipped = $orig; $flipped[strlen($flipped) - 20] = $flipped[strlen($flipped) - 20] ^ "\x01";
            file_put_contents($archive, $flipped);
            $bad = $env->cli('disaster', [$x1['out']['archive'], $env->p('isolated/tampered.sqlite')]);
            file_put_contents($archive, $orig);
            $r->check('C7', 'A flipped bit in a sealed archive makes the restore refuse and create nothing', $bad['exit'] === 1 && !file_exists($env->p('isolated/tampered.sqlite')));
            $good = $env->cli('disaster', [$x1['out']['archive'], $env->p('isolated/after-tamper.sqlite')]);
            $r->check('C8', 'The restored original archive still restores', $good['exit'] === 0);
            $li = $env->cli('ledger-inspect', [$x1l['out']['archive'], $env->p('isolated/ledger-view.sqlite')]);
            $lv = Reconcile::open($env->p('isolated/ledger-view.sqlite'));
            $r->check('C9', 'The ledger archive taken with D pending records D as pending and E as completed, independent of any game backup', $li['exit'] === 0
                && (int)$lv->query('SELECT COUNT(*) FROM deletion_markers WHERE completed_at IS NULL')->fetchColumn() === 1 && (int)$lv->query('SELECT COUNT(*) FROM deletion_markers WHERE completed_at IS NOT NULL')->fetchColumn() === 1);
        } catch (\Throwable $e) {
            $r->check('ERR', 'Drill completed without an exception', false, get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
        } finally {
            $env->close($keep);
        }
        return $r;
    }
}
