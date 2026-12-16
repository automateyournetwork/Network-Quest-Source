// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AccountBackupPolicy } from '../ui/account-settings';

/** Public, versioned wording for Settings. See docs/operations.md before changing it. */
export const accountBackupPolicy: AccountBackupPolicy = {
  status: 'verified',
  backupExpiry: 'Each successful daily backup removes encrypted game backups older than 7 days. GoDaddy also keeps the previous day’s hosting backup. A recovery case can use an eligible copy for up to 24 hours. With scheduled cleanup, copies containing deleted data can remain in recovery storage for up to 11 days and 1 hour. A missed cleanup can leave a copy longer.',
  deletionMarkerRetention: 'The game keeps a minimal deletion record indefinitely. It contains the internal game account ID and deletion timing so that restoring an older backup cannot bring back the deleted account.',
};
