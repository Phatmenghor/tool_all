/* Reference data: Unicode, UTF-8, UTF-16, UTF-32 and legacy character encodings. */
import { cpHex, e, hex2, sec, table, type Entry, type Section } from "./data";

// range|English|Khmer|sample code point (hex, optional)
const BLOCKS = `
0000-007F|Basic Latin|ឡាតាំងមូលដ្ឋាន|41
0080-00FF|Latin-1 Supplement|បន្ថែម Latin-1|E9
0100-017F|Latin Extended-A|ឡាតាំងពង្រីក-A|141
0180-024F|Latin Extended-B|ឡាតាំងពង្រីក-B|1B7
0250-02AF|IPA Extensions|ផ្នែកបន្ថែម IPA|259
02B0-02FF|Spacing Modifier Letters|អក្សរកែប្រែដែលមានចន្លោះ|2C6
0300-036F|Combining Diacritical Marks|សញ្ញាសម្គាល់បន្សំ|301
0370-03FF|Greek and Coptic|ក្រិក និងកុបទិក|3A9
0400-04FF|Cyrillic|ស៊ីរីលីក|416
0500-052F|Cyrillic Supplement|បន្ថែមស៊ីរីលីក|510
0530-058F|Armenian|អាមេនី|531
0590-05FF|Hebrew|ហេប្រឺ|5D0
0600-06FF|Arabic|អារ៉ាប់|639
0700-074F|Syriac|ស៊ីរីអាក់|710
0750-077F|Arabic Supplement|បន្ថែមអារ៉ាប់|750
0780-07BF|Thaana|ថាណា|780
07C0-07FF|NKo|ន'កូ|7CA
0900-097F|Devanagari|ទេវនាគរី|905
0980-09FF|Bengali|បង់ក្លាដែស|985
0A00-0A7F|Gurmukhi|គួរមុខី|A05
0A80-0AFF|Gujarati|គុជរាទី|A85
0B00-0B7F|Oriya|អូរីយ៉ា|B05
0B80-0BFF|Tamil|តាមីល|B85
0C00-0C7F|Telugu|តេលុគុ|C05
0C80-0CFF|Kannada|កន្នដ|C85
0D00-0D7F|Malayalam|ម៉ាឡាយ៉ាឡាម|D05
0D80-0DFF|Sinhala|ស៊ីនហាឡា|D85
0E00-0E7F|Thai|ថៃ|E01
0E80-0EFF|Lao|ឡាវ|E81
0F00-0FFF|Tibetan|ទីបេ|F40
1000-109F|Myanmar|ភូមា|1000
10A0-10FF|Georgian|ហ្សកហ្ស៊ី|10D0
1100-11FF|Hangul Jamo|ហាំងកុល ចាម៉ូ|1100
1200-137F|Ethiopic|អេត្យូពី|12A0
13A0-13FF|Cherokee|ឆេរ៉ូគី|13A0
1400-167F|Unified Canadian Aboriginal Syllabics|ព្យាង្គជនជាតិដើមកាណាដា|1401
1680-169F|Ogham|អូហ្គាម|1681
16A0-16FF|Runic|រូនិក|16A0
1780-17FF|Khmer|ខ្មែរ|1780
1800-18AF|Mongolian|ម៉ុងហ្គោលី|1820
19E0-19FF|Khmer Symbols|និមិត្តសញ្ញាខ្មែរ|19E0
1AB0-1AFF|Combining Diacritical Marks Extended|សញ្ញាសម្គាល់បន្សំពង្រីក|
1B00-1B7F|Balinese|បាលី (បាលីនេស)|1B05
1D00-1D7F|Phonetic Extensions|ផ្នែកបន្ថែមសូរសព្ទ|1D00
1DC0-1DFF|Combining Diacritical Marks Supplement|បន្ថែមសញ្ញាសម្គាល់បន្សំ|
1E00-1EFF|Latin Extended Additional|ឡាតាំងពង្រីកបន្ថែម|1EA0
1F00-1FFF|Greek Extended|ក្រិកពង្រីក|1F00
2000-206F|General Punctuation|វណ្ណយុត្តិទូទៅ|2014
2070-209F|Superscripts and Subscripts|អក្សរលើ និងអក្សរក្រោម|2082
20A0-20CF|Currency Symbols|និមិត្តសញ្ញារូបិយប័ណ្ណ|20AC
20D0-20FF|Combining Diacritical Marks for Symbols|សញ្ញាសម្គាល់បន្សំសម្រាប់និមិត្តសញ្ញា|
2100-214F|Letterlike Symbols|និមិត្តសញ្ញាស្រដៀងអក្សរ|2135
2150-218F|Number Forms|ទម្រង់លេខ|2167
2190-21FF|Arrows|ព្រួញ|2192
2200-22FF|Mathematical Operators|ប្រមាណវិធីគណិតវិទ្យា|2211
2300-23FF|Miscellaneous Technical|បច្ចេកទេសផ្សេងៗ|2318
2400-243F|Control Pictures|រូបតំណាងតួអក្សរគ្រប់គ្រង|2400
2460-24FF|Enclosed Alphanumerics|អក្សរលេខមានស៊ុម|2460
2500-257F|Box Drawing|គូរប្រអប់|250C
2580-259F|Block Elements|ធាតុប្លុក|2588
25A0-25FF|Geometric Shapes|រូបរាងធរណីមាត្រ|25A0
2600-26FF|Miscellaneous Symbols|និមិត្តសញ្ញាផ្សេងៗ|263A
2700-27BF|Dingbats|Dingbats|2713
27C0-27EF|Miscellaneous Mathematical Symbols-A|និមិត្តសញ្ញាគណិតវិទ្យាផ្សេងៗ-A|27E8
2800-28FF|Braille Patterns|លំនាំ Braille|283F
2900-297F|Supplemental Arrows-B|ព្រួញបន្ថែម-B|2905
2B00-2BFF|Miscellaneous Symbols and Arrows|និមិត្តសញ្ញា និងព្រួញផ្សេងៗ|2B50
2C00-2C5F|Glagolitic|គ្លាហ្គោលីទិក|2C00
2E00-2E7F|Supplemental Punctuation|វណ្ណយុត្តិបន្ថែម|2E2E
2E80-2EFF|CJK Radicals Supplement|បន្ថែមរ៉ាឌីកាល់ CJK|2E80
2F00-2FDF|Kangxi Radicals|រ៉ាឌីកាល់ Kangxi|2F00
2FF0-2FFF|Ideographic Description Characters|តួអក្សរពិពណ៌នាអក្សរតំណាងគំនិត|2FF0
3000-303F|CJK Symbols and Punctuation|និមិត្តសញ្ញា និងវណ្ណយុត្តិ CJK|3001
3040-309F|Hiragana|ហ៊ីរ៉ាកាណា|3042
30A0-30FF|Katakana|កាតាកាណា|30A2
3100-312F|Bopomofo|ប៉ូប៉ូម៉ូហ្វូ|3105
3130-318F|Hangul Compatibility Jamo|ហាំងកុល ចាម៉ូ ឆបគ្នា|3131
3190-319F|Kanbun|កាន់ប៊ុន|3190
31F0-31FF|Katakana Phonetic Extensions|ផ្នែកបន្ថែមសូរសព្ទ Katakana|31F0
3200-32FF|Enclosed CJK Letters and Months|អក្សរ និងខែ CJK មានស៊ុម|3220
3300-33FF|CJK Compatibility|ភាពឆបគ្នា CJK|3300
3400-4DBF|CJK Unified Ideographs Extension A|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម A|3400
4DC0-4DFF|Yijing Hexagram Symbols|និមិត្តសញ្ញា Yijing Hexagram|4DC0
4E00-9FFF|CJK Unified Ideographs|អក្សរតំណាងគំនិត CJK ឯកភាព|4E2D
A000-A48F|Yi Syllables|ព្យាង្គ Yi|A000
A960-A97F|Hangul Jamo Extended-A|ហាំងកុល ចាម៉ូ ពង្រីក-A|A960
AC00-D7AF|Hangul Syllables|ព្យាង្គហាំងកុល|D55C
D7B0-D7FF|Hangul Jamo Extended-B|ហាំងកុល ចាម៉ូ ពង្រីក-B|D7B0
D800-DB7F|High Surrogates|Surrogate ខ្ពស់|
DB80-DBFF|High Private Use Surrogates|Surrogate ខ្ពស់សម្រាប់ប្រើឯកជន|
DC00-DFFF|Low Surrogates|Surrogate ទាប|
E000-F8FF|Private Use Area|តំបន់ប្រើឯកជន|
F900-FAFF|CJK Compatibility Ideographs|អក្សរតំណាងគំនិត CJK ឆបគ្នា|F900
FB00-FB4F|Alphabetic Presentation Forms|ទម្រង់បង្ហាញអក្ខរក្រម|FB01
FB50-FDFF|Arabic Presentation Forms-A|ទម្រង់បង្ហាញអារ៉ាប់-A|FB50
FE00-FE0F|Variation Selectors|ឧបករណ៍ជ្រើសរើសបំរែបំរួល|
FE20-FE2F|Combining Half Marks|សញ្ញាពាក់កណ្ដាលបន្សំ|
FE30-FE4F|CJK Compatibility Forms|ទម្រង់ឆបគ្នា CJK|FE30
FE70-FEFF|Arabic Presentation Forms-B|ទម្រង់បង្ហាញអារ៉ាប់-B|FE70
FF00-FFEF|Halfwidth and Fullwidth Forms|ទម្រង់ពាក់កណ្ដាលទទឹង និងទទឹងពេញ|FF21
FFF0-FFFF|Specials|តួអក្សរពិសេស|FFFD
10000-1007F|Linear B Syllabary|ព្យាង្គ Linear B|10000
10140-1018F|Ancient Greek Numbers|លេខក្រិកបុរាណ|10140
1D000-1D0FF|Byzantine Musical Symbols|និមិត្តសញ្ញាតន្ត្រី Byzantine|1D000
1D100-1D1FF|Musical Symbols|និមិត្តសញ្ញាតន្ត្រី|1D11E
1D400-1D7FF|Mathematical Alphanumeric Symbols|និមិត្តសញ្ញាអក្សរលេខគណិតវិទ្យា|1D400
1F000-1F02F|Mahjong Tiles|ក្បឿង Mahjong|1F004
1F030-1F09F|Domino Tiles|ក្បឿង Domino|1F030
1F0A0-1F0FF|Playing Cards|បៀរ|1F0A1
1F100-1F1FF|Enclosed Alphanumeric Supplement|បន្ថែមអក្សរលេខមានស៊ុម|1F170
1F200-1F2FF|Enclosed Ideographic Supplement|បន្ថែមអក្សរតំណាងគំនិតមានស៊ុម|1F200
1F300-1F5FF|Miscellaneous Symbols and Pictographs|និមិត្តសញ្ញា និងរូបភាពផ្សេងៗ (emoji)|1F525
1F600-1F64F|Emoticons|Emoticons (មុខ emoji)|1F600
1F650-1F67F|Ornamental Dingbats|Dingbats លម្អ|1F650
1F680-1F6FF|Transport and Map Symbols|និមិត្តសញ្ញាដឹកជញ្ជូន និងផែនទី|1F680
1F700-1F77F|Alchemical Symbols|និមិត្តសញ្ញាគីមីវិទ្យាបុរាណ|1F700
1F780-1F7FF|Geometric Shapes Extended|រូបរាងធរណីមាត្រពង្រីក|1F7E0
1F800-1F8FF|Supplemental Arrows-C|ព្រួញបន្ថែម-C|1F800
1F900-1F9FF|Supplemental Symbols and Pictographs|និមិត្តសញ្ញា និងរូបភាពបន្ថែម (emoji)|1F916
1FA00-1FA6F|Chess Symbols|និមិត្តសញ្ញាអុក|1FA00
1FA70-1FAFF|Symbols and Pictographs Extended-A|និមិត្តសញ្ញា និងរូបភាពពង្រីក-A (emoji)|1FA75
20000-2A6DF|CJK Unified Ideographs Extension B|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម B|20000
2A700-2B73F|CJK Unified Ideographs Extension C|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម C|2A700
2B740-2B81F|CJK Unified Ideographs Extension D|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម D|2B740
2B820-2CEAF|CJK Unified Ideographs Extension E|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម E|2B820
2CEB0-2EBEF|CJK Unified Ideographs Extension F|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម F|2CEB0
2F800-2FA1F|CJK Compatibility Ideographs Supplement|បន្ថែមអក្សរតំណាងគំនិត CJK ឆបគ្នា|2F800
30000-3134F|CJK Unified Ideographs Extension G|អក្សរតំណាងគំនិត CJK ឯកភាព ផ្នែកបន្ថែម G|30000
E0000-E007F|Tags|Tags|
E0100-E01EF|Variation Selectors Supplement|បន្ថែមឧបករណ៍ជ្រើសរើសបំរែបំរួល|
F0000-FFFFF|Supplementary Private Use Area-A|តំបន់ប្រើឯកជនបន្ថែម-A|
100000-10FFFF|Supplementary Private Use Area-B|តំបន់ប្រើឯកជនបន្ថែម-B|`;

export function blockEntries(): Entry[] {
  return BLOCKS.split("\n")
    .filter(Boolean)
    .map((l) => {
      const [range, en, kh, sample] = l.split("|");
      const [a, b] = range.split("-").map((x) => parseInt(x, 16));
      const count = b - a + 1;
      const ch = sample ? String.fromCodePoint(parseInt(sample, 16)) : "";
      const shown = sample && !/\p{M}|\p{C}/u.test(ch) ? ch : "";
      return e(`${cpHex(a)}-${cpHex(b)}`, `${en} (${count} code points)`, `${kh} (${count} code point)`, shown, `decimal ${a}-${b}`);
    });
}

export const unicodeSections: Section[] = [
  sec(
    "concepts",
    "Core concepts",
    "គោលគំនិតស្នូល",
    table(`
Code point|A number from U+0000 to U+10FFFF that identifies one character; there are 1,114,112 code points in total.|លេខពី U+0000 ដល់ U+10FFFF ដែលកំណត់អត្តសញ្ញាណតួអក្សរមួយ មាន code point សរុប 1,114,112។|U+1780 = ក|
Scalar value|A code point except the surrogates U+D800-U+DFFF: 1,112,064 values that can be encoded in UTF-8, UTF-16 and UTF-32.|code point លើកលែង surrogate U+D800-U+DFFF៖ តម្លៃ 1,112,064 ដែលអាចអ៊ិនកូដជា UTF-8 UTF-16 និង UTF-32។||
Code unit|The unit of an encoding form: 8 bits in UTF-8, 16 bits in UTF-16, 32 bits in UTF-32. JavaScript string length counts UTF-16 code units.|ឯកតានៃទម្រង់អ៊ិនកូដ៖ 8 ប៊ីតក្នុង UTF-8, 16 ប៊ីតក្នុង UTF-16, 32 ប៊ីតក្នុង UTF-32។ length នៃខ្សែ JavaScript រាប់ឯកតាកូដ UTF-16។|"😀".length === 2|
Grapheme cluster|What a reader sees as one character; it can be several code points (e + combining accent, emoji sequences, Khmer consonant + coeng + consonant + vowel).|អ្វីដែលអ្នកអានឃើញជាតួអក្សរមួយ វាអាចជាច្រើន code point (e + សញ្ញាសម្គាល់បន្សំ លំដាប់ emoji ព្យញ្ជនៈខ្មែរ + ជើង + ស្រៈ)។|Intl.Segmenter|
Normalization|Canonically equivalent texts can differ in code points: U+00E9 (é) equals U+0065 U+0301. NFC composes, NFD decomposes, NFKC/NFKD also fold compatibility forms (U+FB01 ﬁ -> fi).|អត្ថបទសមមូលតាមបែបបទអាចខុសគ្នាក្នុង code point៖ U+00E9 (é) ស្មើ U+0065 U+0301។ NFC ផ្សំ NFD បំបែក ហើយ NFKC/NFKD ក៏បត់ទម្រង់ឆបគ្នា (U+FB01 ﬁ -> fi)។|"\\u00e9".normalize("NFD").length === 2|Normalise before comparing or hashing text
Combining marks|Characters with general category M that attach to the previous base character (accents, Khmer vowel signs and subscript signs).|តួអក្សរមានប្រភេទទូទៅ M ដែលភ្ជាប់ជាមួយតួអក្សរគោលមុននោះ (សញ្ញាសម្គាល់ ស្រៈខ្មែរ និងសញ្ញាជើង)។|U+0301|
Surrogates|U+D800-U+DBFF (high) and U+DC00-U+DFFF (low) exist only in UTF-16 to build pairs for code points above U+FFFF; a lone surrogate is ill-formed.|U+D800-U+DBFF (ខ្ពស់) និង U+DC00-U+DFFF (ទាប) មានតែក្នុង UTF-16 ដើម្បីបង្កើតគូសម្រាប់ code point លើស U+FFFF ហើយ surrogate ដាច់តែឯងមិនត្រឹមត្រូវ។||
Noncharacters|66 code points that are permanently reserved for internal use: U+FDD0-U+FDEF and the last two of every plane (U+FFFE, U+FFFF, U+1FFFE ...).|code point 66 ដែលបម្រុងទុកអចិន្ត្រៃយ៍សម្រាប់ប្រើខាងក្នុង៖ U+FDD0-U+FDEF និងពីរចុងក្រោយនៃ plane នីមួយៗ (U+FFFE, U+FFFF, U+1FFFE ...)។||
Replacement character|U+FFFD REPLACEMENT CHARACTER is what decoders insert for invalid input; seeing it means data was already lost.|U+FFFD REPLACEMENT CHARACTER គឺជាអ្វីដែល decoder បញ្ចូលពេលទិន្នន័យមិនត្រឹមត្រូវ ការឃើញវាមានន័យថាទិន្នន័យបាត់ហើយ។|\\uFFFD|
Invisible characters|U+200B ZWSP, U+200C ZWNJ, U+200D ZWJ, U+2060 WJ, U+FEFF BOM/ZWNBSP, U+00AD soft hyphen and the bidi controls U+202A-U+202E, U+2066-U+2069 have no glyph.|U+200B ZWSP, U+200C ZWNJ, U+200D ZWJ, U+2060 WJ, U+FEFF BOM/ZWNBSP, U+00AD soft hyphen និង bidi controls U+202A-U+202E, U+2066-U+2069 គ្មានរូបអក្សរ។||
Variation selectors|U+FE00-U+FE0F select a glyph variant; U+FE0F asks for emoji style, U+FE0E for text style.|U+FE00-U+FE0F ជ្រើសរូបអក្សរបំរែបំរួល U+FE0F ស្នើរចរិតលក្ខណៈ emoji ហើយ U+FE0E ស្នើរចរិតលក្ខណៈអត្ថបទ។|U+2764 U+FE0F = ❤️|
Emoji sequences|ZWJ sequences join emoji (👨 + ZWJ + 💻 = 👨‍💻); skin tones are U+1F3FB-U+1F3FF; flags are two regional indicators U+1F1E6-U+1F1FF.|លំដាប់ ZWJ ភ្ជាប់ emoji (👨 + ZWJ + 💻 = 👨‍💻) ពណ៌ស្បែកគឺ U+1F3FB-U+1F3FF ហើយទង់ជាតិគឺ regional indicator ពីរ U+1F1E6-U+1F1FF។|🇰🇭 = U+1F1F0 U+1F1ED|
Case mapping|Case conversion is not one-to-one: ß uppercases to SS, and Turkish needs dotted/dotless i rules.|ការបម្លែងអក្សរធំតូចមិនមែនមួយទល់មួយទេ៖ ß ទៅជា SS ហើយភាសាទួរគីត្រូវការច្បាប់ i មានចុច/គ្មានចុច។|"ß".toUpperCase() === "SS"|
Versions|The Unicode Standard is versioned (16.0 in 2024); new characters appear in new versions, so older systems show them as unassigned.|ស្តង់ដារ Unicode មានកំណែ (16.0 ក្នុងឆ្នាំ 2024) តួអក្សរថ្មីលេចក្នុងកំណែថ្មី ដូច្នេះប្រព័ន្ធចាស់បង្ហាញវាជាមិនទាន់កំណត់។||
`),
  ),
  sec(
    "khmer",
    "Khmer in Unicode",
    "ខ្មែរក្នុង Unicode",
    table(`
Khmer block|U+1780-U+17FF holds consonants, vowels, signs and digits; U+19E0-U+19FF holds the Khmer Symbols (lunar date symbols).|U+1780-U+17FF មានព្យញ្ជនៈ ស្រៈ សញ្ញា និងលេខ ហើយ U+19E0-U+19FF មាននិមិត្តសញ្ញាខ្មែរ (និមិត្តសញ្ញាថ្ងៃតាមច័ន្ទគតិ)។|ក = U+1780|Every Khmer code point is 3 bytes in UTF-8 (E1 9E 80 - E1 9F BF)
Consonants|U+1780-U+17A2 (35 consonants), ក ខ គ ឃ ង ...|U+1780-U+17A2 (ព្យញ្ជនៈ 35) ក ខ គ ឃ ង ...|ក U+1780, ខ U+1781||
Independent vowels|U+17A3-U+17B3, for example ឥ U+17A5, ឧ U+17A7.|U+17A3-U+17B3 ឧទាហរណ៍ ឥ U+17A5, ឧ U+17A7។|ឥ U+17A5||
Dependent vowels|U+17B6-U+17C5, for example ា U+17B6, ិ U+17B7.|U+17B6-U+17C5 ឧទាហរណ៍ ា U+17B6, ិ U+17B7។|កា = U+1780 U+17B6||
Coeng|U+17D2 KHMER SIGN COENG makes the next consonant a subscript (ជើង): ក្ក = ក + U+17D2 + ក.|U+17D2 KHMER SIGN COENG ធ្វើឲ្យព្យញ្ជនៈបន្ទាប់ជាជើង៖ ក្ក = ក + U+17D2 + ក។|ខ្មែរ = U+1781 U+17D2 U+1798 U+17C2 U+179A|One cluster, five code points
Digits|U+17E0-U+17E9 are the Khmer digits ០ ១ ២ ៣ ៤ ៥ ៦ ៧ ៨ ៩ (general category Nd).|U+17E0-U+17E9 ជាលេខខ្មែរ ០ ១ ២ ៣ ៤ ៥ ៦ ៧ ៨ ៩ (ប្រភេទទូទៅ Nd)។|១២៣ = U+17E1 U+17E2 U+17E3||
Punctuation|U+17D4 ។ KHMER SIGN KHAN ends a sentence; U+17D5 ៕ BARIYOOSAN ends a text; U+17D6 ៖ CAMNUC PII KUUH is the colon.|U+17D4 ។ KHMER SIGN KHAN បញ្ចប់ប្រយោគ U+17D5 ៕ BARIYOOSAN បញ្ចប់អត្ថបទ U+17D6 ៖ CAMNUC PII KUUH ជាចុចពីរ។|។ = U+17D4||
Currency|U+17DB ៛ KHMER CURRENCY SYMBOL RIEL.|U+17DB ៛ KHMER CURRENCY SYMBOL RIEL។|៛ = U+17DB||
Word breaks|Khmer is written without spaces between words; U+200B ZERO WIDTH SPACE is used as an invisible word break hint, so do not strip it blindly.|ភាសាខ្មែរសរសេរដោយគ្មានចន្លោះរវាងពាក្យ U+200B ZERO WIDTH SPACE ត្រូវបានប្រើជាតម្រុយបំបែកពាក្យមើលមិនឃើញ ដូច្នេះកុំលុបវាដោយមិនពិនិត្យ។||
Normalisation|Khmer clusters have a canonical order (base, coeng + consonant, vowel, signs); NFC does not reorder Khmer, so differently ordered input can look identical but compare differently.|ក្រុមខ្មែរមានលំដាប់ស្តង់ដារ (គោល ជើង + ព្យញ្ជនៈ ស្រៈ សញ្ញា) NFC មិនរៀបអក្សរខ្មែរឡើងវិញទេ ដូច្នេះការបញ្ចូលលំដាប់ខុសគ្នាអាចមើលទៅដូចគ្នាតែប្រៀបធៀបខុសគ្នា។||
Legacy fonts|Before Unicode, Khmer was often typed with legacy fonts (for example Limon) that map Khmer glyphs onto Latin code points; such text must be converted with a legacy-to-Unicode converter.|មុនពេលមាន Unicode ភាសាខ្មែរតែងវាយដោយពុម្ពអក្សរចាស់ (ឧទាហរណ៍ Limon) ដែលផ្គូផ្គងរូបអក្សរខ្មែរទៅលើ code point ឡាតាំង អត្ថបទបែបនេះត្រូវបម្លែងដោយឧបករណ៍បម្លែងពីពុម្ពអក្សរចាស់ទៅ Unicode។||
`),
  ),
  sec(
    "planes",
    "Planes",
    "Plane",
    table(`
Plane 0 (BMP)|U+0000-U+FFFF Basic Multilingual Plane: almost all modern scripts, one UTF-16 unit each.|U+0000-U+FFFF Basic Multilingual Plane៖ អក្សរទំនើបស្ទើរតែទាំងអស់ មួយឯកតា UTF-16 ក្នុងមួយតួ។|ក U+1780|
Plane 1 (SMP)|U+10000-U+1FFFF Supplementary Multilingual Plane: historic scripts, emoji, musical and mathematical symbols.|U+10000-U+1FFFF Supplementary Multilingual Plane៖ អក្សរប្រវត្តិសាស្ត្រ emoji និមិត្តសញ្ញាតន្ត្រី និងគណិតវិទ្យា។|😀 U+1F600|
Plane 2 (SIP)|U+20000-U+2FFFF Supplementary Ideographic Plane: rare CJK ideographs (Extensions B-F).|U+20000-U+2FFFF Supplementary Ideographic Plane៖ អក្សរតំណាងគំនិត CJK កម្រ (ផ្នែកបន្ថែម B-F)។|𠀀 U+20000|
Plane 3 (TIP)|U+30000-U+3FFFF Tertiary Ideographic Plane: CJK Extensions G and H.|U+30000-U+3FFFF Tertiary Ideographic Plane៖ ផ្នែកបន្ថែម CJK G និង H។||
Planes 4-13|U+40000-U+DFFFF unassigned.|U+40000-U+DFFFF មិនទាន់កំណត់។||
Plane 14 (SSP)|U+E0000-U+EFFFF Supplementary Special-purpose Plane: tag characters, variation selectors supplement.|U+E0000-U+EFFFF Supplementary Special-purpose Plane៖ tag characters, បន្ថែម variation selectors។||
Planes 15-16|U+F0000-U+10FFFF Supplementary Private Use Areas A and B.|U+F0000-U+10FFFF តំបន់ប្រើឯកជនបន្ថែម A និង B។||
`),
  ),
  sec(
    "categories",
    "General categories",
    "ប្រភេទទូទៅ",
    table(`
Lu|Letter, uppercase|អក្សរធំ|A
Ll|Letter, lowercase|អក្សរតូច|a
Lt|Letter, titlecase|អក្សរ titlecase|Ǆ
Lm|Letter, modifier|អក្សរកែប្រែ|ʰ
Lo|Letter, other (no case; Khmer, Thai, CJK)|អក្សរផ្សេងទៀត (គ្មានអក្សរធំតូច៖ ខ្មែរ ថៃ CJK)|ក
Mn|Mark, nonspacing (combining accents, Khmer coeng)|សញ្ញាមិនយកចន្លោះ (សញ្ញាសម្គាល់បន្សំ coeng ខ្មែរ)|U+0301
Mc|Mark, spacing combining (many Khmer vowel signs)|សញ្ញាបន្សំយកចន្លោះ (ស្រៈខ្មែរច្រើន)|ា
Me|Mark, enclosing|សញ្ញាព័ទ្ធជុំវិញ|U+20DD
Nd|Number, decimal digit|ខ្ទង់ទសភាគ|7 ៧
Nl|Number, letter|លេខជាអក្សរ|Ⅷ
No|Number, other|លេខផ្សេងទៀត|½ ²
Pc|Punctuation, connector|វណ្ណយុត្តិតភ្ជាប់|_
Pd|Punctuation, dash|វណ្ណយុត្តិសញ្ញាដក|-
Ps|Punctuation, open|វណ្ណយុត្តិបើក|(
Pe|Punctuation, close|វណ្ណយុត្តិបិទ|)
Pi|Punctuation, initial quote|សញ្ញាសម្រង់ដើម|«
Pf|Punctuation, final quote|សញ្ញាសម្រង់ចុង|»
Po|Punctuation, other (includes Khmer khan ។)|វណ្ណយុត្តិផ្សេងទៀត (រួមទាំងខណ្ឌខ្មែរ ។)|! ។
Sm|Symbol, math|និមិត្តសញ្ញាគណិតវិទ្យា|+
Sc|Symbol, currency|និមិត្តសញ្ញារូបិយប័ណ្ណ|$ ៛
Sk|Symbol, modifier|និមិត្តសញ្ញាកែប្រែ|^
So|Symbol, other (emoji, box drawing)|និមិត្តសញ្ញាផ្សេងទៀត (emoji គូសប្រអប់)|😀
Zs|Separator, space|ឧបករណ៍ញែក ចន្លោះ|U+0020
Zl|Separator, line (U+2028)|ឧបករណ៍ញែកបន្ទាត់ (U+2028)|
Zp|Separator, paragraph (U+2029)|ឧបករណ៍ញែកកថាខណ្ឌ (U+2029)|
Cc|Other, control (C0, DEL, C1)|ផ្សេងទៀត control (C0, DEL, C1)|U+0000
Cf|Other, format (ZWSP, ZWJ, BOM, bidi marks)|ផ្សេងទៀត format (ZWSP, ZWJ, BOM, bidi marks)|U+200B
Cs|Other, surrogate|ផ្សេងទៀត surrogate|U+D800
Co|Other, private use|ផ្សេងទៀត ប្រើឯកជន|U+E000
Cn|Other, not assigned (also noncharacters)|ផ្សេងទៀត មិនទាន់កំណត់ (រួមទាំង noncharacters)|U+0378
`),
  ),
  sec("blocks", "Blocks (most important ranges)", "ប្លុក (ជួរសំខាន់ៗ)", blockEntries()),
];

const bits = (n: number): string => n.toString(2).padStart(8, "0");
const SAMPLES: [number, string, string][] = [
  [0x41, "A", "A"],
  [0x7f, "DEL", "DEL"],
  [0x80, "first 2-byte code point", "code point 2 បៃដំបូង"],
  [0xe9, "é", "é"],
  [0x7ff, "last 2-byte code point", "code point 2 បៃចុងក្រោយ"],
  [0x800, "first 3-byte code point", "code point 3 បៃដំបូង"],
  [0x1780, "ក (Khmer KA)", "ក (ខ្មែរ KA)"],
  [0x20ac, "€ (euro sign)", "€ (សញ្ញាអឺរ៉ូ)"],
  [0x4e2d, "中", "中"],
  [0xffff, "last BMP code point", "code point BMP ចុងក្រោយ"],
  [0x10000, "first 4-byte code point", "code point 4 បៃដំបូង"],
  [0x1f600, "😀 (grinning face)", "😀 (មុខញញឹម)"],
  [0x10ffff, "last Unicode code point", "code point Unicode ចុងក្រោយ"],
];

function utf8Examples(): Entry[] {
  return SAMPLES.map(([cp, label, khLabel]) => {
    const bytes = Array.from(new TextEncoder().encode(String.fromCodePoint(cp)));
    const b = bytes.map(bits).join(" ");
    const hx = bytes.map(hex2).join(" ");
    return e(
      cpHex(cp),
      `${label}: UTF-8 bytes ${hx} (${bytes.length} byte${bytes.length > 1 ? "s" : ""}); bits ${b}`,
      `${khLabel}៖ បៃ UTF-8 ${hx} (${bytes.length} បៃ); ប៊ីត ${b}`,
      cp === 0x7f || cp === 0x80 || cp === 0xffff ? "" : String.fromCodePoint(cp),
      `binary ${cp.toString(2)}`,
    );
  });
}

export const utf8Sections: Section[] = [
  sec(
    "rules",
    "Encoding rules",
    "ច្បាប់អ៊ិនកូដ",
    table(`
1 byte|U+0000-U+007F: 0xxxxxxx. Identical to ASCII.|U+0000-U+007F៖ 0xxxxxxx។ ដូច ASCII ទាំងស្រុង។|A = 41|7 payload bits
2 bytes|U+0080-U+07FF: 110xxxxx 10xxxxxx. Latin accents, Greek, Cyrillic, Hebrew, Arabic.|U+0080-U+07FF៖ 110xxxxx 10xxxxxx។ សញ្ញាសម្គាល់ឡាតាំង ក្រិក ស៊ីរីលីក ហេប្រឺ អារ៉ាប់។|é = C3 A9|11 payload bits
3 bytes|U+0800-U+FFFF: 1110xxxx 10xxxxxx 10xxxxxx. The rest of the BMP: Khmer, Thai, CJK, euro sign.|U+0800-U+FFFF៖ 1110xxxx 10xxxxxx 10xxxxxx។ ផ្នែកដែលនៅសល់នៃ BMP៖ ខ្មែរ ថៃ CJK និមិត្តសញ្ញាអឺរ៉ូ។|ក = E1 9E 80|16 payload bits
4 bytes|U+10000-U+10FFFF: 11110xxx 10xxxxxx 10xxxxxx 10xxxxxx. Emoji and rare ideographs.|U+10000-U+10FFFF៖ 11110xxx 10xxxxxx 10xxxxxx 10xxxxxx។ emoji និងអក្សរតំណាងគំនិតកម្រ។|😀 = F0 9F 98 80|21 payload bits
Lead bytes|00-7F single; C2-DF start a 2-byte; E0-EF a 3-byte; F0-F4 a 4-byte sequence. 80-BF are continuation bytes only.|00-7F តែមួយ C2-DF ចាប់ផ្ដើម 2 បៃ E0-EF ចាប់ផ្ដើម 3 បៃ F0-F4 ចាប់ផ្ដើម 4 បៃ។ 80-BF ជាបៃបន្តតែប៉ុណ្ណោះ។||
Well-formed table|C2..DF 80..BF; E0 A0..BF 80..BF; E1..EC 80..BF 80..BF; ED 80..9F 80..BF; EE..EF 80..BF 80..BF; F0 90..BF 80..BF 80..BF; F1..F3 80..BF x3; F4 80..8F 80..BF 80..BF (Unicode Table 3-7).|C2..DF 80..BF ។ល។ តាម Unicode Table 3-7 (បៃទីពីរមានដែនកំណត់ពិសេសសម្រាប់ E0, ED, F0, F4)។||
Self-synchronising|A continuation byte always matches 10xxxxxx, so you can find the start of any character by backing up at most 3 bytes.|បៃបន្តតែងតែត្រូវនឹង 10xxxxxx ដូច្នេះអ្នកអាចរកការចាប់ផ្ដើមតួអក្សរណាមួយដោយថយក្រោយអតិបរមា 3 បៃ។||
No byte order|UTF-8 is a byte stream, so there is no endianness and no need for a BOM.|UTF-8 ជាស្ទ្រីមបៃ ដូច្នេះគ្មាន endianness ហើយមិនត្រូវការ BOM ទេ។||
Sorting|Byte-wise order of UTF-8 equals code point order.|លំដាប់បៃនៃ UTF-8 ស្មើលំដាប់ code point។||
Khmer cost|Every Khmer character is 3 bytes in UTF-8 (2 bytes in UTF-16); a typical Khmer word of 5 code points takes 15 bytes.|តួអក្សរខ្មែរនីមួយៗមាន 3 បៃក្នុង UTF-8 (2 បៃក្នុង UTF-16) ពាក្យខ្មែរធម្មតា 5 code point ប្រើ 15 បៃ។||
Algorithm|Encode: pick the form by range, split the code point bits from the right into 6-bit groups, prefix each group with 10 and the first with the lead pattern.|អ៊ិនកូដ៖ ជ្រើសទម្រង់តាមជួរ បំបែកប៊ីតនៃ code point ពីស្ដាំជាក្រុម 6 ប៊ីត បញ្ចូល 10 ខាងមុខក្រុមនីមួយៗ និងលំនាំនាំមុខសម្រាប់ក្រុមដំបូង។||
`),
  ),
  sec("examples", "Worked examples", "ឧទាហរណ៍លម្អិត", utf8Examples()),
  sec(
    "invalid",
    "Invalid sequences",
    "លំដាប់មិនត្រឹមត្រូវ",
    table(`
C0 80|Overlong encoding of U+0000. Rejected by every conforming decoder (Modified UTF-8 in Java uses it on purpose for NUL).|ការអ៊ិនកូដ overlong នៃ U+0000។ decoder ដែលអនុលោមទាំងអស់បដិសេធ (Modified UTF-8 ក្នុង Java ប្រើវាដោយចេតនាសម្រាប់ NUL)។|C0 80|Classic security bypass for filters
C1 BF|Overlong encoding of U+007F.|ការអ៊ិនកូដ overlong នៃ U+007F។|C1 BF|
E0 80 80|Overlong 3-byte form of U+0000.|ទម្រង់ 3 បៃ overlong នៃ U+0000។|E0 80 80|
ED A0 80|Encodes surrogate U+D800, which is not a scalar value. (CESU-8 does this on purpose.)|អ៊ិនកូដ surrogate U+D800 ដែលមិនមែនជា scalar value។ (CESU-8 ធ្វើដូច្នេះដោយចេតនា)។|ED A0 80|
F4 90 80 80|Encodes U+110000, above the Unicode maximum.|អ៊ិនកូដ U+110000 ដែលលើសអតិបរមារបស់ Unicode។|F4 90 80 80|
F5 - FF|These bytes never occur in well-formed UTF-8.|បៃទាំងនេះមិនដែលលេចក្នុង UTF-8 ត្រឹមត្រូវទេ។|FF|FE FF and FF FE look like UTF-16 BOMs
80 - BF alone|A continuation byte without a lead byte.|បៃបន្តដែលគ្មានបៃនាំមុខ។|80|
E2 82|Truncated sequence (the 3-byte € needs a third byte): the data was cut.|លំដាប់ដែលត្រូវកាត់ (€ 3 បៃត្រូវការបៃទីបី)៖ ទិន្នន័យត្រូវបានកាត់។|E2 82|
C3 28|Lead byte followed by a non-continuation byte.|បៃនាំមុខតាមដោយបៃដែលមិនមែនជាបៃបន្ត។|C3 28|
WHATWG decoding|Browsers replace each maximal invalid subpart with one U+FFFD; TextDecoder with fatal: true throws instead.|កម្មវិធីរុករកជំនួសផ្នែកមិនត្រឹមត្រូវអតិបរមានីមួយៗដោយ U+FFFD មួយ ហើយ TextDecoder ជាមួយ fatal: true បោះកំហុសជំនួស។||
Latin-1 confusion|Reading UTF-8 as Latin-1/Windows-1252 turns é (C3 A9) into Ã©: classic mojibake.|ការអាន UTF-8 ជា Latin-1/Windows-1252 ប្ដូរ é (C3 A9) ទៅជា Ã©៖ mojibake បុរាណ។|Ã©||
`),
  ),
];

function utf16Examples(): Entry[] {
  const list = [0x41, 0x20ac, 0x1780, 0xe000, 0x10000, 0x1d11e, 0x1f600, 0x10ffff];
  return list.map((cp) => {
    const s = String.fromCodePoint(cp);
    const units = Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0"));
    const be = units.map((u) => `${u.slice(0, 2)} ${u.slice(2)}`).join(" ");
    const le = units.map((u) => `${u.slice(2)} ${u.slice(0, 2)}`).join(" ");
    const kind = cp > 0xffff ? `surrogate pair ${units.join(" ")}` : `one unit ${units[0]}`;
    const khKind = cp > 0xffff ? `គូ surrogate ${units.join(" ")}` : `មួយឯកតា ${units[0]}`;
    return e(
      cpHex(cp),
      `${kind}; UTF-16BE ${be}; UTF-16LE ${le}`,
      `${khKind}; UTF-16BE ${be}; UTF-16LE ${le}`,
      String.fromCodePoint(cp),
      cp > 0xffff ? `cp - 0x10000 = 0x${(cp - 0x10000).toString(16).toUpperCase()}` : "",
    );
  });
}

export const utf16Sections: Section[] = [
  sec(
    "rules",
    "Encoding rules",
    "ច្បាប់អ៊ិនកូដ",
    table(`
BMP|U+0000-U+FFFF except U+D800-U+DFFF: one 16-bit code unit equal to the code point.|U+0000-U+FFFF លើកលែង U+D800-U+DFFF៖ ឯកតាកូដ 16 ប៊ីតមួយស្មើ code point។|ក = 1780|
Supplementary|U+10000-U+10FFFF: a surrogate pair, high surrogate then low surrogate.|U+10000-U+10FFFF៖ គូ surrogate គឺ surrogate ខ្ពស់ បន្ទាប់មក surrogate ទាប។|😀 = D83D DE00|
Encode formula|c' = c - 0x10000 (20 bits); high = 0xD800 + (c' >> 10); low = 0xDC00 + (c' & 0x3FF).|c' = c - 0x10000 (20 ប៊ីត); high = 0xD800 + (c' >> 10); low = 0xDC00 + (c' & 0x3FF)។|U+1F600: c' = 0xF600, high D83D, low DE00|
Decode formula|c = 0x10000 + ((high - 0xD800) << 10) + (low - 0xDC00).|c = 0x10000 + ((high - 0xD800) << 10) + (low - 0xDC00)។|D83D DE00 -> 0x1F600|
Ranges|High surrogates D800-DBFF (1024), low surrogates DC00-DFFF (1024): 1024 x 1024 = 1,048,576 supplementary code points.|Surrogate ខ្ពស់ D800-DBFF (1024) surrogate ទាប DC00-DFFF (1024)៖ 1024 x 1024 = code point បន្ថែម 1,048,576។||
Byte order|UTF-16 is a sequence of 16-bit units, so it needs a byte order: UTF-16BE, UTF-16LE, or plain UTF-16 with a BOM (FE FF / FF FE).|UTF-16 ជាលំដាប់ឯកតា 16 ប៊ីត ដូច្នេះត្រូវការលំដាប់បៃ៖ UTF-16BE, UTF-16LE ឬ UTF-16 ធម្មតាជាមួយ BOM (FE FF / FF FE)។||
UCS-2|The obsolete fixed-width predecessor without surrogates (BMP only). Some systems still say UCS-2 but treat the data as UTF-16.|អ្នកមុនដែលហួសសម័យដែលមានទទឹងថេរគ្មាន surrogate (BMP តែប៉ុណ្ណោះ)។ ប្រព័ន្ធខ្លះនៅតែនិយាយ UCS-2 ប៉ុន្តែចាត់ទិន្នន័យជា UTF-16។||
Where used|JavaScript strings, Java, C#/.NET, Windows APIs, Qt and ICU use UTF-16 internally.|ខ្សែ JavaScript, Java, C#/.NET, Windows API, Qt និង ICU ប្រើ UTF-16 ខាងក្នុង។||
Lone surrogates|A high surrogate not followed by a low one (or a stray low one) is ill-formed UTF-16; JSON.stringify escapes it as \\uD83D, and TextEncoder turns it into U+FFFD.|surrogate ខ្ពស់ដែលមិនតាមដោយ surrogate ទាប (ឬ surrogate ទាបដែលវង្វេង) ជា UTF-16 មិនត្រឹមត្រូវ JSON.stringify escape វាជា \\uD83D ហើយ TextEncoder ប្ដូរវាទៅជា U+FFFD។||
JavaScript|"😀".length is 2; use codePointAt, Array.from or for...of to iterate by code point, and Intl.Segmenter for graphemes.|"😀".length គឺ 2 ប្រើ codePointAt, Array.from ឬ for...of ដើម្បីរាប់តាម code point និង Intl.Segmenter សម្រាប់ grapheme។||
Khmer|All Khmer characters are in the BMP, so each is exactly one UTF-16 unit (2 bytes).|តួអក្សរខ្មែរទាំងអស់នៅក្នុង BMP ដូច្នេះនីមួយៗគឺមួយឯកតា UTF-16 ពិតប្រាកដ (2 បៃ)។||
`),
  ),
  sec("examples", "Worked examples", "ឧទាហរណ៍លម្អិត", utf16Examples()),
];

function utf32Examples(): Entry[] {
  return [0x41, 0x1780, 0x20ac, 0x1f600, 0x10ffff].map((cp) => {
    const h = cp.toString(16).toUpperCase().padStart(8, "0");
    const be = h.match(/../g)!.join(" ");
    const le = [...h.match(/../g)!].reverse().join(" ");
    return e(
      cpHex(cp),
      `UTF-32BE ${be}; UTF-32LE ${le}`,
      `UTF-32BE ${be}; UTF-32LE ${le}`,
      String.fromCodePoint(cp),
      "4 bytes for every character",
    );
  });
}

export const utf32Sections: Section[] = [
  sec(
    "rules",
    "Encoding rules",
    "ច្បាប់អ៊ិនកូដ",
    table(`
Fixed width|Every code point is one 32-bit unit equal to its value (0x00000000-0x0010FFFF); no surrogates, no multi-unit sequences.|code point នីមួយៗជាឯកតា 32 ប៊ីតមួយដែលស្មើតម្លៃរបស់វា (0x00000000-0x0010FFFF) គ្មាន surrogate គ្មានលំដាប់ច្រើនឯកតា។|A = 00 00 00 41|
Valid values|Values above 0x10FFFF and surrogates 0xD800-0xDFFF are invalid.|តម្លៃលើស 0x10FFFF និង surrogate 0xD800-0xDFFF មិនត្រឹមត្រូវ។|0x00110000 invalid|
Byte order|UTF-32BE, UTF-32LE, or UTF-32 with a BOM (00 00 FE FF / FF FE 00 00).|UTF-32BE, UTF-32LE ឬ UTF-32 ជាមួយ BOM (00 00 FE FF / FF FE 00 00)។||
Size|Four times the size of ASCII text and at least as large as UTF-8 or UTF-16 for every character.|ធំជាងអត្ថបទ ASCII បួនដង ហើយយ៉ាងហោចណាស់ធំស្មើ UTF-8 ឬ UTF-16 សម្រាប់គ្រប់តួអក្សរ។||
Where used|Internal text representation in C (wchar_t on Linux and macOS is 32-bit), Python and some databases; almost never on the wire.|តំណាងអត្ថបទខាងក្នុងក្នុង C (wchar_t លើ Linux និង macOS ជា 32 ប៊ីត) Python និងមូលដ្ឋានទិន្នន័យខ្លះ ស្ទើរតែមិនដែលលើបណ្ដាញ។||
Not graphemes|One code point is not one visible character: combining marks, Khmer clusters and emoji sequences still use several 32-bit units.|code point មួយមិនមែនជាតួអក្សរដែលមើលឃើញមួយទេ៖ សញ្ញាបន្សំ ក្រុមខ្មែរ និងលំដាប់ emoji នៅតែប្រើច្រើនឯកតា 32 ប៊ីត។||
Browser support|TextEncoder/TextDecoder do not support UTF-32; it must be written by hand with DataView or Uint32Array.|TextEncoder/TextDecoder មិនគាំទ្រ UTF-32 ទេ ត្រូវសរសេរដោយដៃជាមួយ DataView ឬ Uint32Array។||
`),
  ),
  sec("examples", "Worked examples", "ឧទាហរណ៍លម្អិត", utf32Examples()),
];

export const charsetSections: Section[] = [
  sec(
    "unicode",
    "Unicode encodings",
    "ការអ៊ិនកូដ Unicode",
    table(`
UTF-8|1-4 bytes per code point, ASCII-compatible, the web default (WHATWG: "the" encoding for new content).|1-4 បៃក្នុងមួយ code point ឆបគ្នា ASCII លំនាំដើមនៃវ៉ិប (WHATWG៖ ការអ៊ិនកូដសម្រាប់មាតិកាថ្មី)។|ក = E1 9E 80|
UTF-16|2 or 4 bytes per code point; LE and BE variants; JavaScript, Java, Windows.|2 ឬ 4 បៃក្នុងមួយ code point មានទម្រង់ LE និង BE JavaScript, Java, Windows។||TextDecoder labels: utf-16le, utf-16be (utf-16 means LE)
UTF-32|4 bytes per code point; not supported by TextDecoder.|4 បៃក្នុងមួយ code point មិនគាំទ្រដោយ TextDecoder ទេ។||
UTF-7|7-bit transport form from 1990s email; insecure, removed from the web platform.|ទម្រង់ដឹកជញ្ជូន 7 ប៊ីតពីអ៊ីមែលទសវត្សរ៍ 1990 មិនមានសុវត្ថិភាព ត្រូវបានដកចេញពីវេទិកាវ៉ិប។||Do not use
`),
  ),
  sec(
    "western",
    "Western, Central and Eastern European",
    "អឺរ៉ុបខាងលិច កណ្ដាល និងបូព៌ា",
    table(`
US-ASCII|7-bit, 128 characters, 1 byte.|7 ប៊ីត តួអក្សរ 128 1 បៃ។||WHATWG label ascii decodes as windows-1252
ISO-8859-1 (Latin-1)|1 byte, Western European, 0x80-0x9F are C1 controls; first 256 Unicode code points equal Latin-1.|1 បៃ អឺរ៉ុបខាងលិច 0x80-0x9F ជា C1 controls code point Unicode 256 ដំបូងស្មើ Latin-1។|é = E9|WHATWG decodes label iso-8859-1 as windows-1252
Windows-1252|1 byte, Latin-1 plus printable characters at 0x80-0x9F (euro 0x80, curly quotes 0x91-0x94, en and em dash 0x96-0x97).|1 បៃ Latin-1 បូកតួអក្សរបោះពុម្ពបាននៅ 0x80-0x9F (អឺរ៉ូ 0x80 សញ្ញាសម្រង់កោង 0x91-0x94 សញ្ញាដក 0x96-0x97)។|€ = 80|The default for legacy HTML without a charset
ISO-8859-2 (Latin-2)|1 byte, Central European (Polish, Czech, Hungarian, Croatian).|1 បៃ អឺរ៉ុបកណ្ដាល (ប៉ូឡូញ ឆេក ហុងគ្រី ក្រូអាត)។||
ISO-8859-15 (Latin-9)|Latin-1 with the euro sign and Š š Ž ž Œ œ Ÿ replacing rarely used symbols.|Latin-1 ជាមួយសញ្ញាអឺរ៉ូ និង Š š Ž ž Œ œ Ÿ ជំនួសនិមិត្តសញ្ញាដែលប្រើកម្រ។|€ = A4|
Windows-1250|1 byte, Central European Windows code page.|1 បៃ code page Windows អឺរ៉ុបកណ្ដាល។||
IBM437 / IBM850|DOS code pages with box-drawing characters; 437 is the original IBM PC set.|code page DOS ដែលមានតួអក្សរគូសប្រអប់ 437 ជាសំណុំ IBM PC ដើម។|┌ = DA (437)|
`),
  ),
  sec(
    "cyrillic-greek-thai",
    "Cyrillic, Greek and Thai",
    "ស៊ីរីលីក ក្រិក និងថៃ",
    table(`
Windows-1251|1 byte, Cyrillic (Russian, Ukrainian, Bulgarian, Serbian).|1 បៃ ស៊ីរីលីក (រុស្ស៊ី អ៊ុយក្រែន ប៊ុលហ្គារី ស៊ែប៊ី)។|П = CF|Most common legacy Cyrillic encoding on the web
KOI8-R|1 byte, Russian Cyrillic (RFC 1489); letters follow the Latin order of the same sounds, so stripping the 8th bit leaves readable text.|1 បៃ ស៊ីរីលីករុស្ស៊ី (RFC 1489) អក្សរតាមលំដាប់ឡាតាំងនៃសូរដូចគ្នា ដូច្នេះការដកប៊ីតទី 8 ទុកអត្ថបទអានបាន។||KOI8-U is the Ukrainian variant (RFC 2319)
ISO-8859-5|1 byte, Cyrillic, rarely used on the web.|1 បៃ ស៊ីរីលីក ប្រើកម្រលើវ៉ិប។||
Windows-1253 / ISO-8859-7|1 byte, Greek.|1 បៃ ក្រិក។||
Windows-874 / TIS-620|1 byte, Thai: consonants at A1-CE, vowels and tone marks up to FB. Windows-874 adds a few punctuation marks.|1 បៃ ថៃ៖ ព្យញ្ជនៈនៅ A1-CE ស្រៈ និងសញ្ញាសម្លេងរហូតដល់ FB។ Windows-874 បន្ថែមសញ្ញាវណ្ណយុត្តិខ្លះ។|ก = A1|WHATWG decodes tis-620 and iso-8859-11 as windows-874
`),
  ),
  sec(
    "east-asian",
    "Japanese, Korean and Chinese",
    "ជប៉ុន កូរ៉េ និងចិន",
    table(`
Shift_JIS|1-2 bytes. Single bytes 00-7F and A1-DF (half-width katakana); lead byte 81-9F or E0-FC with trail 40-FC (not 7F).|1-2 បៃ។ បៃតែមួយ 00-7F និង A1-DF (katakana ទទឹងពាក់កណ្ដាល) បៃនាំមុខ 81-9F ឬ E0-FC ជាមួយបៃតាម 40-FC (លើកលែង 7F)។|あ = 82 A0|WHATWG decodes it as Windows-31J (code page 932)
EUC-JP|1-3 bytes: ASCII; A1-FE pairs (JIS X 0208); 8E + one byte (half-width katakana); 8F + two bytes (JIS X 0212).|1-3 បៃ៖ ASCII; គូ A1-FE (JIS X 0208); 8E + មួយបៃ (katakana ទទឹងពាក់កណ្ដាល); 8F + ពីរបៃ (JIS X 0212)។|あ = A4 A2|Common on Unix
ISO-2022-JP|7-bit stateful encoding that switches sets with escape sequences (ESC $ B enters JIS X 0208); used in email.|ការអ៊ិនកូដមានស្ថានភាព 7 ប៊ីតដែលប្ដូរសំណុំដោយលំដាប់ escape (ESC $ B ចូល JIS X 0208) ប្រើក្នុងអ៊ីមែល។|ESC $ B ... ESC ( B|
EUC-KR|1-2 bytes: ASCII and KS X 1001 pairs A1-FE (2,350 Hangul syllables).|1-2 បៃ៖ ASCII និងគូ KS X 1001 A1-FE (ព្យាង្គ Hangul 2,350)។|한 = C7 D1|WHATWG decodes it as Windows-949 (UHC, all 11,172 syllables)
GB2312|2 bytes A1-F7, 6,763 Simplified Chinese hanzi (EUC-CN).|2 បៃ A1-F7 អក្សរហាន់ស៊ីចិនសាមញ្ញ 6,763 (EUC-CN)។||Subset of GBK
GBK|1-2 bytes, lead 81-FE, trail 40-FE (not 7F): about 21,000 characters including traditional hanzi.|1-2 បៃ បៃនាំមុខ 81-FE បៃតាម 40-FE (លើកលែង 7F)៖ ប្រហែល 21,000 តួអក្សររួមទាំងហាន់ស៊ីបុរាណ។|啊 = B0 A1|WHATWG label gb2312 maps to GBK
GB18030|1, 2 or 4 bytes; four-byte form 81-FE 30-39 81-FE 30-39; covers every Unicode code point; mandatory standard in China.|1, 2 ឬ 4 បៃ ទម្រង់ 4 បៃ 81-FE 30-39 81-FE 30-39 គ្របដណ្ដប់គ្រប់ code point របស់ Unicode ជាស្តង់ដារចាំបាច់នៅចិន។|😀 = 94 39 FC 36|Supports full Unicode, unlike GBK
Big5|1-2 bytes, lead 81-FE, trail 40-7E and A1-FE: Traditional Chinese (Taiwan, Hong Kong).|1-2 បៃ បៃនាំមុខ 81-FE បៃតាម 40-7E និង A1-FE៖ ចិនបុរាណ (តៃវ៉ាន់ ហុងកុង)។|中 = A4 A4|WHATWG Big5 includes the Hong Kong extensions (HKSCS)
`),
  ),
  sec(
    "web",
    "Web platform facts",
    "ការពិតអំពីវេទិកាវ៉ិប",
    table(`
Label mapping|The WHATWG Encoding Standard maps many labels to fewer encodings: latin1, ascii -> windows-1252; tis-620 -> windows-874; gb2312 -> GBK; ks_c_5601-1987 -> EUC-KR; sjis, ms_kanji -> Shift_JIS.|ស្តង់ដារ WHATWG Encoding ផ្គូផ្គងស្លាកច្រើនទៅការអ៊ិនកូដតិចជាង៖ latin1, ascii -> windows-1252; tis-620 -> windows-874; gb2312 -> GBK; ks_c_5601-1987 -> EUC-KR; sjis, ms_kanji -> Shift_JIS។||
TextEncoder|Only encodes UTF-8. Legacy encoding needs a table or a library.|អ៊ិនកូដតែ UTF-8 ប៉ុណ្ណោះ។ ការអ៊ិនកូដចាស់ត្រូវការតារាង ឬបណ្ណាល័យ។||
TextDecoder|Decodes UTF-8, UTF-16LE/BE and the legacy encodings above; options fatal (throw on invalid input) and ignoreBOM.|ឌីកូដ UTF-8, UTF-16LE/BE និងការអ៊ិនកូដចាស់ខាងលើ ជម្រើស fatal (បោះកំហុសពេលទិន្នន័យមិនត្រឹមត្រូវ) និង ignoreBOM។|new TextDecoder("shift_jis")|
Replacement encodings|iso-2022-kr, hz-gb-2312 and a few others decode to U+FFFD on the web on purpose (security: they could hide HTML).|iso-2022-kr, hz-gb-2312 និងខ្លះទៀតឌីកូដទៅ U+FFFD លើវ៉ិបដោយចេតនា (សុវត្ថិភាព៖ ពួកវាអាចលាក់ HTML)។||
Sniffing order|BOM first, then the HTTP charset, then <meta charset> in the first 1024 bytes, then a default (windows-1252 for most locales).|BOM មុន បន្ទាប់មក charset របស់ HTTP បន្ទាប់មក <meta charset> ក្នុង 1024 បៃដំបូង បន្ទាប់មកលំនាំដើម (windows-1252 សម្រាប់ locale ភាគច្រើន)។||
Best practice|Use UTF-8 everywhere and declare it: Content-Type: text/html; charset=utf-8 and <meta charset="utf-8">.|ប្រើ UTF-8 គ្រប់ទីកន្លែង ហើយប្រកាសវា៖ Content-Type: text/html; charset=utf-8 និង <meta charset="utf-8">។||
Khmer|No widely used legacy 8-bit charset exists for Khmer; use Unicode (UTF-8).|គ្មានការអ៊ិនកូដ 8 ប៊ីតចាស់ដែលប្រើទូលំទូលាយសម្រាប់ភាសាខ្មែរទេ ប្រើ Unicode (UTF-8)។||
`),
  ),
];
