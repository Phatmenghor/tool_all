import type { DocText } from "../types";

export const pair = (en: string, kh: string): DocText => ({ en, kh });

export const guidance: Record<string, DocText> = {
  "hash-generators": pair(
    "Compare digests only after matching input bytes and output encoding. A newline changes a text digest.",
    "ផ្ទៀងផ្ទាត់បៃ និងទម្រង់លទ្ធផលមុនប្រៀបធៀបតម្លៃហាស។ ការចុះបន្ទាត់ថ្មីផ្លាស់ប្តូរតម្លៃហាស។",
  ),
  "hmac-and-message-authentication": pair(
    "Both parties need the same secret key, message bytes and algorithm to reproduce the tag.",
    "ភាគីទាំងពីរត្រូវប្រើសោសម្ងាត់ បៃសារ និងក្បួនដោះស្រាយដូចគ្នាដើម្បីបង្កើតតម្លៃផ្ទៀងផ្ទាត់ដូចគ្នា។",
  ),
  "symmetric-encryption": pair(
    "Retain the key and the parameters used to encrypt. For authenticated modes, decryption also requires the original tag and associated data.",
    "រក្សាសោ និងប៉ារ៉ាម៉ែត្រដែលប្រើសម្រាប់អ៊ិនគ្រីប។ ការឌិគ្រីបក្នុងរបៀបដែលមានការផ្ទៀងផ្ទាត់ត្រូវការស្លាក និងទិន្នន័យពាក់ព័ន្ធដើម។",
  ),
  "asymmetric-encryption": pair(
    "Match the key format and scheme to the peer application. Keep private key material on the generating side.",
    "ជ្រើសទម្រង់សោ និងគ្រោងឱ្យត្រូវនឹងកម្មវិធីម្ខាងទៀត។ រក្សាសោឯកជននៅខាងអ្នកបង្កើត។",
  ),
  "password-hashing-and-key-derivation": pair(
    "Record the salt, cost parameters and algorithm with the derived value so you can reproduce the check.",
    "រក្សាអំបិល ប៉ារ៉ាម៉ែត្រចំណាយ និងក្បួនដោះស្រាយជាមួយលទ្ធផល ដើម្បីអាចផ្ទៀងផ្ទាត់ឡើងវិញ។",
  ),
  "digital-signatures": pair(
    "Check the signature against the original bytes with the signer's public key. Text re-encoding can change the signed bytes.",
    "ផ្ទៀងផ្ទាត់ហត្ថលេខាជាមួយបៃដើម និងសោសាធារណៈរបស់អ្នកចុះហត្ថលេខា។ ការប្ដូរកូដអត្ថបទអាចផ្លាស់ប្ដូរបៃ។",
  ),
  "checksums-and-file-integrity": pair(
    "For an integrity check, obtain the expected checksum separately from a trusted source and compare the entire value.",
    "ពេលពិនិត្យភាពគង់វង្ស សូមយកតម្លៃ checksum ដែលរំពឹងទុកពីប្រភពដែលទុកចិត្ត ហើយប្រៀបធៀបតម្លៃទាំងមូល។",
  ),
  "key-secret-and-random-generators": pair(
    "Match length and encoding to the consuming application. Generators produce fresh values for each run.",
    "កំណត់ប្រវែង និងទម្រង់កូដឱ្យត្រូវនឹងកម្មវិធីដែលប្រើលទ្ធផល។ ឧបករណ៍បង្កើតផ្ដល់តម្លៃថ្មីរាល់ពេលដំណើរការ។",
  ),
  "certificates-and-key-management": pair(
    "Confirm the container format, certificate subject and key type before importing the result into another application.",
    "ពិនិត្យទម្រង់ឯកសារ ប្រធានបទវិញ្ញាបនបត្រ និងប្រភេទសោមុននាំចូលលទ្ធផលទៅកម្មវិធីផ្សេង។",
  ),
  "jwt-and-token-security": pair(
    "Read expiry and issuer claims in the context of the relying service. Decoding claims alone proves neither origin nor authorization.",
    "ពិនិត្យពេលផុតកំណត់ និងអ្នកចេញតាមលក្ខខណ្ឌសេវាកម្ម។ ការឌិកូដតែឯងមិនអាចបញ្ជាក់ប្រភព ឬសិទ្ធិប្រើប្រាស់បានទេ។",
  ),
  "one-time-password-and-authentication": pair(
    "Match the authenticator's secret, digit count and counter or time step. Keep enrollment URIs private.",
    "ផ្គូផ្គងសោសម្ងាត់ ចំនួនខ្ទង់ និងតម្លៃរាប់ ឬចន្លោះពេលទៅនឹងកម្មវិធីផ្ទៀងផ្ទាត់។ រក្សា URI ចុះឈ្មោះជាសម្ងាត់។",
  ),
  "file-and-message-encryption": pair(
    "Keep the original until a test decryption produces identical bytes. The envelope format determines which application can read the result.",
    "រក្សាឯកសារដើមរហូតដល់សាកល្បងឌិគ្រីបបានបៃដូចដើម។ ទម្រង់កញ្ចប់កំណត់ថាកម្មវិធីណាអាចអានលទ្ធផលបាន។",
  ),
  "hash-and-cryptography-analysis": pair(
    "Interpret the report with the original algorithm and configuration. Format and length alone can match several algorithms.",
    "បកស្រាយរបាយការណ៍ដោយពិនិត្យក្បួនដោះស្រាយ និងការកំណត់ដើម។ ទម្រង់ និងប្រវែងអាចត្រូវនឹងក្បួនដោះស្រាយច្រើន។",
  ),
  "post-quantum-cryptography": pair(
    "Use the same parameter set on both sides and preserve the full encoded key, ciphertext or signature.",
    "ប្រើសំណុំប៉ារ៉ាម៉ែត្រដូចគ្នាទាំងពីរភាគី ហើយរក្សាតម្លៃសោ សារកូដ ឬហត្ថលេខាទាំងមូល។",
  ),
  "learning-and-references": pair(
    "Choose a section or search by term. Clear the search to restore the full set of entries.",
    "ជ្រើសផ្នែក ឬស្វែងរកតាមពាក្យ។ លុបពាក្យស្វែងរកដើម្បីបង្ហាញធាតុទាំងអស់ឡើងវិញ។",
  ),
};
