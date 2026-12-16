#!/usr/bin/env python3
"""Private, operator-installed recovery case control. Python 3.6+, OpenSSL and POSIX."""
# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import argparse
import base64
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import sqlite3
import stat
import subprocess
import sys
import tempfile
import time
from urllib.parse import quote

DAY = 86400
MAX_SOURCE_AGE = 9 * DAY
CASE_SECONDS = DAY
ARCHIVE = re.compile(r'nq-game-([0-9]{10})-[0-9a-f]{24}\.nqb\Z')
CASE_ID = re.compile(r'[0-9a-f]{64}\Z')
DATABASE = 'case-control.sqlite'
LOCK = 'case-control.lock'


class Failure(Exception):
    """Fixed operator-facing reason code."""


def check(condition, reason):
    if not condition:
        raise Failure(reason)


def private(path, directory=False):
    stat_result = path.lstat()
    expected = stat.S_IFDIR | 0o700 if directory else stat.S_IFREG | 0o600
    check(path.is_absolute() and path.resolve() == path and stat_result.st_mode == expected
          and stat_result.st_uid == os.geteuid() and (directory or stat_result.st_nlink == 1), 'private-path')
    return stat_result


def excluded_on_mac(path):
    # The Mac is the designated second storage location. Its native backup
    # policy must keep this path excluded even when a new destination is added.
    if sys.platform == 'darwin':
        result = subprocess.run(['/usr/bin/tmutil', 'isexcluded', str(path)], stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, timeout=15)
        check(result.returncode == 0 and result.stdout.startswith(b'[Excluded]'), 'escrow-included-in-backups')


def digest(path):
    private(path)
    checksum = hashlib.sha256()
    with path.open('rb') as data:
        for block in iter(lambda: data.read(65536), b''):
            checksum.update(block)
    return checksum.hexdigest()


def canonical(data):
    return json.dumps(data, separators=(',', ':'), sort_keys=True).encode('ascii')


def openssl(args, data=b''):
    result = subprocess.run(['openssl'] + [str(arg) for arg in args], input=data, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, timeout=15)
    check(result.returncode == 0, 'signature')
    return result.stdout


def validate_body(body):
    check(set(body) == {'archive', 'sha256', 'issuedAt', 'deadline', 'version'} and body['version'] == 1, 'ticket-format')
    match = ARCHIVE.fullmatch(body['archive'])
    check(match and CASE_ID.fullmatch(body['sha256']) and type(body['issuedAt']) is int
          and type(body['deadline']) is int, 'ticket-format')
    captured = int(match.group(1))
    check(captured <= body['issuedAt'] <= captured + MAX_SOURCE_AGE
          and body['deadline'] == body['issuedAt'] + CASE_SECONDS, 'ticket-deadline')
    return hashlib.sha256(body['archive'].encode('ascii')).hexdigest()


def verify_ticket(raw, pubkey):
    check(0 < len(raw) <= 8192, 'ticket-format')
    ticket = json.loads(raw)
    check(set(ticket) == {'body', 'signature'}, 'ticket-format')
    body = ticket['body']
    case_id = validate_body(body)
    signature = base64.b64decode(ticket['signature'], validate=True)
    with tempfile.NamedTemporaryFile() as proof:
        proof.write(signature)
        proof.flush()
        openssl(['dgst', '-sha256', '-verify', pubkey, '-signature', proof.name], canonical(body))
    return case_id, body


def active(body, now):
    check(body['issuedAt'] <= now < body['deadline'], 'case-expired-or-clock-invalid')


def sync_dir(path):
    fd = os.open(str(path), os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write_once(path, data):
    # Link a fully synced temporary into an unused name; never replace an existing file.
    private(path.parent, True)
    with tempfile.NamedTemporaryFile(dir=str(path.parent), delete=False) as temp:
        tmp = Path(temp.name)
        try:
            temp.write(data)
            temp.flush()
            os.fsync(temp.fileno())
            os.link(str(tmp), str(path))
        finally:
            tmp.unlink()
    sync_dir(path.parent)


def connect_existing(path):
    return sqlite3.connect('file:' + quote(str(path)) + '?mode=rw', uri=True, timeout=1)


def init(store, role, pubkey, signing=None):
    private(store, True)
    excluded_on_mac(store)
    check(not any(store.iterdir()), 'store-not-empty')
    if role == 'issuer':
        check(signing is not None and pubkey != signing and store not in signing.parents
              and store not in pubkey.parents, 'issuer-key-location')
        private(signing.parent, True)
        private(pubkey.parent, True)
        excluded_on_mac(signing.parent)
        check(not os.path.lexists(signing) and not os.path.lexists(pubkey), 'issuer-key-exists')
        secret = openssl(['genrsa', '3072'])
        public = openssl(['pkey', '-pubout'], secret)
        write_once(signing, secret)
        write_once(pubkey, public)
    fp = digest(pubkey)
    check(openssl(['pkey', '-pubin', '-in', pubkey, '-pubout']).strip(), 'signature')
    write_once(store / LOCK, b'')
    write_once(store / DATABASE, b'')
    with contextlib.closing(connect_existing(store / DATABASE)) as db:
        with db:
            db.execute('CREATE TABLE settings (role TEXT NOT NULL, key_hash TEXT NOT NULL, commissioned INTEGER NOT NULL)')
            db.execute('INSERT INTO settings VALUES(?,?,?)', (role, fp, int(time.time())))
            db.execute('CREATE TABLE cases (id TEXT PRIMARY KEY, ticket BLOB NOT NULL, closed INTEGER NOT NULL DEFAULT 0, dev INTEGER, ino INTEGER)')
    sync_dir(store)
    return {'role': role}


@contextlib.contextmanager
def control(store, pubkey, role, shared=False):
    private(store, True)
    excluded_on_mac(store)
    private(store / LOCK)
    private(store / DATABASE)
    fp = digest(pubkey)
    with (store / LOCK).open('rb') as lock:
        fcntl.flock(lock, (fcntl.LOCK_SH if shared else fcntl.LOCK_EX) | fcntl.LOCK_NB)
        check(not any(os.path.lexists(store / (DATABASE + suffix)) for suffix in ('-wal', '-shm')), 'control-journal-mode')
        journal = store / (DATABASE + '-journal')
        if os.path.lexists(journal):
            private(journal)
        with contextlib.closing(connect_existing(store / DATABASE)) as db:
            check(db.execute('PRAGMA journal_mode').fetchone() == ('delete',), 'control-journal-mode')
            check(db.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
                  and db.execute('SELECT role,key_hash FROM settings').fetchall() == [(role, fp)], 'control-state')
            db.execute('PRAGMA synchronous=FULL')
            yield db


def issue(args):
    store, pubkey = Path(args.store), Path(args.public_key)
    archive, signing, output = Path(args.archive), Path(args.signing_key), Path(args.ticket)
    match = ARCHIVE.fullmatch(archive.name)
    check(match, 'archive-name')
    identity = hashlib.sha256(archive.name.encode('ascii')).hexdigest()
    excluded_on_mac(archive.parent)
    excluded_on_mac(signing.parent)
    actual = digest(archive)
    private(signing)
    with control(store, pubkey, 'issuer') as db:
        row = db.execute('SELECT ticket FROM cases WHERE id=?', (identity,)).fetchone()
        now = int(time.time())
        if row is None:
            captured = int(match.group(1))
            commissioned = db.execute('SELECT commissioned FROM settings').fetchone()[0]
            # A replacement signing authority cannot start another case on a
            # capture from the lost registry, including the commissioning second.
            check(captured > commissioned, 'capture-predates-authority')
            check(captured <= now <= captured + MAX_SOURCE_AGE, 'archive-age')
            body = {'archive': archive.name, 'sha256': actual, 'issuedAt': now, 'deadline': now + CASE_SECONDS, 'version': 1}
            signature = openssl(['dgst', '-sha256', '-sign', signing], canonical(body))
            raw = canonical({'body': body, 'signature': base64.b64encode(signature).decode('ascii')})
            verify_ticket(raw, pubkey)
            with db:
                db.execute('INSERT INTO cases(id,ticket) VALUES(?,?)', (identity, raw))
        else:
            raw = row[0]
        case_id, body = verify_ticket(raw, pubkey)
        check(case_id == identity and body['sha256'] == actual, 'archive-changed')
        active(body, int(time.time()))
        if output.exists():
            private(output)
            check(output.read_bytes() == raw, 'ticket-output-exists')
        else:
            write_once(output, raw)
        return {'caseId': identity, 'issuedAt': body['issuedAt'], 'deadline': body['deadline']}


def admitted(db, store, pubkey, case_id):
    check(CASE_ID.fullmatch(case_id), 'case-id')
    row = db.execute('SELECT ticket,closed,dev,ino FROM cases WHERE id=?', (case_id,)).fetchone()
    check(row is not None, 'unknown-case')
    identity, body = verify_ticket(row[0], pubkey)
    check(identity == case_id, 'control-state')
    return body, row[1], row[2:]


def admit(args):
    store, pubkey, source = Path(args.store), Path(args.public_key), Path(args.ticket)
    st = private(source)
    check(st.st_size <= 8192, 'ticket-format')
    raw = source.read_bytes()
    identity, body = verify_ticket(raw, pubkey)
    with control(store, pubkey, 'worker') as db:
        active(body, int(time.time()))
        row = db.execute('SELECT ticket,closed,dev,ino FROM cases WHERE id=?', (identity,)).fetchone()
        folder = store / identity
        if row is None:
            check(not os.path.lexists(folder), 'unregistered-workspace')
            # Commit the reservation before allocation. Recover an empty owned reservation after interruption.
            with db:
                db.execute('INSERT INTO cases(id,ticket) VALUES(?,?)', (identity, raw))
        else:
            check(row[0] == raw and not row[1], 'closed-or-changed-ticket')
        if row is None or row[2] is None:
            if not os.path.lexists(folder):
                folder.mkdir(mode=0o700)
                sync_dir(store)
            st = private(folder, True)
            check(not any(folder.iterdir()), 'incomplete-workspace')
            with db:
                db.execute('UPDATE cases SET dev=?,ino=? WHERE id=?', (st.st_dev, st.st_ino, identity))
        else:
            st = private(folder, True)
            check((st.st_dev, st.st_ino) == row[2:], 'workspace-replaced')
        return {'caseId': identity, 'issuedAt': body['issuedAt'], 'deadline': body['deadline']}


def verified_folder(store, identity, inode):
    folder = store / identity
    st = private(folder, True)
    check((st.st_dev, st.st_ino) == inode, 'workspace-replaced')
    return folder


def purge(db, store, identity, closed, inode):
    folder = store / identity
    check(closed in (0, 1, 2), 'control-state')
    if closed == 1:
        check(not os.path.lexists(folder), 'closed-workspace-reappeared')
        return
    if closed == 0:
        if inode[0] is not None:
            verified_folder(store, identity, inode)
        elif os.path.lexists(folder):
            private(folder, True)
            check(not any(folder.iterdir()), 'incomplete-workspace')
        with db:
            db.execute('UPDATE cases SET closed=2 WHERE id=?', (identity,))
    if os.path.lexists(folder):
        if inode[0] is None:
            private(folder, True)
            folder.rmdir()
        else:
            verified_folder(store, identity, inode)
            check(shutil.rmtree.avoids_symlink_attacks, 'safe-removal-unavailable')
            # Reject other owners, mounts and special nodes before deleting this enrolled tree.
            def failed(error):
                raise error
            mountinfo = Path('/proc/self/mountinfo')
            if mountinfo.exists():
                for line in mountinfo.read_text().splitlines():
                    mount = Path(re.sub(r'\\([0-7]{3})', lambda m: chr(int(m.group(1), 8)), line.split()[4]))
                    check(mount != folder and folder not in mount.parents, 'nested-mount')
            for base, dirs, files in os.walk(folder, followlinks=False, onerror=failed):
                for name in dirs + files:
                    child = Path(base) / name
                    item = child.lstat()
                    check(not os.path.ismount(child), 'nested-mount')
                    check(item.st_uid == os.geteuid() and item.st_dev == inode[0]
                          and (stat.S_ISDIR(item.st_mode) or stat.S_ISREG(item.st_mode)), 'unexpected-workspace-entry')
            shutil.rmtree(folder)
        sync_dir(store)
    with db:
        db.execute('UPDATE cases SET closed=1 WHERE id=?', (identity,))


@contextlib.contextmanager
def folder_lock(folder, shared):
    fd = os.open(str(folder), os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, (fcntl.LOCK_SH if shared else fcntl.LOCK_EX) | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def guarded_purge(db, store, identity, closed, inode):
    folder = store / identity
    if os.path.lexists(folder):
        private(folder, True)
        with folder_lock(folder, False):
            purge(db, store, identity, closed, inode)
    else:
        purge(db, store, identity, closed, inode)


def operate(args):
    store, pubkey = Path(args.store), Path(args.public_key)
    if args.action == 'restore':
        with contextlib.ExitStack() as lease:
            # Reserve this case before releasing the registry. Other cases can
            # still finish or expire while the isolated PHP process is running.
            with control(store, pubkey, 'worker', shared=True) as db:
                body, closed, inode = admitted(db, store, pubkey, args.case_id)
                check(closed == 0, 'closed-case')
                active(body, int(time.time()))
                folder = verified_folder(store, args.case_id, inode)
                lease.enter_context(folder_lock(folder, True))
            return restore(args, folder, body)
    with control(store, pubkey, 'worker') as db:
        if args.action in ('monitor', 'sweep'):
            rows = db.execute('SELECT id FROM cases').fetchall()
            known = {name[0] for name in rows}
            fixed = {LOCK, DATABASE}
            check(all(p.name in fixed or p.name in known for p in store.iterdir()), 'unregistered-workspace')
            expired = 0
            busy = 0
            for (identity,) in rows:
                body, closed, inode = admitted(db, store, pubkey, identity)
                now = int(time.time())
                check(now >= body['issuedAt'], 'control-clock')
                if closed != 1 and (now >= body['deadline'] or closed == 2):
                    expired += 1
                    if args.action == 'sweep':
                        try:
                            guarded_purge(db, store, identity, closed, inode)
                        except BlockingIOError:
                            busy += 1
                elif closed == 1:
                    check(not os.path.lexists(store / identity), 'closed-workspace-reappeared')
                else:
                    verified_folder(store, identity, inode)
            check(not busy, 'overdue-case-in-use')
            check(not expired or args.action == 'sweep', 'overdue-recovery-work')
            return {'checked': len(rows), 'expired': expired}
        identity = args.case_id
        body, closed, inode = admitted(db, store, pubkey, identity)
        if args.action == 'close':
            guarded_purge(db, store, identity, closed, inode)
            return {'closed': True}
        check(closed == 0, 'closed-case')
        active(body, int(time.time()))
        verified_folder(store, identity, inode)
        return {'deadline': body['deadline']}


def restore(args, folder, body):
    config = Path(args.config)
    private(config)
    settings = json.loads(config.read_bytes())
    out = Path(settings['restoreDir'])
    private(out, True)
    check(folder in out.parents and re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}\.sqlite', args.filename), 'output-scope')
    source = Path(settings['archiveDir']) / body['archive']
    excluded_on_mac(source.parent)
    check(digest(source) == body['sha256'], 'archive-changed')
    script = Path(args.release) / 'private/server/bin/restore.php'
    check(script.is_absolute() and script.is_file() and script.resolve() == script and Path(args.php).is_absolute(), 'release-path')
    cmd = [args.php] + (['-d', 'extension=sodium'] if args.load_sodium else [])
    cmd += [str(script), str(config), args.mode, body['archive'], str(out / args.filename)]
    now = time.time()
    active(body, int(now))
    env = {'NQ_DOCUMENT_ROOTS_JSON': os.environ['NQ_DOCUMENT_ROOTS_JSON'],
           'PATH': '/usr/bin:/bin', 'LANG': 'C', 'TERM': 'dumb'}
    process = subprocess.Popen(cmd, cwd=str(folder), env=env, start_new_session=True,
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        elapsed_limit = time.monotonic() + body['deadline'] - now
        while True:
            remaining = min(body['deadline'] - time.time(), elapsed_limit - time.monotonic())
            check(remaining > 0, 'case-expired-or-clock-invalid')
            try:
                out_data, err = process.communicate(timeout=min(remaining, 1))
                break
            except subprocess.TimeoutExpired:
                continue
        active(body, int(time.time()))
        check(process.returncode == 0 and not err and json.loads(out_data).get('ok') is True, 'packaged-restore')
    finally:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.communicate()
    return {'restored': True, 'deadline': body['deadline']}


def audit_escrow(args):
    # Read-only. A failed promotion must preserve the last verified copy;
    # stale inventory raises an alert for controlled reclamation or quarantine.
    folder = Path(args.store)
    private(folder, True)
    excluded_on_mac(folder)
    entries = list(folder.iterdir())
    archive_lock = folder / '.nq-operations.lock'
    if args.kind != 'keys' and archive_lock in entries:
        check(private(archive_lock).st_size == 0, 'unexpected-escrow-entry')
        entries.remove(archive_lock)
    check(entries, 'empty-escrow')
    now = int(time.time())
    if args.kind == 'keys':
        check({p.name for p in entries} == {'game', 'ledger'}, 'unexpected-escrow-entry')
        for path in entries:
            check(private(path).st_size == 32, 'escrow-key')
        check(digest(folder / 'game') != digest(folder / 'ledger'), 'escrow-key')
        return {'keys': 2}
    timestamps = []
    for path in entries:
        checked = private(path)
        match = re.fullmatch(r'nq-' + args.kind + r'-([0-9]{10})-[0-9a-f]{24}\.nqb', path.name)
        check(match and checked.st_size > 0, 'unexpected-escrow-entry')
        age = now - int(match.group(1))
        check(0 <= age < 8 * DAY, 'escrow-reclamation-overdue')
        timestamps.append(age)
    check(min(timestamps) <= DAY, 'escrow-capture-stale')
    return {'archives': len(timestamps), 'oldestSeconds': max(timestamps), 'newestSeconds': min(timestamps)}


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action')
    for name in ['init-issuer', 'init-worker', 'issue', 'admit', 'check', 'restore', 'close', 'sweep', 'monitor']:
        command = commands.add_parser(name)
        command.add_argument('store')
        command.add_argument('public_key')
        if name == 'init-issuer':
            command.add_argument('new_signing_key')
        if name == 'issue':
            for arg in ['signing_key', 'archive', 'ticket']:
                command.add_argument(arg)
        if name == 'admit':
            command.add_argument('ticket')
        if name in ('check', 'restore', 'close'):
            command.add_argument('case_id')
        if name == 'restore':
            for arg in ['php', 'release', 'config']:
                command.add_argument(arg)
            command.add_argument('mode', choices=['rollback', 'disaster'])
            command.add_argument('filename')
            command.add_argument('--load-sodium', action='store_true')
    audit = commands.add_parser('audit-escrow')
    audit.add_argument('store')
    audit.add_argument('kind', choices=['game', 'ledger', 'keys'])
    args = parser.parse_args()
    if not args.action:
        parser.error('Choose a recovery case command.')
    try:
        if args.action == 'audit-escrow':
            result = audit_escrow(args)
        elif args.action.startswith('init-'):
            result = init(Path(args.store), args.action[5:], Path(args.public_key),
                          Path(args.new_signing_key) if args.action == 'init-issuer' else None)
        elif args.action == 'issue':
            result = issue(args)
        elif args.action == 'admit':
            result = admit(args)
        else:
            result = operate(args)
        print(json.dumps(dict(ok=True, **result)))
    except (Failure, KeyError, OSError, TypeError, ValueError, sqlite3.Error, subprocess.SubprocessError) as error:
        print(json.dumps({'ok': False, 'reason': str(error) if isinstance(error, Failure) else 'control-unavailable'}), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
