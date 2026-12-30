/* Algorithm templates for the distributed-ID code generators: Snowflake, ULID and Nano ID in JavaScript, TypeScript, Python, Java and Go.
 * Every number and name interpolated here is validated by the caller; the Nano ID alphabet is printable ASCII and written as a JSON string literal. */
import { L } from "../core/codegen";

export type AlgoLang = "javascript" | "typescript" | "python" | "java" | "go";
export const ALGO_LANGS: readonly AlgoLang[] = ["javascript", "typescript", "python", "java", "go"];
export const FILE_EXT: Record<AlgoLang, string> = { javascript: "mjs", typescript: "ts", python: "py", java: "java", go: "go" };

export interface AlgoOpts {
  lang: AlgoLang;
  className: string;
  packageName: string;
  workerId: number;
  epoch: number;
  monotonic: boolean;
  size: number;
  alphabet: string;
}

export const TWITTER_EPOCH = 1_288_834_974_657;
export const URL_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

// ----------------------------------------------------------------------------------------------------------------- Snowflake
export function snowflake(a: AlgoOpts): string {
  const { className: C, workerId, epoch } = a;
  switch (a.lang) {
    case "javascript":
    case "typescript": {
      const ts = a.lang === "typescript";
      const T = (t: string) => (ts ? t : "");
      return L(`
const WORKER_BITS = 10;
const SEQUENCE_BITS = 12;
const MAX_WORKER_ID = 2 ** WORKER_BITS - 1; // 1023
const MAX_SEQUENCE = 2 ** SEQUENCE_BITS - 1; // 4095
const MAX_TIME = 2 ** 41 - 1; // about 69.7 years after the epoch

/** 64-bit Snowflake IDs: 41 bits of milliseconds since the epoch, 10 bits of worker id, 12 bits of sequence. Returns bigint. */
export class ${C} {
  ${T("readonly ")}#workerId${T(": number")};
  ${T("readonly ")}#epoch${T(": number")};
  ${T("readonly ")}#now${T(": () => number")};
  #lastMs${T(": number")} = -1;
  #sequence${T(": number")} = 0;

  constructor(workerId${T(": number")} = ${workerId}, epoch${T(": number")} = ${epoch}, now${T(": () => number")} = Date.now) {
    if (!Number.isInteger(workerId) || workerId < 0 || workerId > MAX_WORKER_ID) throw new RangeError("workerId must be 0.." + MAX_WORKER_ID);
    if (!Number.isSafeInteger(epoch) || epoch < 0 || epoch > now()) throw new RangeError("epoch must be a Unix millisecond time in the past");
    this.#workerId = workerId;
    this.#epoch = epoch;
    this.#now = now;
  }

  nextId()${T(": bigint")} {
    let ms = this.#now();
    if (ms < this.#lastMs) throw new Error("Clock moved backwards by " + (this.#lastMs - ms) + " ms; refusing to generate IDs");
    if (ms === this.#lastMs) {
      this.#sequence = (this.#sequence + 1) & MAX_SEQUENCE;
      if (this.#sequence === 0) while (ms <= this.#lastMs) ms = this.#now(); // sequence exhausted: wait for the next millisecond
    } else {
      this.#sequence = 0;
    }
    if (ms - this.#epoch > MAX_TIME) throw new RangeError("Snowflake time range exhausted for this epoch");
    this.#lastMs = ms;
    return (BigInt(ms - this.#epoch) << BigInt(WORKER_BITS + SEQUENCE_BITS)) | (BigInt(this.#workerId) << BigInt(SEQUENCE_BITS)) | BigInt(this.#sequence);
  }

  /** Splits an ID into its parts (epochMs is the epoch you pass in). */
  static decode(id${T(": bigint")}, epoch${T(": number")} = ${epoch})${T(": { timestampMs: number; workerId: number; sequence: number }")} {
    return { timestampMs: Number(id >> BigInt(WORKER_BITS + SEQUENCE_BITS)) + epoch, workerId: Number((id >> BigInt(SEQUENCE_BITS)) & BigInt(MAX_WORKER_ID)), sequence: Number(id & BigInt(MAX_SEQUENCE)) };
  }
}`).join("\n");
    }
    case "python":
      return L(`
import threading
import time
from typing import Callable

WORKER_BITS = 10
SEQUENCE_BITS = 12
MAX_WORKER_ID = (1 << WORKER_BITS) - 1  # 1023
MAX_SEQUENCE = (1 << SEQUENCE_BITS) - 1  # 4095
MAX_TIME = (1 << 41) - 1  # about 69.7 years after the epoch


def _now_ms() -> int:
    return time.time_ns() // 1_000_000


class ${C}:
    """64-bit Snowflake IDs: 41 bits of milliseconds since the epoch, 10 bits of worker id, 12 bits of sequence."""

    def __init__(self, worker_id: int = ${workerId}, epoch_ms: int = ${epoch}, clock: Callable[[], int] = _now_ms) -> None:
        if not 0 <= worker_id <= MAX_WORKER_ID:
            raise ValueError(f"worker_id must be 0..{MAX_WORKER_ID}")
        if not 0 <= epoch_ms <= clock():
            raise ValueError("epoch_ms must be a Unix millisecond time in the past")
        self._worker_id = worker_id
        self._epoch = epoch_ms
        self._clock = clock
        self._last_ms = -1
        self._sequence = 0
        self._lock = threading.Lock()

    def next_id(self) -> int:
        with self._lock:
            ms = self._clock()
            if ms < self._last_ms:
                raise RuntimeError(f"Clock moved backwards by {self._last_ms - ms} ms; refusing to generate IDs")
            if ms == self._last_ms:
                self._sequence = (self._sequence + 1) & MAX_SEQUENCE
                if self._sequence == 0:  # sequence exhausted: wait for the next millisecond
                    while ms <= self._last_ms:
                        ms = self._clock()
            else:
                self._sequence = 0
            if ms - self._epoch > MAX_TIME:
                raise OverflowError("Snowflake time range exhausted for this epoch")
            self._last_ms = ms
            return ((ms - self._epoch) << (WORKER_BITS + SEQUENCE_BITS)) | (self._worker_id << SEQUENCE_BITS) | self._sequence

    @staticmethod
    def decode(snowflake_id: int, epoch_ms: int = ${epoch}) -> dict[str, int]:
        return {
            "timestamp_ms": (snowflake_id >> (WORKER_BITS + SEQUENCE_BITS)) + epoch_ms,
            "worker_id": (snowflake_id >> SEQUENCE_BITS) & MAX_WORKER_ID,
            "sequence": snowflake_id & MAX_SEQUENCE,
        }`).join("\n");
    case "java":
      return L(`
import java.util.function.LongSupplier;

/** 64-bit Snowflake IDs: 41 bits of milliseconds since the epoch, 10 bits of worker id, 12 bits of sequence. */
public final class ${C} {
    private static final int WORKER_BITS = 10;
    private static final int SEQUENCE_BITS = 12;
    private static final long MAX_WORKER_ID = (1L << WORKER_BITS) - 1; // 1023
    private static final long MAX_SEQUENCE = (1L << SEQUENCE_BITS) - 1; // 4095
    private static final long MAX_TIME = (1L << 41) - 1; // about 69.7 years after the epoch

    private final long workerId;
    private final long epoch;
    private final LongSupplier clock;
    private long lastMs = -1L;
    private long sequence = 0L;

    public ${C}() {
        this(${workerId}L, ${epoch}L, System::currentTimeMillis);
    }

    public ${C}(long workerId, long epoch, LongSupplier clock) {
        if (workerId < 0 || workerId > MAX_WORKER_ID) throw new IllegalArgumentException("workerId must be 0.." + MAX_WORKER_ID);
        if (epoch < 0 || epoch > clock.getAsLong()) throw new IllegalArgumentException("epoch must be a Unix millisecond time in the past");
        this.workerId = workerId;
        this.epoch = epoch;
        this.clock = clock;
    }

    public synchronized long nextId() {
        long ms = clock.getAsLong();
        if (ms < lastMs) throw new IllegalStateException("Clock moved backwards by " + (lastMs - ms) + " ms; refusing to generate IDs");
        if (ms == lastMs) {
            sequence = (sequence + 1) & MAX_SEQUENCE;
            if (sequence == 0) { // sequence exhausted: wait for the next millisecond
                while (ms <= lastMs) ms = clock.getAsLong();
            }
        } else {
            sequence = 0;
        }
        if (ms - epoch > MAX_TIME) throw new IllegalStateException("Snowflake time range exhausted for this epoch");
        lastMs = ms;
        return ((ms - epoch) << (WORKER_BITS + SEQUENCE_BITS)) | (workerId << SEQUENCE_BITS) | sequence;
    }

    /** Returns {timestampMs, workerId, sequence} of an ID created with the given epoch. */
    public static long[] decode(long id, long epoch) {
        return new long[] {(id >>> (WORKER_BITS + SEQUENCE_BITS)) + epoch, (id >>> SEQUENCE_BITS) & MAX_WORKER_ID, id & MAX_SEQUENCE};
    }
}`).join("\n");
    case "go":
      return L(`
import (
	"errors"
	"fmt"
	"sync"
	"time"
)

const (
	workerBits   = 10
	sequenceBits = 12
	maxWorkerID  = 1<<workerBits - 1 // 1023
	maxSequence  = 1<<sequenceBits - 1 // 4095
	maxTime      = 1<<41 - 1 // about 69.7 years after the epoch
)

// ${C} makes 64-bit Snowflake IDs: 41 bits of milliseconds since the epoch, 10 bits of worker id, 12 bits of sequence.
type ${C} struct {
	mu       sync.Mutex
	workerID int64
	epoch    int64
	now      func() int64
	lastMs   int64
	sequence int64
}

// New${C} returns a generator; pass nil for now to use the system clock (Unix milliseconds).
func New${C}(workerID, epoch int64, now func() int64) (*${C}, error) {
	if now == nil {
		now = func() int64 { return time.Now().UnixMilli() }
	}
	if workerID < 0 || workerID > maxWorkerID {
		return nil, fmt.Errorf("workerID must be 0..%d", maxWorkerID)
	}
	if epoch < 0 || epoch > now() {
		return nil, errors.New("epoch must be a Unix millisecond time in the past")
	}
	return &${C}{workerID: workerID, epoch: epoch, now: now, lastMs: -1}, nil
}

// NextID returns the next ID, or an error if the clock moved backwards.
func (g *${C}) NextID() (int64, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	ms := g.now()
	if ms < g.lastMs {
		return 0, fmt.Errorf("clock moved backwards by %d ms; refusing to generate IDs", g.lastMs-ms)
	}
	if ms == g.lastMs {
		g.sequence = (g.sequence + 1) & maxSequence
		if g.sequence == 0 { // sequence exhausted: wait for the next millisecond
			for ms <= g.lastMs {
				ms = g.now()
			}
		}
	} else {
		g.sequence = 0
	}
	if ms-g.epoch > maxTime {
		return 0, errors.New("snowflake time range exhausted for this epoch")
	}
	g.lastMs = ms
	return (ms-g.epoch)<<(workerBits+sequenceBits) | g.workerID<<sequenceBits | g.sequence, nil
}

// Decode splits an ID into timestamp (Unix ms), worker id and sequence.
func Decode(id, epoch int64) (timestampMs, workerID, sequence int64) {
	return id>>(workerBits+sequenceBits) + epoch, (id >> sequenceBits) & maxWorkerID, id & maxSequence
}`).join("\n");
  }
}

// ---------------------------------------------------------------------------------------------------------------------- ULID
export function ulid(a: AlgoOpts): string {
  const C = a.className;
  const mono = a.monotonic;
  switch (a.lang) {
    case "javascript":
    case "typescript": {
      const ts = a.lang === "typescript";
      const T = (t: string) => (ts ? t : "");
      return L(`
const ENCODING = "${CROCKFORD}"; // Crockford base32, no I, L, O, U
const TIME_LENGTH = 10;
const RANDOM_LENGTH = 16;
const MAX_TIME = 2 ** 48 - 1;

function encodeTime(ms${T(": number")})${T(": string")} {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > MAX_TIME) throw new RangeError("timestamp must fit in 48 bits");
  let out = "";
  for (let i = 0; i < TIME_LENGTH; i += 1) {
    out = ENCODING[ms % 32] + out;
    ms = Math.floor(ms / 32);
  }
  return out;
}

/** Unix milliseconds stored in a ULID. */
export function decodeUlidTime(id${T(": string")})${T(": number")} {
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(id)) throw new TypeError("Invalid ULID");
  return [...id.slice(0, TIME_LENGTH).toUpperCase()].reduce((ms, ch) => ms * 32 + ENCODING.indexOf(ch), 0);
}

/** ULID: 48-bit millisecond timestamp plus 80 random bits, 26 characters. ${mono ? "Monotonic: values created in one millisecond increase by one in the random part." : "Not monotonic: values created in one millisecond have no defined order."} */
export class ${C} {
  #lastMs${T(": number")} = -1;
  #random${T(": Uint8Array")} = new Uint8Array(RANDOM_LENGTH); // one 5-bit digit per entry

  next(ms${T(": number")} = Date.now())${T(": string")} {
${
  mono
    ? `    if (ms <= this.#lastMs) {
      ms = this.#lastMs;
      let i = RANDOM_LENGTH - 1;
      while (i >= 0 && this.#random[i] === 31) this.#random[i--] = 0;
      if (i < 0) throw new Error("ULID random part overflowed within one millisecond");
      this.#random[i] += 1;
    } else {
      this.#fill();
    }`
    : "    this.#fill();"
}
    this.#lastMs = ms;
    return encodeTime(ms) + Array.from(this.#random, (v) => ENCODING[v]).join("");
  }

  #fill()${T(": void")} {
    const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
    for (let i = 0; i < RANDOM_LENGTH; i += 1) this.#random[i] = bytes[i] & 31; // 256 is a multiple of 32, so no bias
  }
}`).join("\n");
    }
    case "python":
      return L(`
import secrets
import time

ENCODING = "${CROCKFORD}"  # Crockford base32, no I, L, O, U
TIME_LENGTH = 10
RANDOM_LENGTH = 16
MAX_TIME = (1 << 48) - 1


def _encode_time(ms: int) -> str:
    if not 0 <= ms <= MAX_TIME:
        raise ValueError("timestamp must fit in 48 bits")
    return "".join(ENCODING[(ms >> (5 * i)) & 31] for i in reversed(range(TIME_LENGTH)))


def decode_ulid_time(value: str) -> int:
    """Unix milliseconds stored in a ULID."""
    text = value.upper()
    if len(text) != 26 or text[0] > "7" or any(ch not in ENCODING for ch in text):
        raise ValueError("Invalid ULID")
    ms = 0
    for ch in text[:TIME_LENGTH]:
        ms = ms * 32 + ENCODING.index(ch)
    return ms


class ${C}:
    """ULID: 48-bit millisecond timestamp plus 80 random bits, 26 characters. ${mono ? "Monotonic: values created in one millisecond increase by one in the random part." : "Not monotonic: values created in one millisecond have no defined order."}"""

    def __init__(self) -> None:
        self._last_ms = -1
        self._random = [0] * RANDOM_LENGTH  # one 5-bit digit per entry

    def _fill(self) -> None:
        self._random = [b & 31 for b in secrets.token_bytes(RANDOM_LENGTH)]  # 256 is a multiple of 32, so no bias

    def next(self, ms: int | None = None) -> str:
        ms = time.time_ns() // 1_000_000 if ms is None else ms
${
  mono
    ? `        if ms <= self._last_ms:
            ms = self._last_ms
            i = RANDOM_LENGTH - 1
            while i >= 0 and self._random[i] == 31:
                self._random[i] = 0
                i -= 1
            if i < 0:
                raise OverflowError("ULID random part overflowed within one millisecond")
            self._random[i] += 1
        else:
            self._fill()`
    : "        self._fill()"
}
        self._last_ms = ms
        return _encode_time(ms) + "".join(ENCODING[v] for v in self._random)`).join("\n");
    case "java":
      return L(`
import java.security.SecureRandom;
import java.util.function.LongSupplier;

/** ULID: 48-bit millisecond timestamp plus 80 random bits, 26 characters. ${mono ? "Monotonic: values created in one millisecond increase by one in the random part." : "Not monotonic: values created in one millisecond have no defined order."} */
public final class ${C} {
    private static final String ENCODING = "${CROCKFORD}"; // Crockford base32, no I, L, O, U
    private static final int TIME_LENGTH = 10;
    private static final int RANDOM_LENGTH = 16;
    private static final long MAX_TIME = (1L << 48) - 1;

    private final SecureRandom random = new SecureRandom();
    private final LongSupplier clock;
    private final byte[] digits = new byte[RANDOM_LENGTH]; // one 5-bit digit per entry
    private long lastMs = -1L;

    public ${C}() {
        this(System::currentTimeMillis);
    }

    public ${C}(LongSupplier clock) {
        this.clock = clock;
    }

    public synchronized String next() {
        long ms = clock.getAsLong();
        if (ms < 0 || ms > MAX_TIME) throw new IllegalStateException("timestamp must fit in 48 bits");
${
  mono
    ? `        if (ms <= lastMs) {
            ms = lastMs;
            int i = RANDOM_LENGTH - 1;
            while (i >= 0 && digits[i] == 31) digits[i--] = 0;
            if (i < 0) throw new IllegalStateException("ULID random part overflowed within one millisecond");
            digits[i]++;
        } else {
            fill();
        }`
    : "        fill();"
}
        lastMs = ms;
        StringBuilder sb = new StringBuilder(26);
        for (int i = TIME_LENGTH - 1; i >= 0; i--) sb.append(ENCODING.charAt((int) ((ms >> (5 * i)) & 31)));
        for (byte d : digits) sb.append(ENCODING.charAt(d));
        return sb.toString();
    }

    private void fill() {
        byte[] bytes = new byte[RANDOM_LENGTH];
        random.nextBytes(bytes);
        for (int i = 0; i < RANDOM_LENGTH; i++) digits[i] = (byte) (bytes[i] & 31); // 256 is a multiple of 32, so no bias
    }

    /** Unix milliseconds stored in a ULID. */
    public static long decodeTime(String id) {
        String text = id.toUpperCase();
        if (text.length() != 26 || text.charAt(0) > '7') throw new IllegalArgumentException("Invalid ULID");
        long ms = 0;
        for (int i = 0; i < 26; i++) {
            int v = ENCODING.indexOf(text.charAt(i));
            if (v < 0) throw new IllegalArgumentException("Invalid ULID");
            if (i < TIME_LENGTH) ms = ms * 32 + v;
        }
        return ms;
    }
}`).join("\n");
    case "go":
      return L(`
import (
	"crypto/rand"
	"errors"
	"strings"
	"sync"
	"time"
)

const (
	encoding     = "${CROCKFORD}" // Crockford base32, no I, L, O, U
	timeLength   = 10
	randomLength = 16
	maxTime      = 1<<48 - 1
)

// ${C} makes ULIDs: 48-bit millisecond timestamp plus 80 random bits, 26 characters. ${mono ? "Monotonic: values created in one millisecond increase by one in the random part." : "Not monotonic: values created in one millisecond have no defined order."}
type ${C} struct {
	mu     sync.Mutex
	lastMs int64
	digits [randomLength]byte // one 5-bit digit per entry
}

// Next returns a new ULID for the current time (or for ms when it is not negative).
func (g *${C}) Next(ms int64) (string, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if ms < 0 {
		ms = time.Now().UnixMilli()
	}
	if ms > maxTime {
		return "", errors.New("timestamp must fit in 48 bits")
	}
${
  mono
    ? `	if ms <= g.lastMs && g.lastMs > 0 {
		ms = g.lastMs
		i := randomLength - 1
		for i >= 0 && g.digits[i] == 31 {
			g.digits[i] = 0
			i--
		}
		if i < 0 {
			return "", errors.New("ULID random part overflowed within one millisecond")
		}
		g.digits[i]++
	} else if err := g.fill(); err != nil {
		return "", err
	}`
    : `	if err := g.fill(); err != nil {
		return "", err
	}`
}
	g.lastMs = ms
	var sb strings.Builder
	for i := timeLength - 1; i >= 0; i-- {
		sb.WriteByte(encoding[(ms>>(5*i))&31])
	}
	for _, d := range g.digits {
		sb.WriteByte(encoding[d])
	}
	return sb.String(), nil
}

func (g *${C}) fill() error {
	var b [randomLength]byte
	if _, err := rand.Read(b[:]); err != nil {
		return err
	}
	for i, v := range b {
		g.digits[i] = v & 31 // 256 is a multiple of 32, so no bias
	}
	return nil
}`).join("\n");
  }
}

// -------------------------------------------------------------------------------------------------------------------- Nano ID
export function nanoid(a: AlgoOpts): string {
  const C = a.className;
  const alphabet = JSON.stringify(a.alphabet);
  switch (a.lang) {
    case "javascript":
    case "typescript": {
      const ts = a.lang === "typescript";
      const T = (t: string) => (ts ? t : "");
      return L(`
const ALPHABET = ${alphabet};
const DEFAULT_SIZE = ${a.size};
// Smallest 2^k - 1 that covers the alphabet: bytes above it are rejected so every character is equally likely (no modulo bias).
const MASK = (2 << (31 - Math.clz32((ALPHABET.length - 1) | 1))) - 1;

/** Nano ID style random string: ${a.size} characters of ${new Set(a.alphabet).size} symbols is about ${(a.size * Math.log2(new Set(a.alphabet).size)).toFixed(1)} bits. */
export function ${C}(size${T(": number")} = DEFAULT_SIZE)${T(": string")} {
  if (!Number.isInteger(size) || size < 1 || size > 4096) throw new RangeError("size must be 1..4096");
  const step = Math.ceil((1.6 * MASK * size) / ALPHABET.length);
  let id = "";
  while (id.length < size) {
    const bytes = crypto.getRandomValues(new Uint8Array(step));
    for (let i = 0; i < step && id.length < size; i += 1) id += ALPHABET[bytes[i] & MASK] ?? "";
  }
  return id;
}`).join("\n");
    }
    case "python":
      return L(`
import secrets

ALPHABET = ${alphabet}
DEFAULT_SIZE = ${a.size}
# Smallest 2^k - 1 that covers the alphabet: bytes above it are rejected so every character is equally likely (no modulo bias).
_MASK = (2 << ((len(ALPHABET) - 1).bit_length() - 1)) - 1


def ${C}(size: int = DEFAULT_SIZE) -> str:
    """Nano ID style random string: ${a.size} characters of ${new Set(a.alphabet).size} symbols is about ${(a.size * Math.log2(new Set(a.alphabet).size)).toFixed(1)} bits."""
    if not 1 <= size <= 4096:
        raise ValueError("size must be 1..4096")
    step = -(-(16 * _MASK * size) // (10 * len(ALPHABET)))  # ceil(1.6 * mask * size / alphabet length)
    out: list[str] = []
    while len(out) < size:
        for b in secrets.token_bytes(step):
            if (b & _MASK) < len(ALPHABET):
                out.append(ALPHABET[b & _MASK])
                if len(out) == size:
                    break
    return "".join(out)`).join("\n");
    case "java":
      return L(`
import java.security.SecureRandom;

/** Nano ID style random strings: ${a.size} characters of ${new Set(a.alphabet).size} symbols is about ${(a.size * Math.log2(new Set(a.alphabet).size)).toFixed(1)} bits. */
public final class ${C} {
    private static final char[] ALPHABET = ${alphabet}.toCharArray();
    private static final int DEFAULT_SIZE = ${a.size};
    // Smallest 2^k - 1 that covers the alphabet: bytes above it are rejected so every character is equally likely (no modulo bias).
    private static final int MASK = (2 << (31 - Integer.numberOfLeadingZeros((ALPHABET.length - 1) | 1))) - 1;
    private static final SecureRandom RANDOM = new SecureRandom();

    private ${C}() {}

    public static String next() {
        return next(DEFAULT_SIZE);
    }

    public static String next(int size) {
        if (size < 1 || size > 4096) throw new IllegalArgumentException("size must be 1..4096");
        int step = (int) Math.ceil(1.6 * MASK * size / ALPHABET.length);
        StringBuilder id = new StringBuilder(size);
        byte[] bytes = new byte[step];
        while (id.length() < size) {
            RANDOM.nextBytes(bytes);
            for (int i = 0; i < step && id.length() < size; i++) {
                int index = bytes[i] & MASK;
                if (index < ALPHABET.length) id.append(ALPHABET[index]);
            }
        }
        return id.toString();
    }
}`).join("\n");
    case "go":
      return L(`
import (
	"crypto/rand"
	"errors"
	"math/bits"
)

const (
	alphabet    = ${alphabet}
	defaultSize = ${a.size}
)

// mask is the smallest 2^k - 1 that covers the alphabet: bytes above it are rejected so every character is equally likely.
var mask = (2 << (bits.Len(uint(len(alphabet)-1|1)) - 1)) - 1

// ${C} returns a Nano ID style random string of size characters (defaultSize when size is 0).
func ${C}(size int) (string, error) {
	if size == 0 {
		size = defaultSize
	}
	if size < 1 || size > 4096 {
		return "", errors.New("size must be 1..4096")
	}
	step := (16*mask*size + 10*len(alphabet) - 1) / (10 * len(alphabet)) // ceil(1.6 * mask * size / len(alphabet))
	id := make([]byte, 0, size)
	buf := make([]byte, step)
	for len(id) < size {
		if _, err := rand.Read(buf); err != nil {
			return "", err
		}
		for _, b := range buf {
			if idx := int(b) & mask; idx < len(alphabet) {
				id = append(id, alphabet[idx])
				if len(id) == size {
					break
				}
			}
		}
	}
	return string(id), nil
}`).join("\n");
  }
}

// ------------------------------------------------------------------------------------------------- worker id registry
export function registry(a: AlgoOpts): string {
  const sql = [
    "Lease-table pattern (any SQL database), for fleets where ids must be handed out automatically:",
    "  CREATE TABLE worker_lease (worker_id INTEGER PRIMARY KEY, owner VARCHAR(100) NOT NULL, lease_expires_at TIMESTAMP NOT NULL);",
    "  Claim: UPDATE worker_lease SET owner = :me, lease_expires_at = :newExpiry WHERE worker_id = :id AND (owner = :me OR lease_expires_at < :now);",
    "  A row count of 1 means the id is yours; renew before the lease ends and stop generating IDs when a renewal fails.",
    "A worker id may only be reused after the previous owner has stopped, otherwise two workers can create the same ID.",
  ];
  const c = (prefix: string) => sql.map((l) => `${prefix}${l}`).join("\n");
  switch (a.lang) {
    case "javascript":
    case "typescript": {
      const T = (t: string) => (a.lang === "typescript" ? t : "");
      return L(`
${c("// ")}
export ${T("interface WorkerIdRegistry { acquire(): number }\nexport ")}class EnvWorkerIdRegistry${T(" implements WorkerIdRegistry")} {
  constructor(${T("private readonly ")}name${T(": string")} = "WORKER_ID", ${T("private readonly ")}env${T(": Record<string, string | undefined>")} = process.env) {}

  /** Reads the worker id (0..1023) from an environment variable that your deployment sets once per instance. */
  acquire()${T(": number")} {
    const raw = this.env[this.name];
    const id = Number(raw);
    if (raw === undefined || raw.trim() === "" || !Number.isInteger(id) || id < 0 || id > 1023) throw new Error(this.name + " must be an integer from 0 to 1023");
    return id;
  }
}`).join("\n");
    }
    case "python":
      return L(`
${c("# ")}
import os
from typing import Protocol


class WorkerIdRegistry(Protocol):
    def acquire(self) -> int: ...


class EnvWorkerIdRegistry:
    def __init__(self, name: str = "WORKER_ID") -> None:
        self._name = name

    def acquire(self) -> int:
        """Reads the worker id (0..1023) from an environment variable that your deployment sets once per instance."""
        raw = os.environ.get(self._name, "")
        if not raw.strip().isdigit() or not 0 <= int(raw) <= 1023:
            raise ValueError(f"{self._name} must be an integer from 0 to 1023")
        return int(raw)`).join("\n");
    case "java":
      return L(`
${c("// ")}
public interface WorkerIdRegistry {
    long acquire();
}

public final class EnvWorkerIdRegistry implements WorkerIdRegistry {
    private final String name;

    public EnvWorkerIdRegistry(String name) {
        this.name = name;
    }

    /** Reads the worker id (0..1023) from an environment variable that your deployment sets once per instance. */
    @Override
    public long acquire() {
        String raw = System.getenv(name);
        try {
            long id = Long.parseLong(raw == null ? "" : raw.trim());
            if (id >= 0 && id <= 1023) return id;
        } catch (NumberFormatException ignored) {
            // falls through to the error below
        }
        throw new IllegalStateException(name + " must be an integer from 0 to 1023");
    }
}`).join("\n");
    case "go":
      return L(`
${c("// ")}
import (
	"fmt"
	"os"
	"strconv"
)

// WorkerIDRegistry hands out the worker id of this process.
type WorkerIDRegistry interface {
	Acquire() (int64, error)
}

// EnvWorkerIDRegistry reads the worker id (0..1023) from an environment variable that your deployment sets once per instance.
type EnvWorkerIDRegistry struct{ Name string }

func (r EnvWorkerIDRegistry) Acquire() (int64, error) {
	id, err := strconv.ParseInt(os.Getenv(r.Name), 10, 64)
	if err != nil || id < 0 || id > 1023 {
		return 0, fmt.Errorf("%s must be an integer from 0 to 1023", r.Name)
	}
	return id, nil
}`).join("\n");
  }
}
