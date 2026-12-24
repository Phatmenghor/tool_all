/* Nano ID (github.com/ai/nanoid): unbiased random characters from a URL-safe alphabet, 21 characters by default. */
import { randomString } from "../bytes";
import { fail } from "../errors";
import { alphabetChars } from "./common";

export const NANO_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
export const NANO_DEFAULT_SIZE = 21;
export const NANO_MAX_SIZE = 1024;
export const NANO_URL_RE = /^[A-Za-z0-9_-]+$/;

export function nanoid(size = NANO_DEFAULT_SIZE, alphabet = NANO_ALPHABET): string {
  if (!Number.isInteger(size) || size < 1 || size > NANO_MAX_SIZE) fail("invalidRange");
  alphabetChars(alphabet);
  return randomString(alphabet, size);
}

/** Entropy of one value in bits. */
export const nanoBits = (size: number, alphabetLength: number): number => size * Math.log2(alphabetLength);
