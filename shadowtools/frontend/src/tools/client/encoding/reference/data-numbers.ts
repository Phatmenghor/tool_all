/* Reference data: ASCII, binary, octal, hexadecimal, number-base conversion, endianness and byte order marks. */
import { e, hex2, sec, table, type Entry, type Section } from "./data";

const C0: [string, string, string][] = [
  ["NUL", "Null", "តួអក្សរទទេ"],
  ["SOH", "Start of Heading", "ចាប់ផ្ដើមបឋមកថា"],
  ["STX", "Start of Text", "ចាប់ផ្ដើមអត្ថបទ"],
  ["ETX", "End of Text", "ចុងអត្ថបទ"],
  ["EOT", "End of Transmission (Ctrl+D ends input on Unix)", "ចុងការបញ្ជូន (Ctrl+D បញ្ចប់ការបញ្ចូលលើ Unix)"],
  ["ENQ", "Enquiry", "សំណួរ"],
  ["ACK", "Acknowledge", "ទទួលស្គាល់"],
  ["BEL", "Bell (alert)", "សំឡេងរោទ៍"],
  ["BS", "Backspace", "លុបថយក្រោយ"],
  ["HT", "Horizontal Tab", "tab ផ្ដេក"],
  ["LF", "Line Feed (Unix line ending)", "ចុះបន្ទាត់ (ចុងបន្ទាត់ Unix)"],
  ["VT", "Vertical Tab", "tab បញ្ឈរ"],
  ["FF", "Form Feed (new page)", "ទំព័រថ្មី"],
  ["CR", "Carriage Return (CRLF is the Windows line ending)", "ត្រឡប់ដើមបន្ទាត់ (CRLF ជាចុងបន្ទាត់ Windows)"],
  ["SO", "Shift Out", "ប្ដូរចេញ"],
  ["SI", "Shift In", "ប្ដូរចូល"],
  ["DLE", "Data Link Escape", "គេចតំណទិន្នន័យ"],
  ["DC1", "Device Control 1 (XON, resume flow)", "បញ្ជាឧបករណ៍ ១ (XON បន្តលំហូរ)"],
  ["DC2", "Device Control 2", "បញ្ជាឧបករណ៍ ២"],
  ["DC3", "Device Control 3 (XOFF, pause flow)", "បញ្ជាឧបករណ៍ ៣ (XOFF ផ្អាកលំហូរ)"],
  ["DC4", "Device Control 4", "បញ្ជាឧបករណ៍ ៤"],
  ["NAK", "Negative Acknowledge", "មិនទទួលស្គាល់"],
  ["SYN", "Synchronous Idle", "សមកាលកម្មទំនេរ"],
  ["ETB", "End of Transmission Block", "ចុងប្លុកបញ្ជូន"],
  ["CAN", "Cancel", "បោះបង់"],
  ["EM", "End of Medium", "ចុងមេឌៀ"],
  ["SUB", "Substitute (Ctrl+Z is end-of-file on DOS/Windows)", "ជំនួស (Ctrl+Z ជាចុងឯកសារលើ DOS/Windows)"],
  ["ESC", "Escape (starts ANSI escape sequences)", "Escape (ចាប់ផ្ដើមលំដាប់ ANSI escape)"],
  ["FS", "File Separator", "សញ្ញាញែកឯកសារ"],
  ["GS", "Group Separator", "សញ្ញាញែកក្រុម"],
  ["RS", "Record Separator", "សញ្ញាញែកកំណត់ត្រា"],
  ["US", "Unit Separator", "សញ្ញាញែកឯកតា"],
];

const PUNCT = `
Space|ចន្លោះ
Exclamation mark|សញ្ញាឧទាន
Quotation mark (double quote)|សញ្ញាសម្រង់ទ្វេ
Number sign (hash)|សញ្ញា # (hash)
Dollar sign|សញ្ញាដុល្លារ
Percent sign|សញ្ញាភាគរយ
Ampersand|សញ្ញា & (ampersand)
Apostrophe (single quote)|សញ្ញាសម្រង់ទោល (apostrophe)
Left parenthesis|វង់ក្រចកបើក
Right parenthesis|វង់ក្រចកបិទ
Asterisk|ផ្កាយ
Plus sign|សញ្ញាបូក
Comma|ក្បៀស
Hyphen-minus|សញ្ញាដក (hyphen-minus)
Full stop (period)|ចុច
Solidus (slash)|ស្លាស
Colon|ចុចពីរ
Semicolon|ចុចក្បៀស
Less-than sign|សញ្ញាតូចជាង
Equals sign|សញ្ញាស្មើ
Greater-than sign|សញ្ញាធំជាង
Question mark|សញ្ញាសួរ
Commercial at|សញ្ញា @ (at)
Left square bracket|ដង្កៀបបួនជ្រុងបើក
Reverse solidus (backslash)|ស្លាសថយក្រោយ (backslash)
Right square bracket|ដង្កៀបបួនជ្រុងបិទ
Circumflex accent (caret)|សញ្ញា ^ (caret)
Low line (underscore)|បន្ទាត់ក្រោម (underscore)
Grave accent (backtick)|សញ្ញា backtick
Left curly bracket|ដង្កៀបអង្កាញ់បើក
Vertical line (pipe)|បន្ទាត់បញ្ឈរ (pipe)
Right curly bracket|ដង្កៀបអង្កាញ់បិទ
Tilde|សញ្ញា ~ (tilde)`;

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const radixNote = (n: number): string =>
  `dec ${n}  hex ${hex2(n)}  oct ${n.toString(8).padStart(3, "0")}  bin ${n.toString(2).padStart(8, "0")}`;

function asciiPrintable(): Entry[] {
  const punct = new Map<number, [string, string]>();
  const codes = [...range(32, 47), ...range(58, 64), ...range(91, 96), ...range(123, 126)];
  PUNCT.split("\n")
    .filter(Boolean)
    .forEach((l, i) => {
      const [en, kh] = l.split("|");
      punct.set(codes[i], [en, kh]);
    });
  const out: Entry[] = [];
  for (let c = 32; c < 127; c++) {
    const ch = String.fromCharCode(c);
    let en: string;
    let kh: string;
    if (c >= 48 && c <= 57) [en, kh] = [`Digit ${ch}`, `ខ្ទង់ ${ch}`];
    else if (c >= 65 && c <= 90) [en, kh] = [`Latin capital letter ${ch}`, `អក្សរឡាតាំងធំ ${ch}`];
    else if (c >= 97 && c <= 122) [en, kh] = [`Latin small letter ${ch}`, `អក្សរឡាតាំងតូច ${ch}`];
    else [en, kh] = punct.get(c) ?? ["", ""];
    out.push(e(c === 32 ? "SP" : ch, en, kh, ch, radixNote(c)));
  }
  return out;
}

function asciiControls(): Entry[] {
  const list = C0.map(([abbr, en, kh], i) =>
    e(
      abbr,
      en,
      kh,
      `Ctrl+${String.fromCharCode(64 + i)}${i === 9 ? " / Tab" : i === 13 ? " / Enter" : ""}`.replace(/^Ctrl\+@/, "Ctrl+@"),
      radixNote(i),
    ),
  );
  list.push(e("DEL", "Delete (all seven bits set)", "លុប (ប៊ីតទាំងប្រាំពីរជា 1)", "Ctrl+?", radixNote(127)));
  return list;
}

const bin = (n: number, w: number): string => n.toString(2).padStart(w, "0");

function numberTable(radix: number, from: number, to: number): Entry[] {
  const out: Entry[] = [];
  for (let n = from; n <= to; n++) {
    const ch = n >= 32 && n < 127 ? String.fromCharCode(n) : "";
    out.push(
      e(
        String(n),
        `${n} = ${n.toString(radix).toUpperCase()} (base ${radix})`,
        `${n} = ${n.toString(radix).toUpperCase()} (មូលដ្ឋាន ${radix})`,
        ch,
        `bin ${bin(n, 8)}  oct ${n.toString(8)}  hex ${hex2(n)}`,
      ),
    );
  }
  return out;
}

export const asciiSections: Section[] = [
  sec("control", "Control characters (0-31 and 127)", "តួអក្សរគ្រប់គ្រង (0-31 និង 127)", asciiControls()),
  sec("printable", "Printable characters (32-126)", "តួអក្សរបោះពុម្ពបាន (32-126)", asciiPrintable()),
  sec(
    "tips",
    "Patterns and history",
    "លំនាំ និងប្រវត្តិ",
    table(`
Case bit|Upper and lower case letters differ only in bit 5 (0x20): 'A' is 0x41, 'a' is 0x61.|អក្សរធំ និងតូចខុសគ្នាត្រឹមប៊ីតទី 5 (0x20)៖ 'A' គឺ 0x41, 'a' គឺ 0x61។|A=0x41 a=0x61|XOR with 0x20 flips case
Digits|The digits '0'-'9' are 0x30-0x39, so the value of a digit is the code minus 0x30.|ខ្ទង់ '0'-'9' គឺ 0x30-0x39 ដូច្នេះតម្លៃខ្ទង់ស្មើកូដដកនឹង 0x30។|'7' - '0' = 7|
7 bits|ASCII is a 7-bit code (128 values, 0-127, RFC 20 / ANSI X3.4-1968); the eighth bit was used for parity or extensions.|ASCII ជាកូដ 7 ប៊ីត (128 តម្លៃ 0-127, RFC 20 / ANSI X3.4-1968) ប៊ីតទី 8 ត្រូវបានប្រើជា parity ឬផ្នែកបន្ថែម។||
Line endings|Unix and macOS use LF (0x0A), Windows uses CR LF (0x0D 0x0A), classic Mac OS used CR.|Unix និង macOS ប្រើ LF (0x0A) Windows ប្រើ CR LF (0x0D 0x0A) Mac OS បុរាណប្រើ CR។||
Ctrl codes|Ctrl+letter produces the control code letter - 0x40 (Ctrl+A = 0x01, Ctrl+M = CR, Ctrl+I = Tab).|Ctrl+អក្សរ បង្កើតកូដ control = អក្សរ - 0x40 (Ctrl+A = 0x01, Ctrl+M = CR, Ctrl+I = Tab)។||
Extended ASCII|"Extended ASCII" is not one standard: ISO-8859-1, Windows-1252, IBM code page 437 and others all use 128-255 differently. UTF-8 keeps 0-127 identical to ASCII.|"ASCII ពង្រីក" មិនមែនស្តង់ដារតែមួយទេ៖ ISO-8859-1, Windows-1252, IBM code page 437 ។ល។ ប្រើ 128-255 ខុសៗគ្នា។ UTF-8 រក្សា 0-127 ដូច ASCII ។||
Not Unicode|Every ASCII text is valid UTF-8 byte for byte, but not every byte string above 127 is.|អត្ថបទ ASCII ទាំងអស់ជា UTF-8 ត្រឹមត្រូវបៃទល់បៃ ប៉ុន្តែខ្សែបៃលើស 127 មិនមែនទាំងអស់ទេ។||
`),
  ),
];

const POW = Array.from({ length: 17 }, (_, i) =>
  e(
    `2^${i}`,
    `2^${i} = ${2 ** i}${i === 10 ? " (1 KiB)" : i === 16 ? " (64 Ki)" : ""}`,
    `2^${i} = ${2 ** i}${i === 10 ? " (1 KiB)" : i === 16 ? " (64 Ki)" : ""}`,
    `0x${(2 ** i).toString(16).toUpperCase()}`,
    `${i + 1} bit${i ? "s" : ""} needed for ${2 ** i}`,
  ),
);

export const binarySections: Section[] = [
  sec(
    "concepts",
    "Concepts",
    "គោលគំនិត",
    table(`
Bit|A binary digit: 0 or 1. The smallest unit of information.|ខ្ទង់ប្រព័ន្ធគោល ២៖ 0 ឬ 1។ ឯកតាព័ត៌មានតូចបំផុត។|1|
Nibble|4 bits, exactly one hexadecimal digit (0-15).|4 ប៊ីត ស្មើមួយខ្ទង់ hexadecimal (0-15)។|1010 = A|
Byte (octet)|8 bits, values 0-255. The unit all encodings in this tool set work on.|8 ប៊ីត តម្លៃ 0-255។ ឯកតាដែលការអ៊ិនកូដទាំងអស់ក្នុងឧបករណ៍នេះធ្វើការលើ។|01000001 = 65 = 'A'|
Positional value|Each bit is worth a power of two: the rightmost is 2^0, then 2^1, 2^2 ... Add the values of the 1 bits.|ប៊ីតនីមួយៗមានតម្លៃជាស្វ័យគុណនៃ 2៖ ស្ដាំបំផុតគឺ 2^0 បន្ទាប់មក 2^1, 2^2 ... បូកតម្លៃនៃប៊ីត 1។|1011 = 8+2+1 = 11|
MSB / LSB|Most and least significant bit: the leftmost and rightmost bit of a number.|ប៊ីតសំខាន់បំផុត និងតិចបំផុត៖ ប៊ីតឆ្វេងបំផុត និងស្ដាំបំផុតនៃលេខ។||
Prefix|0b marks a binary literal in C++14, Java 7+, JavaScript, Python, Rust, Go; %b / 0B variants also exist.|0b បង្ហាញ literal ប្រព័ន្ធគោល ២ ក្នុង C++14, Java 7+, JavaScript, Python, Rust, Go។|0b1010 = 10|
Grouping|Write binary in groups of 4 (nibbles) or 8 (bytes) bits to read it.|សរសេរ binary ជាក្រុម 4 (nibble) ឬ 8 (បៃ) ប៊ីតដើម្បីងាយអាន។|0100 0001|
Decimal to binary|Divide by 2 repeatedly and read the remainders from last to first.|ចែកនឹង 2 ម្ដងហើយម្ដងទៀត ហើយអានសំណល់ពីចុងដល់ដើម។|13: 13/2=6 r1, 6/2=3 r0, 3/2=1 r1, 1/2=0 r1 -> 1101|
Binary to decimal|Multiply each bit by its power of two and add.|គុណប៊ីតនីមួយៗនឹងស្វ័យគុណនៃ 2 ហើយបូក។|1101 = 8+4+0+1 = 13|
Binary to hex|Group the bits in fours from the right and write each group as one hex digit.|ដាក់ប៊ីតជាក្រុមបួនពីស្ដាំ ហើយសរសេរក្រុមនីមួយៗជាខ្ទង់ hex មួយ។|1111 0000 = F0|
Binary to octal|Group the bits in threes from the right; each group is one octal digit.|ដាក់ប៊ីតជាក្រុមបីពីស្ដាំ ក្រុមនីមួយៗជាខ្ទង់ octal មួយ។|011 101 = 35|
Bitwise operators|AND &, OR (pipe), XOR ^, NOT ~, shifts << and >>. Shifting left by n multiplies by 2^n.|AND &, OR (pipe), XOR ^, NOT ~, shift << និង >>។ shift ឆ្វេង n គុណនឹង 2^n។|1 << 3 = 8|
`),
  ),
  sec(
    "twos-complement",
    "Signed numbers and two's complement",
    "លេខមានសញ្ញា និង two's complement",
    table(`
Two's complement|Negative numbers are stored as 2^n minus the magnitude: invert all bits and add 1. The top bit is the sign.|លេខអវិជ្ជមានត្រូវរក្សាទុកជា 2^n ដកនឹងទំហំ៖ បញ្ច្រាសប៊ីតទាំងអស់ហើយបូក 1។ ប៊ីតខាងលើជាសញ្ញា។|-5 in 8 bits: 00000101 -> 11111010 -> 11111011|
8-bit range|int8: -128 to 127; uint8: 0 to 255.|int8៖ -128 ដល់ 127 ហើយ uint8៖ 0 ដល់ 255។|0x80 = -128, 0xFF = -1|
16-bit range|int16: -32768 to 32767; uint16: 0 to 65535.|int16៖ -32768 ដល់ 32767 ហើយ uint16៖ 0 ដល់ 65535។||
32-bit range|int32: -2147483648 to 2147483647; uint32: 0 to 4294967295.|int32៖ -2147483648 ដល់ 2147483647 ហើយ uint32៖ 0 ដល់ 4294967295។||
64-bit range|int64: -9223372036854775808 to 9223372036854775807. JavaScript numbers are exact only to 2^53-1; use BigInt above that.|int64៖ -9223372036854775808 ដល់ 9223372036854775807។ លេខ JavaScript ត្រឹមត្រូវតែដល់ 2^53-1 ប្រើ BigInt លើសពីនេះ។||
Sign extension|To widen a signed value, copy the sign bit into the new high bits.|ដើម្បីពង្រីកតម្លៃមានសញ្ញា ចម្លងប៊ីតសញ្ញាទៅប៊ីតខ្ពស់ថ្មី។|8-bit 0xFF (-1) -> 16-bit 0xFFFF|
Overflow|Adding past the top of the range wraps around (127 + 1 = -128 in int8).|ការបូកហួសដែនកំណត់ត្រូវបានវិលជុំវិញ (127 + 1 = -128 ក្នុង int8)។||
Sign-magnitude|An older scheme: one sign bit plus magnitude, which has both +0 and -0. IEEE 754 floats still use it.|របៀបចាស់៖ ប៊ីតសញ្ញាមួយ បូកទំហំ ដែលមានទាំង +0 និង -0។ ចំនួនទសភាគ IEEE 754 នៅតែប្រើវា។||
`),
  ),
  sec("powers", "Powers of two", "ស្វ័យគុណនៃ 2", POW),
  sec(
    "table",
    "Decimal 0-255 in binary",
    "ទសភាគ 0-255 ជា binary",
    Array.from({ length: 256 }, (_, n) =>
      e(
        String(n),
        `${n} = ${bin(n, 8)}`,
        `${n} = ${bin(n, 8)}`,
        n >= 32 && n < 127 ? String.fromCharCode(n) : "",
        `hex ${hex2(n)}  oct ${n.toString(8)}`,
      ),
    ),
  ),
];

export const octalSections: Section[] = [
  sec(
    "concepts",
    "Concepts",
    "គោលគំនិត",
    table(`
Base 8|Octal uses the digits 0-7; each digit is exactly three bits.|Octal ប្រើខ្ទង់ 0-7 ហើយខ្ទង់នីមួយៗស្មើបីប៊ីតយ៉ាងពិតប្រាកដ។|0o17 = 15|
Prefixes|0o17 (JavaScript, Python, Rust, Swift), leading 0 (C, older JavaScript, Java: 017), \\017 inside strings, 17q in some assemblers.|0o17 (JavaScript, Python, Rust, Swift) ការចាប់ផ្ដើមដោយ 0 (C, JavaScript ចាស់, Java៖ 017) \\017 ក្នុងខ្សែ។|017 = 15|A leading 0 is a classic bug: 010 is 8, not 10
Unix permissions|chmod uses three octal digits: owner, group, others. r=4, w=2, x=1.|chmod ប្រើបីខ្ទង់ octal៖ ម្ចាស់ ក្រុម អ្នកដទៃ។ r=4, w=2, x=1។|755 = rwxr-xr-x, 644 = rw-r--r--|
Setuid bits|A fourth leading digit holds setuid (4), setgid (2) and sticky (1).|ខ្ទង់ទីបួនខាងមុខផ្ទុក setuid (4), setgid (2) និង sticky (1)។|1777 = sticky /tmp|
Octal escapes|C, Java and JSON-like languages allow \\ooo escapes in strings (up to three digits, max \\377 in C).|C, Java ជាដើមអនុញ្ញាត escape \\ooo ក្នុងខ្សែ (រហូតដល់បីខ្ទង់ អតិបរមា \\377 ក្នុង C)។|\\101 = 'A'|JSON itself does not allow octal escapes
Octal to decimal|Multiply each digit by a power of 8 and add.|គុណខ្ទង់នីមួយៗនឹងស្វ័យគុណនៃ 8 ហើយបូក។|755 = 7*64 + 5*8 + 5 = 493|
Decimal to octal|Divide by 8 repeatedly and read the remainders backwards.|ចែកនឹង 8 ម្ដងហើយម្ដងទៀត ហើយអានសំណល់ថយក្រោយ។|100 -> 144|
Octal to binary|Replace each digit with its 3-bit group.|ជំនួសខ្ទង់នីមួយៗដោយក្រុម 3 ប៊ីត។|75 = 111 101|
Octal to hex|Go through binary: regroup the bits from threes to fours.|ឆ្លងកាត់ binary៖ ដាក់ប៊ីតឡើងវិញពីបីទៅបួន។|377 = 11111111 = FF|
Why octal faded|Hex fits 8-bit bytes (2 digits) while octal needs 3 digits for a byte; octal survives in permissions and legacy escapes.|Hex សមនឹងបៃ 8 ប៊ីត (2 ខ្ទង់) ចំណែក octal ត្រូវការ 3 ខ្ទង់ក្នុងមួយបៃ octal នៅសល់ក្នុងសិទ្ធិ និង escape ចាស់។||
`),
  ),
  sec("table", "Decimal 0-255 in octal", "ទសភាគ 0-255 ជា octal", numberTable(8, 0, 255)),
];

export const hexSections: Section[] = [
  sec(
    "digits",
    "Digits 0-F",
    "ខ្ទង់ 0-F",
    Array.from({ length: 16 }, (_, i) => e(i.toString(16).toUpperCase(), `Value ${i}`, `តម្លៃ ${i}`, bin(i, 4), `oct ${i.toString(8)}`)),
  ),
  sec(
    "concepts",
    "Concepts",
    "គោលគំនិត",
    table(`
Base 16|Hexadecimal has 16 digits: 0-9 and A-F (case-insensitive). One digit is 4 bits, one byte is exactly two digits.|Hexadecimal មាន 16 ខ្ទង់៖ 0-9 និង A-F (មិនប្រកាន់អក្សរធំតូច)។ មួយខ្ទង់ស្មើ 4 ប៊ីត មួយបៃស្មើពីរខ្ទង់ពិតប្រាកដ។|FF = 255|
Prefixes|0x (C, Java, JavaScript, Python), \\x inside strings, # for CSS colours, U+ for Unicode, $ in Pascal/assembly, &H in Basic.|0x (C, Java, JavaScript, Python) \\x ក្នុងខ្សែ # សម្រាប់ពណ៌ CSS U+ សម្រាប់ Unicode។|0x1F600 = U+1F600|
Case|Both a-f and A-F are valid; RFC 4648 Base16 and percent-encoding hex (RFC 3986) prefer upper case, most dump tools use lower case.|ទាំង a-f និង A-F ត្រឹមត្រូវ។ Base16 តាម RFC 4648 និង percent-encoding ចូលចិត្តអក្សរធំ ឧបករណ៍ dump ភាគច្រើនប្រើអក្សរតូច។||
Byte pairs|Always write bytes with two digits: 0x0A, not 0xA. Odd-length hex is a common error.|សរសេរបៃជាមួយពីរខ្ទង់ជានិច្ច៖ 0x0A មិនមែន 0xA។ hex ប្រវែងសេសជាកំហុសទូទៅ។||
Hex to decimal|Multiply each digit by a power of 16 and add.|គុណខ្ទង់នីមួយៗនឹងស្វ័យគុណនៃ 16 ហើយបូក។|0x1F = 1*16 + 15 = 31|
Decimal to hex|Divide by 16 repeatedly and read the remainders backwards.|ចែកនឹង 16 ម្ដងហើយម្ដងទៀត ហើយអានសំណល់ថយក្រោយ។|255 -> FF|
Hex to binary|Replace each digit by its 4-bit group.|ជំនួសខ្ទង់នីមួយៗដោយក្រុម 4 ប៊ីត។|A5 = 1010 0101|
Colours|#RRGGBB is three bytes; #RGB is shorthand where each digit is doubled; #RRGGBBAA adds alpha.|#RRGGBB ជាបីបៃ ហើយ #RGB ជាអក្សរកាត់ដែលខ្ទង់នីមួយៗត្រូវបានទ្វេដង #RRGGBBAA បន្ថែម alpha។|#FF8800 = rgb(255,136,0)|
Hex dump|Tools such as xxd and hexdump show the offset, hex bytes and an ASCII column.|ឧបករណ៍ដូច xxd និង hexdump បង្ហាញ offset បៃ hex និងជួរ ASCII។|00000000: 4865 6c6c 6f  Hello|
Hashes|SHA-256 is 32 bytes = 64 hex digits; MD5 is 16 bytes = 32 digits; SHA-1 is 20 bytes = 40 digits.|SHA-256 មាន 32 បៃ = 64 ខ្ទង់ hex MD5 មាន 16 បៃ = 32 ខ្ទង់ SHA-1 មាន 20 បៃ = 40 ខ្ទង់។||
Overhead|Hex doubles the size (100% overhead); Base64 adds about 33%.|Hex ធ្វើឲ្យទំហំទ្វេដង (overhead 100%) ហើយ Base64 បន្ថែមប្រហែល 33%។||
Magic numbers|File signatures are usually quoted in hex: PNG 89 50 4E 47, PDF 25 50 44 46, ZIP 50 4B 03 04.|ហត្ថលេខាឯកសារតែងសរសេរជា hex៖ PNG 89 50 4E 47, PDF 25 50 44 46, ZIP 50 4B 03 04។||
`),
  ),
  sec("table", "Decimal 0-255 in hexadecimal", "ទសភាគ 0-255 ជា hexadecimal", numberTable(16, 0, 255)),
];

const toBase = (n: number, b: number): string => n.toString(b).toUpperCase();
export const numberBaseSections: Section[] = [
  sec(
    "algorithms",
    "Conversion algorithms",
    "ក្បួនដោះស្រាយការបម្លែង",
    table(`
Any base to decimal|Sum digit * base^position, positions counted from 0 at the right (Horner's method: acc = acc * base + digit).|បូក ខ្ទង់ * មូលដ្ឋាន^ទីតាំង ទីតាំងរាប់ពី 0 នៅខាងស្ដាំ (វិធី Horner៖ acc = acc * base + digit)។|0x2F: 2*16 + 15 = 47|
Decimal to any base|Divide by the base, keep the remainder, repeat with the quotient until it is 0, then read the remainders backwards.|ចែកនឹងមូលដ្ឋាន រក្សាសំណល់ ធ្វើម្ដងទៀតជាមួយផលចែករហូតដល់ 0 បន្ទាប់មកអានសំណល់ថយក្រោយ។|47 -> 2F in base 16|
Power-of-two bases|Between 2, 4, 8 and 16 just regroup bits: 3 bits = 1 octal digit, 4 bits = 1 hex digit.|រវាង 2, 4, 8 និង 16 គ្រាន់តែដាក់ប៊ីតឡើងវិញ៖ 3 ប៊ីត = 1 ខ្ទង់ octal 4 ប៊ីត = 1 ខ្ទង់ hex។||
Digits above 9|Bases up to 36 use 0-9 then a-z (a=10 ... z=35); JavaScript parseInt and Number.toString support radix 2-36.|មូលដ្ឋានរហូតដល់ 36 ប្រើ 0-9 បន្ទាប់មក a-z (a=10 ... z=35)។ parseInt និង Number.toString របស់ JavaScript គាំទ្រ radix 2-36។|parseInt("zz", 36) = 1295|
Fractions|Convert the integer part as usual; for the fraction multiply by the base repeatedly and take the integer part each time. Many decimal fractions (0.1) repeat forever in binary.|បម្លែងផ្នែកគត់ជាធម្មតា ចំពោះប្រភាគ គុណនឹងមូលដ្ឋានម្ដងហើយម្ដងទៀត ហើយយកផ្នែកគត់រាល់ពេល។ ប្រភាគទសភាគជាច្រើន (0.1) កើតឡើងវិញមិនចេះចប់ក្នុង binary។|0.1 = 0.0001100110011...|
Negative numbers|Convert the magnitude and put the sign in front, or use two's complement for a fixed width.|បម្លែងទំហំ ហើយដាក់សញ្ញាខាងមុខ ឬប្រើ two's complement សម្រាប់ទទឹងថេរ។|-255 = -FF, int16 -255 = 0xFF01|
Leading zeros|Leading zeros do not change the value, but byte-oriented encodings (hex, Base58) keep or drop them on purpose.|សូន្យខាងមុខមិនប្ដូរតម្លៃទេ ប៉ុន្តែការអ៊ិនកូដតាមបៃ (hex, Base58) រក្សា ឬលុបវាដោយចេតនា។||
Big numbers|Beyond 2^53-1 JavaScript Number loses precision; BigInt(n).toString(radix) stays exact.|លើសពី 2^53-1 Number របស់ JavaScript បាត់ភាពត្រឹមត្រូវ BigInt(n).toString(radix) នៅតែត្រឹមត្រូវ។|BigInt("0xFFFFFFFFFFFFFFFF") = 18446744073709551615n|
Literal prefixes|0b binary, 0o octal, 0x hex; no prefix means decimal (a leading 0 means octal in C).|0b binary, 0o octal, 0x hex គ្មាន prefix មានន័យថាទសភាគ (0 ខាងមុខមានន័យថា octal ក្នុង C)។||
`),
  ),
  sec(
    "table",
    "Common values in bases 2, 8, 10 and 16",
    "តម្លៃទូទៅក្នុងមូលដ្ឋាន 2, 8, 10 និង 16",
    [
      0, 1, 2, 7, 8, 9, 10, 15, 16, 31, 32, 63, 64, 100, 127, 128, 255, 256, 511, 1000, 1023, 1024, 4095, 4096, 32767, 32768, 65535, 65536,
      1048575, 2147483647,
    ].map((n) =>
      e(
        String(n),
        `bin ${toBase(n, 2)}  oct ${toBase(n, 8)}  hex ${toBase(n, 16)}`,
        `bin ${toBase(n, 2)}  oct ${toBase(n, 8)}  hex ${toBase(n, 16)}`,
        `base 36: ${toBase(n, 36)}`,
        `base 32: ${toBase(n, 32)}`,
      ),
    ),
  ),
  sec(
    "digits",
    "Digit alphabets",
    "អក្សរខ្ទង់",
    table(`
Base 2|01|01||
Base 8|01234567|01234567||
Base 10|0123456789|0123456789||
Base 16|0123456789ABCDEF|0123456789ABCDEF||
Base 32 (JS)|0123456789abcdefghijklmnopqrstuv|0123456789abcdefghijklmnopqrstuv||This is Number.toString(32); RFC 4648 Base32 uses A-Z2-7 instead
Base 36|0123456789abcdefghijklmnopqrstuvwxyz|0123456789abcdefghijklmnopqrstuvwxyz|"Base36" short IDs|
`),
  ),
];

function endianExamples(): Entry[] {
  const rows: [string, number, number][] = [
    ["uint16 0x1234", 0x1234, 2],
    ["uint16 0x00FF", 0x00ff, 2],
    ["uint32 0x12345678", 0x12345678, 4],
    ["uint32 0x000001F4 (500)", 500, 4],
    ["uint32 0xDEADBEEF", 0xdeadbeef, 4],
  ];
  const out = rows.map(([label, v, size]) => {
    const dv = new DataView(new ArrayBuffer(size));
    const set = (le: boolean) => {
      if (size === 2) dv.setUint16(0, v, le);
      else dv.setUint32(0, v, le);
      return Array.from(new Uint8Array(dv.buffer), hex2).join(" ");
    };
    return e(
      label,
      `Big-endian: ${set(false)}   Little-endian: ${set(true)}`,
      `Big-endian៖ ${set(false)}   Little-endian៖ ${set(true)}`,
      `BE ${set(false)}`,
      `LE ${set(true)}`,
    );
  });
  const f = new DataView(new ArrayBuffer(4));
  f.setFloat32(0, 1, false);
  const be = Array.from(new Uint8Array(f.buffer), hex2).join(" ");
  f.setFloat32(0, 1, true);
  out.push(
    e(
      "float32 1.0",
      `Big-endian: ${be}   Little-endian: ${Array.from(new Uint8Array(f.buffer), hex2).join(" ")}`,
      `Big-endian៖ ${be}   Little-endian៖ ${Array.from(new Uint8Array(f.buffer), hex2).join(" ")}`,
      "IEEE 754 single",
      "The bytes of a float are swapped as a whole",
    ),
  );
  return out;
}

export const endianSections: Section[] = [
  sec(
    "concepts",
    "Concepts",
    "គោលគំនិត",
    table(`
Endianness|The order in which the bytes of a multi-byte number are stored or sent.|លំដាប់ដែលបៃនៃលេខច្រើនបៃត្រូវបានរក្សាទុក ឬបញ្ជូន។|0x12345678|
Big-endian|The most significant byte comes first (lowest address). Reads like a number written on paper: 12 34 56 78.|បៃសំខាន់បំផុតមកមុន (អាសយដ្ឋានទាបបំផុត)។ អានដូចលេខសរសេរលើក្រដាស៖ 12 34 56 78។|12 34 56 78|
Little-endian|The least significant byte comes first: 78 56 34 12. Used by x86, x86-64 and (by default) ARM and RISC-V.|បៃសំខាន់តិចបំផុតមកមុន៖ 78 56 34 12។ ប្រើដោយ x86, x86-64 និង (តាមលំនាំដើម) ARM និង RISC-V។|78 56 34 12|
Network byte order|Internet protocols (IP, TCP, UDP headers) use big-endian; htons/htonl and ntohs/ntohl convert.|ពិធីការអ៊ីនធឺណិត (header IP TCP UDP) ប្រើ big-endian ហើយ htons/htonl និង ntohs/ntohl បម្លែង។|port 80 = 00 50|
Host order|The byte order of the CPU you run on; most desktops, phones and servers are little-endian today.|លំដាប់បៃនៃ CPU ដែលអ្នកកំពុងប្រើ កុំព្យូទ័រ ទូរស័ព្ទ និងម៉ាស៊ីនមេភាគច្រើនបច្ចុប្បន្នជា little-endian។||
Bi-endian|Some CPUs (PowerPC, MIPS, ARM, RISC-V) can run in either mode.|CPU ខ្លះ (PowerPC, MIPS, ARM, RISC-V) អាចដំណើរការក្នុងរបៀបណាមួយ។||
Detect in JavaScript|new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 means little-endian.|new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 មានន័យថា little-endian។|true on x86|
DataView|DataView.getUint32(offset, littleEndian) reads with an explicit order; typed arrays use the host order, so use DataView for file and network formats.|DataView.getUint32(offset, littleEndian) អានដោយលំដាប់ច្បាស់លាស់ typed array ប្រើលំដាប់ host ដូច្នេះប្រើ DataView សម្រាប់ទម្រង់ឯកសារ និងបណ្ដាញ។||
Single bytes|A single byte has no endianness. UTF-8 is byte-oriented, so it has no byte order mark requirement.|បៃតែមួយគ្មាន endianness ទេ។ UTF-8 ផ្អែកលើបៃ ដូច្នេះមិនត្រូវការ byte order mark ទេ។||
Bit order|Byte order is not bit order: inside a byte, bit numbering and transmission order are separate conventions (serial lines commonly send the LSB first).|លំដាប់បៃមិនមែនលំដាប់ប៊ីតទេ៖ ក្នុងបៃមួយ ការដាក់លេខប៊ីត និងលំដាប់បញ្ជូនជាអនុសញ្ញាផ្សេងគ្នា (ខ្សែសៀរៀលតែងផ្ញើ LSB មុន)។||
UTF-16 and UTF-32|UTF-16LE/BE and UTF-32LE/BE differ only in byte order; a BOM (U+FEFF) at the start tells which one (FE FF = BE, FF FE = LE).|UTF-16LE/BE និង UTF-32LE/BE ខុសគ្នាត្រឹមលំដាប់បៃ BOM (U+FEFF) នៅដើមប្រាប់ថាមួយណា (FE FF = BE, FF FE = LE)។|U+0041 -> 00 41 (BE), 41 00 (LE)|
Mixed endian|Rare historical orders exist (PDP-11 middle-endian 34 12 78 56); some formats mix orders, for example a big-endian header with little-endian data.|មានលំដាប់ប្រវត្តិសាស្ត្រដ៏កម្រ (PDP-11 middle-endian 34 12 78 56) ទម្រង់ខ្លះលាយលំដាប់ ឧទាហរណ៍ header big-endian ជាមួយទិន្នន័យ little-endian។||
`),
  ),
  sec(
    "formats",
    "Byte order of common formats",
    "លំដាប់បៃនៃទម្រង់ទូទៅ",
    table(`
TCP / IP / UDP|Big-endian (network byte order)|Big-endian (លំដាប់បៃបណ្ដាញ)||
PNG, JPEG (EXIF mixed), GIF fields|PNG chunk lengths are big-endian; GIF integers are little-endian; JPEG markers are big-endian.|ប្រវែង chunk របស់ PNG ជា big-endian ចំនួនគត់ GIF ជា little-endian សញ្ញាសម្គាល់ JPEG ជា big-endian។||
BMP, WAV, ZIP, PE (.exe)|Little-endian|Little-endian (បៃតូចបំផុតមកមុន)||
ELF, TIFF|Either: the file header says which (TIFF starts with II = little, MM = big).|ណាមួយ៖ header ឯកសារប្រាប់ (TIFF ចាប់ផ្ដើមដោយ II = little, MM = big)។|49 49 2A 00 / 4D 4D 00 2A|
Java class files, Protocol Buffers fixed32|Java class: big-endian; protobuf fixed32/64 and doubles: little-endian.|Java class៖ big-endian ហើយ protobuf fixed32/64 និង double៖ little-endian។||
MessagePack, CBOR|Big-endian multi-byte integers|ចំនួនគត់ច្រើនបៃជា Big-endian||
WebAssembly, Bluetooth LE, USB|Little-endian|Little-endian (បៃតូចបំផុតមកមុន)||
UTF-16 in JavaScript|Strings are sequences of 16-bit code units; byte order only appears when you serialise them (TextEncoder always emits UTF-8).|ខ្សែជាលំដាប់ឯកតាកូដ 16 ប៊ីត លំដាប់បៃលេចឡើងតែពេលអ្នក serialise (TextEncoder បញ្ចេញ UTF-8 ជានិច្ច)។||
`),
  ),
  sec("examples", "Worked examples", "ឧទាហរណ៍លម្អិត", endianExamples()),
];

export const bomSections: Section[] = [
  sec(
    "table",
    "Byte order marks",
    "សញ្ញាសម្គាល់លំដាប់បៃ",
    table(`
UTF-8|Bytes EF BB BF (U+FEFF encoded in UTF-8). Not needed for byte order; only a signature.|បៃ EF BB BF (U+FEFF អ៊ិនកូដជា UTF-8)។ មិនត្រូវការសម្រាប់លំដាប់បៃ គ្រាន់តែជាហត្ថលេខា។|EF BB BF|Excel needs it to read UTF-8 CSV correctly
UTF-16BE|Bytes FE FF.|បៃ FE FF។|FE FF 00 41|Big-endian
UTF-16LE|Bytes FF FE.|បៃ FF FE។|FF FE 41 00|Little-endian; Windows "Unicode" text files
UTF-32BE|Bytes 00 00 FE FF.|បៃ 00 00 FE FF។|00 00 FE FF|
UTF-32LE|Bytes FF FE 00 00. It starts like the UTF-16LE BOM, so check four bytes first.|បៃ FF FE 00 00។ វាចាប់ផ្ដើមដូច BOM របស់ UTF-16LE ដូច្នេះត្រូវពិនិត្យបួនបៃមុន។|FF FE 00 00|Ambiguous with UTF-16LE followed by U+0000
UTF-7|Bytes 2B 2F 76 followed by 38, 39, 2B or 2F.|បៃ 2B 2F 76 តាមដោយ 38, 39, 2B ឬ 2F។|2B 2F 76 38|Obsolete and unsafe; do not use
UTF-1|Bytes F7 64 4C.|បៃ F7 64 4C។|F7 64 4C|Withdrawn
UTF-EBCDIC|Bytes DD 73 66 73.|បៃ DD 73 66 73។|DD 73 66 73|IBM mainframes
SCSU|Bytes 0E FE FF.|បៃ 0E FE FF។|0E FE FF|Simple compression scheme
BOCU-1|Bytes FB EE 28.|បៃ FB EE 28។|FB EE 28|
GB18030|Bytes 84 31 95 33.|បៃ 84 31 95 33។|84 31 95 33|Rarely present
`),
  ),
  sec(
    "guidance",
    "Practical guidance",
    "ការណែនាំជាក់ស្ដែង",
    table(`
What it is|The BOM is the character U+FEFF ZERO WIDTH NO-BREAK SPACE placed at the start of a stream to signal byte order and/or the encoding.|BOM គឺជាតួអក្សរ U+FEFF ZERO WIDTH NO-BREAK SPACE ដែលដាក់នៅដើមស្ទ្រីមដើម្បីបង្ហាញលំដាប់បៃ និង/ឬការអ៊ិនកូដ។|U+FEFF|
Why FFFE is not a character|U+FFFE is a noncharacter: if a decoder sees FF FE it is a swapped BOM, never text.|U+FFFE ជា noncharacter៖ បើ decoder ឃើញ FF FE វាជា BOM ដែលប្ដូរលំដាប់ មិនមែនអត្ថបទទេ។||
UTF-8 BOM|Allowed but not recommended by the Unicode Standard; Windows tools (Notepad, Excel) add or expect it, Unix tools and many parsers do not.|អនុញ្ញាតប៉ុន្តែមិនណែនាំដោយស្តង់ដារ Unicode ឧបករណ៍ Windows (Notepad, Excel) បន្ថែម ឬរំពឹងវា ឧបករណ៍ Unix និង parser ជាច្រើនមិនធ្វើទេ។||
JSON|RFC 8259: generators MUST NOT add a BOM; parsers MAY ignore one. Many parsers fail on it.|RFC 8259៖ អ្នកបង្កើតមិនត្រូវបន្ថែម BOM ទេ parser អាចមិនគិតវា។ parser ជាច្រើនបរាជ័យពេលមានវា។||
Shell and PHP|A BOM before #! breaks shell scripts; in PHP it is output before headers ("headers already sent").|BOM មុន #! បំបែក script សែល ហើយក្នុង PHP វាត្រូវបានបញ្ចេញមុន header ("headers already sent")។||
CSV in Excel|Excel opens UTF-8 CSV with the right characters only when the file starts with EF BB BF.|Excel បើក CSV UTF-8 ជាមួយតួអក្សរត្រឹមត្រូវ លុះត្រាតែឯកសារចាប់ផ្ដើមដោយ EF BB BF។||
HTML and HTTP|Browsers give a BOM priority over the HTTP charset and the meta tag (WHATWG encoding sniffing).|កម្មវិធីរុករកផ្ដល់អាទិភាពឲ្យ BOM លើ charset របស់ HTTP និង meta tag (WHATWG encoding sniffing)។||
Detecting|Compare the first bytes against the table above, longest signature first (check 4 bytes before 2).|ប្រៀបធៀបបៃដំបូងនឹងតារាងខាងលើ ហត្ថលេខាវែងបំផុតមុន (ពិនិត្យ 4 បៃមុន 2)។||
Removing|Strip the leading U+FEFF (or the leading EF BB BF bytes) once; never remove U+FEFF in the middle, where it is a zero-width no-break space.|លុប U+FEFF ខាងមុខ (ឬបៃ EF BB BF ខាងមុខ) មួយដង កុំលុប U+FEFF កណ្ដាលអត្ថបទ ដែលវាជា zero-width no-break space។||
Mojibake clue|A UTF-8 BOM decoded as Latin-1 shows as the three characters \u00ef\u00bb\u00bf at the start of a file.|BOM UTF-8 ដែលឌីកូដជា Latin-1 បង្ហាញជាបីតួអក្សរ \u00ef\u00bb\u00bf នៅដើមឯកសារ។||
`),
  ),
];
