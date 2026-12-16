# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

TOOL = Path(__file__).resolve().parents[2] / 'tools/operations/recovery-case.py'
SPEC = importlib.util.spec_from_file_location('recovery_case', str(TOOL))
case = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(case)


class RecoveryCaseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sandbox = tempfile.TemporaryDirectory(dir=os.path.realpath('/tmp'))
        if sys.platform == 'darwin':
            path = cls.sandbox.name
            probe = subprocess.check_output(['tmutil', 'isexcluded', path])
            if not probe.startswith(b'[Excluded]'):
                subprocess.run(['tmutil', 'addexclusion', path], check=True)

    @classmethod
    def tearDownClass(cls):
        cls.sandbox.cleanup()

    def setUp(self):
        self.umask = os.umask(0o077)
        self.addCleanup(os.umask, self.umask)
        self.temp = tempfile.TemporaryDirectory(dir=self.sandbox.name)
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        for sub in ['issuer','one','two','keys','archive','tickets']:
            (self.root / sub).mkdir(mode=0o700)
        self.private = self.root / 'keys/private.pem'
        self.public = self.root / 'keys/public.pem'
        self.now = 2000000000
        self.ticket = self.root / 'tickets/proof'
        self.archive = self.root / 'archive' / ('nq-game-%d-%s.nqb' % (self.now-4, '1'*24))
        self.archive.write_bytes(b'synthetic original ciphertext identity')
        self.call('init-issuer', 'issuer', self.public, self.private, now=self.now-10*case.DAY)
        for name in ['one', 'two']:
            self.call('init-worker', name, self.public)

    def call(self, action, store, *args, now=None, success=True):
        out, err = io.StringIO(), io.StringIO()
        argv = ['case', action, str(self.root/store)] + [str(arg) for arg in args]
        stamp = self.now if now is None else now
        with mock.patch.object(sys, 'argv', argv), mock.patch.object(case.time, 'time', return_value=stamp), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = case.main()
        self.assertEqual(code, 0 if success else 1, err.getvalue())
        self.assertEqual('', err.getvalue() if success else out.getvalue())
        return json.loads(out.getvalue() if success else err.getvalue())

    def issue(self, **kw):
        return self.call('issue', 'issuer', self.public, self.private, self.archive, self.ticket, **kw)

    def test_copies_and_retries_keep_original_deadline_and_expired_work_is_removed(self):
        first = self.issue()
        self.assertEqual(first, self.issue(now=self.now+10))
        enrolled = self.call('admit','one',self.public,self.ticket)
        copied = self.root/'tickets'/ 'portable'
        copied.write_bytes(self.ticket.read_bytes())
        self.assertEqual(enrolled,self.call('admit','two',self.public,copied,now=self.now+15))
        identity, deadline = first['caseId'], first['deadline']
        self.assertEqual(deadline, self.now+86400)
        for w in ['one','two']:
            folder = self.root/w/identity
            (folder/'private-fixture').write_bytes(b'synthetic')
            self.assertEqual(self.call('check',w,self.public,identity,now=deadline-1)['deadline'],deadline)
            self.assertFalse(self.call('check',w,self.public,identity,now=deadline,success=False)['ok'])
            self.assertEqual(self.call('monitor',w,self.public,now=deadline,success=False)['reason'],'overdue-recovery-work')
            self.assertEqual(self.call('sweep',w,self.public,now=deadline)['expired'],1)
            self.assertFalse(folder.exists())
            self.assertTrue(self.call('monitor',w,self.public,now=deadline)['ok'])
        self.assertFalse(self.issue(now=deadline,success=False)['ok'])

    def test_missing_issuer_or_verifier_state_never_resets_a_case(self):
        first=self.issue()
        self.call('admit','one',self.public,self.ticket)
        state=self.root/'issuer'/case.DATABASE
        state.rename(state.with_suffix('.offline'))
        self.assertFalse(self.issue(success=False)['ok'])
        self.assertFalse(state.exists())
        (self.root/'empty-authority').mkdir(mode=0o700)
        self.assertEqual(self.call('init-issuer','empty-authority',self.public,self.private,success=False)['reason'],
                         'issuer-key-exists')
        new_public, new_private = self.root/'keys/new.pub', self.root/'keys/new.secret'
        self.call('init-issuer','empty-authority',new_public,new_private)
        self.assertEqual(self.call('issue','empty-authority',new_public,new_private,self.archive,self.root/'tickets/no-reset',
                                   success=False)['reason'],'capture-predates-authority')
        self.public.unlink()
        self.assertFalse(self.call('check','one',self.public,first['caseId'],success=False)['ok'])

    def test_authenticated_ticket_and_existing_archive_identity(self):
        self.issue()
        data=json.loads(self.ticket.read_bytes())
        data['body']['issuedAt']+=1
        data['body']['deadline']+=1
        altered=self.root/'tickets/altered'
        altered.write_text(json.dumps(data))
        self.assertFalse(self.call('admit','one',self.public,altered,success=False)['ok'])
        self.archive.write_bytes(b'synthetic replacement')
        self.assertEqual(self.issue(success=False)['reason'],'archive-changed')

    def test_boundary_sweep_refuses_unregistered_or_replaced_directories(self):
        first=self.issue()
        identity=first['caseId']
        self.call('admit','one',self.public,self.ticket)
        directory=self.root/'one'/identity
        directory.rename(self.root/'unmoved')
        directory.mkdir(mode=0o700)
        (directory/'unrelated').write_bytes(b'preserve')
        self.assertEqual(self.call('close','one',self.public,identity,success=False)['reason'],'workspace-replaced')
        self.assertTrue((directory/'unrelated').exists())
        outside=self.root/'two'/'unexpected'
        outside.mkdir(mode=0o700)
        self.assertEqual(self.call('sweep','two',self.public,success=False)['reason'],'unregistered-workspace')
        self.assertTrue(outside.exists())

    def test_signed_start_window_and_early_completion(self):
        limit=int(case.ARCHIVE.fullmatch(self.archive.name).group(1))+9*86400
        self.assertEqual(self.issue(now=limit+1,success=False)['reason'],'archive-age')
        result=self.issue(now=limit)
        self.call('admit','one',self.public,self.ticket,now=limit)
        self.assertTrue(self.call('close','one',self.public,result['caseId'],now=limit)['closed'])
        self.assertFalse(self.call('admit','one',self.public,self.ticket,now=limit,success=False)['ok'])

    def test_in_flight_restore_is_terminated_at_the_case_deadline(self):
        self.archive = self.archive.with_name('nq-game-%d-%s.nqb' % (self.now-2*case.DAY,'a'*24))
        self.archive.write_bytes(b'earlier synthetic point')
        identity = self.issue(now=self.now-case.DAY+1)['caseId']
        self.call('admit','one',self.public,self.ticket)
        folder = self.root/'one'/identity
        out = folder/'output'
        out.mkdir(mode=0o700)
        configuration = self.root/'tickets/jobs.json'
        configuration.write_text(json.dumps({'restoreDir':str(out),'archiveDir':str(self.archive.parent)}))
        release = self.root/'mock-command'
        script = release/'private/server/bin/restore.php'
        script.parent.mkdir(parents=True)
        script.write_text('import time, pathlib\ntime.sleep(5)\npathlib.Path("completed").touch()\n')
        with mock.patch.dict(os.environ, {'NQ_DOCUMENT_ROOTS_JSON':'[]'}):
            denied = self.call('restore','one',self.public,identity,sys.executable,release,configuration,
                               'disaster','mock.sqlite',success=False)
        self.assertEqual(denied['reason'],'case-expired-or-clock-invalid')
        self.assertFalse((folder/'completed').exists())

    def test_private_escrow_audit_alerts_on_ineligible_copies_and_reused_keys(self):
        self.assertEqual(self.call('audit-escrow','archive','game')['archives'],1)
        self.assertEqual(self.call('audit-escrow','archive','game',now=self.now+86401,success=False)['reason'],'escrow-capture-stale')
        self.assertEqual(self.call('audit-escrow','archive','game',now=self.now+8*86400,success=False)['reason'],'escrow-reclamation-overdue')
        safe=self.root/'escrow-keys'
        safe.mkdir(mode=0o700)
        (safe/'game').write_bytes(os.urandom(32))
        (safe/'ledger').write_bytes((safe/'game').read_bytes())
        self.assertFalse(self.call('audit-escrow','escrow-keys','keys',success=False)['ok'])
        (safe/'ledger').write_bytes(os.urandom(32))
        self.assertEqual(self.call('audit-escrow','escrow-keys','keys')['keys'],2)


if __name__ == '__main__':
    unittest.main()
