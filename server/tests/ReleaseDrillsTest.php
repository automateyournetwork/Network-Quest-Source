<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * IC-T165, IC-T167 and IC-T168 rehearsals. LOCAL ISOLATED: the real service (and the live Spec001 release exported
 * from the spec001-1.0.0 source fixture) on random loopback ports with throwaway SQLite files. Not live-host staging.
 * Each drill is a child process of tools/release-drills.php so a failure cannot leave listeners in this runner.
 */
final class ReleaseDrillsTest extends TestCase
{
    private string $base;

    protected function setUp(): void
    {
        $repo = dirname(__DIR__, 2);
        exec('git -C ' . escapeshellarg($repo) . ' rev-parse --verify --quiet e49701530f15171b20125071c2ae69ca1d212401:tests/prior-services/spec001 2>&1', $out, $code);
        if ($code !== 0) self::fail('Missing frozen spec001-1.0.0 service fixture. Use the full distribution checkout.');
        $this->base = realpath('/tmp') . '/network-quest-drills-' . bin2hex(random_bytes(12));
        self::assertTrue(mkdir($this->base, 0700));
        mkdir($this->base . '/out', 0700);
    }

    protected function tearDown(): void
    {
        if (!isset($this->base)) return;
        foreach (glob($this->base . '/out/*') ?: [] as $f) unlink($f);
        @rmdir($this->base . '/out');
        @rmdir($this->base . '/run');
        @rmdir($this->base);
    }

    public static function drills(): array { return [['rollout', 20], ['restore', 20], ['rollback', 20]]; }

    #[DataProvider('drills')]
    public function testDrillPassesEveryCheck(string $drill, int $minimumChecks): void
    {
        $env = ['PATH' => getenv('PATH') ?: '/usr/bin:/bin', 'LANG' => 'C', 'LC_ALL' => 'C'];
        foreach (['NQ_TEST_NODE_BIN'] as $name) if (getenv($name) !== false) $env[$name] = getenv($name);
        $process = proc_open([PHP_BINARY, '-d', 'auto_prepend_file=', '-d', 'auto_append_file=', dirname(__DIR__, 2) . '/tools/release-drills.php', $drill,
            '--root=' . $this->base . '/run', '--out=' . $this->base . '/out'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
        $stdout = stream_get_contents($pipes[1]); $stderr = stream_get_contents($pipes[2]);
        foreach ($pipes as $pipe) fclose($pipe);
        $exit = proc_close($process);
        $report = json_decode((string)file_get_contents($this->base . '/out/' . $drill . '.json'), true, flags: JSON_THROW_ON_ERROR);
        $failed = array_values(array_filter($report['checks'], fn ($c) => !$c['pass']));
        self::assertSame([], array_map(fn ($c) => $c['id'] . ' ' . $c['claim'], $failed), $stderr);
        self::assertSame(0, $exit, $stderr . $stdout);
        self::assertGreaterThanOrEqual($minimumChecks, $report['counts']['checks']);
        self::assertStringContainsString('LOCAL ISOLATED', $report['scope']);
        self::assertDirectoryDoesNotExist($this->base . '/run/' . $drill, 'The drill removes its own throwaway storage.');
    }
}
