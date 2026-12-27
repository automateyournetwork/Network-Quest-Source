<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use Closure;
use HashContext;
use LengthException;
use UnexpectedValueException;

require_once __DIR__.'/WildernessImageReader.php';

/**
 * Project bounded chunks for private native validation only. Long notebook strings
 * have only type and scalar-count constraints in the three pinned schemas.
 * The direct-start city comparison also requires the empty journal to stay
 * empty. Keep every key, ID, relationship, array element and other value
 * in the working image for the full T059 schema and semantic checks.
 *
 * The returned ranges refer to the original bytes, quotes included.
 * Never save this working image or supply it to a player.
 */
final class WildernessJournalProjection
{
    // Local experiment envelope, not new product or player limits.
    public const WINDOW = 192000;
    private const TOKEN = 65536;
    private const CORE = 8 * 1024 * 1024;
    private const JOURNALS = [
        '/notebook',
        '/episodes/spec002/activeRun/journal',
        '/episodes/spec002/archivedRuns[]/journal',
        '/episodes/spec007/activeRun/activeSegment/journal',
        '/episodes/spec007/activeRun/archivedSegments[]/journal',
        '/episodes/spec007/archivedRuns[]/activeSegment/journal',
        '/episodes/spec007/archivedRuns[]/archivedSegments[]/journal',
    ];

    private bool $end = false;
    private string $buffer = '';
    private int $cursor = 0;
    private int $bytes = 0;
    private int $nodes = 0;
    private int $containers = 0;
    private string $core = '';
    private array $notes = [];
    private readonly HashContext $hash;

    private function __construct(private readonly Closure $next)
    {
        $this->hash = hash_init('sha256');
    }

    /** The local draft reader and the account reader share this lexer. The
     * source returns a bounded string or null at EOF. The compact JSON is
     * still untrusted and must pass the pinned native validator. */
    public static function project(Closure $next): array
    {
        $reader = new self($next);
        $reader->value('', 0);
        if ($reader->peek() !== '' || count($reader->notes) !== 2) {
            throw new UnexpectedValueException('Expected one active expedition.');
        }
        return [
            'bytes' => $reader->bytes,
            'sha256' => hash_final($reader->hash),
            'notes' => $reader->notes,
            'working' => $reader->core,
        ];
    }

    /** Validate a single unchanged or replacement JSON personalNotes token. */
    public static function note(string $token): string
    {
        return self::text($token, 0, 4096);
    }

    private static function text(string $token, int $min, int $max): string
    {
        // A surrogate pair takes 12 ASCII bytes. Refuse external whitespace
        // so each saved range covers exactly one quoted token.
        if (strlen($token) > $max * 12 + 2 || !str_starts_with($token, '"') || !str_ends_with($token, '"')) {
            throw new UnexpectedValueException('Expected one bounded string token.');
        }
        $value = json_decode($token, false, 2, JSON_THROW_ON_ERROR);
        $length = mb_strlen($value, 'UTF-8');
        if ($length < $min || $length > $max) throw new UnexpectedValueException('Journal text outside schema bounds.');
        return $value;
    }

    /** Keep at least one whole token plus one delimiter available unless at EOF. */
    private function peek(): string
    {
        $this->cursor += strspn($this->buffer, " \r\n\t", $this->cursor);
        while (strlen($this->buffer) - $this->cursor <= self::TOKEN && !$this->end) {
            $chunk = ($this->next)();
            if ($chunk === null) {
                $this->end = true;
                break;
            }
            if (!is_string($chunk) || $chunk === '' || strlen($chunk) > self::WINDOW) {
                throw new UnexpectedValueException('Invalid input chunk.');
            }
            hash_update($this->hash, $chunk);
            $this->bytes += strlen($chunk);
            $this->buffer = substr($this->buffer, $this->cursor) . $chunk;
            $this->cursor = strspn($this->buffer, " \r\n\t");
        }
        return $this->buffer[$this->cursor] ?? '';
    }

    /** Called at a quote. The JSON decoder checks escapes and UTF-8,
     * including every text token omitted from the native working image. */
    private function quoted(): string
    {
        $start = $this->cursor;
        $end = $start;
        do {
            $end = strpos($this->buffer, '"', $end + 1);
            if ($end === false || $end - $start >= self::TOKEN) {
                throw new UnexpectedValueException('Missing or oversized string token.');
            }
            $before = $end - 1;
            while ($this->buffer[$before] === '\\') $before--;
        } while (($end - 1 - $before) % 2 !== 0);
        $this->cursor = $end + 1;
        return substr($this->buffer, $start, $this->cursor - $start);
    }

    private function projectText(string $path, string $token): string
    {
        if (str_ends_with($path, '/personalNotes')) {
            $journal = substr($path, 0, -strlen('/personalNotes'));
            if (in_array($journal, self::JOURNALS, true)) {
                $value = self::note($token);
                $field = match ($journal) {
                    '/notebook' => 'shared',
                    '/episodes/spec007/activeRun/activeSegment/journal' => 'active',
                    default => null,
                };
                if ($field !== null) {
                    $length = strlen($token);
                    $offset = $this->bytes - strlen($this->buffer) + $this->cursor - $length;
                    $this->notes[$field] = ['offset' => $offset, 'length' => $length];
                }
                return $value === '' ? '""' : '"x"';
            }
        }
        $suffix = '/hypotheses[]/text';
        if (str_ends_with($path, $suffix) && in_array(substr($path, 0, -strlen($suffix)), self::JOURNALS, true)) {
            self::text($token, 1, 512);
            return '"x"';
        }
        return $token;
    }

    private function consume(string $expected): void
    {
        if ($this->peek() !== $expected) throw new UnexpectedValueException('Unexpected draft structure.');
        $this->cursor++;
        $this->core .= $expected;
    }

    private function value(string $path, int $depth): void
    {
        if ($depth >= SaveValidator::MAX_JSON_DEPTH || ++$this->nodes > 360000 || strlen($this->core) > self::CORE) {
            throw new LengthException('Unsupported working image in the local trial.');
        }
        $first = $this->peek();
        if ($first === '"') {
            $this->core .= $this->projectText($path, $this->quoted());
            return;
        }
        if ($first !== '{' && $first !== '[') {
            // Do not accept fragments that could fuse when removing whitespace.
            $length = strcspn($this->buffer, ",]} \r\n\t", $this->cursor);
            if (!$length || $length > 64) throw new UnexpectedValueException('Missing or oversized scalar.');
            $token = substr($this->buffer, $this->cursor, $length);
            if (!json_validate($token, 2)) throw new UnexpectedValueException('Invalid scalar.');
            $this->core .= $token;
            $this->cursor += $length;
            return;
        }

        if (++$this->containers > 46000) throw new LengthException('Unsupported container count in the local trial.');
        $object = $first === '{';
        $last = $object ? '}' : ']';
        $this->cursor++;
        $this->core .= $first;
        if ($this->peek() !== $last) {
            do {
                if ($object) {
                    if ($this->peek() !== '"') throw new UnexpectedValueException('Missing object member name.');
                    $key = $this->quoted();
                    if (strlen($key) > 1024) throw new LengthException('Unsupported member name in the local trial.');
                    $this->core .= $key;
                    $this->consume(':');
                    $name = json_decode($key, false, 2, JSON_THROW_ON_ERROR);
                    // Escape path syntax. A key cannot impersonate an array or
                    // multiple levels. T059 checks decoded duplicates.
                    $child = $path . '/' . strtr($name, ['~'=>'~0', '/'=>'~1', '['=>'~2', ']'=>'~3']);
                } else {
                    $child = $path . '[]';
                }
                $this->value($child, $depth + 1);
                if ($this->peek() !== ',') break;
                $this->consume(',');
            } while (true);
        }
        $this->consume($last);
    }
}
