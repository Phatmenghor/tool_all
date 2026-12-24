/* Format and operation limits that affect reproducibility or safe use. */
import { both } from "./content";
import type { DocText } from "../types";

const eventMapping = both(
  "This tool pair uses ordered XML events. Namespaces, attributes, XML text and comments are represented as data. XML byte encoding and entity spelling can change.",
  "ឧបករណ៍ទាំងពីរប្រើព្រឹត្តិការណ៍ XML តាមលំដាប់។ Namespace គុណលក្ខណៈ អត្ថបទ XML និងមតិយោបល់ត្រូវបានតំណាងជាទិន្នន័យ។ កូដបៃ និងរបៀបសរសេរ entity ក្នុង XML អាចផ្លាស់ប្ដូរ។",
);
const model = both(
  "A sample suggests field types but cannot establish optionality for values absent from the sample. Compile the model before using it and review naming changes.",
  "ទិន្នន័យគំរូអាចបង្ហាញប្រភេទវាល ប៉ុន្តែមិនអាចកំណត់ភាពជាជម្រើសសម្រាប់តម្លៃដែលមិនមានក្នុងគំរូ។ ចងក្រងគំរូ និងពិនិត្យការផ្លាស់ប្ដូរឈ្មោះមុនប្រើ។",
);
const platform = both(
  "This browser check covers its published structural and semantic rules. Check the complete file with the consumer's own schema and version-specific tooling.",
  "ការពិនិត្យក្នុងកម្មវិធីរុករកគ្របដណ្ដប់លើច្បាប់រចនាសម្ព័ន្ធ និងអត្ថន័យដែលបានកំណត់។ ពិនិត្យឯកសារទាំងមូលដោយប្រើ schema និងឧបករណ៍តាមកំណែរបស់កម្មវិធីទទួល។",
);
export const notes: Record<string, DocText> = {
  "yaml-to-xml": eventMapping,
  "xml-to-yaml": eventMapping,
  "yaml-to-json": both(
    "When present, YAML comments, tags and alias identity are omitted from JSON. Multiple documents are represented by an array.",
    "មតិយោបល់ tag និងអត្តសញ្ញាណ alias របស់ YAML ត្រូវបានរំលងក្នុង JSON។ ឯកសារច្រើនត្រូវបានតំណាងដោយ array។",
  ),
  "json-to-yaml": both(
    "Use the version dropdown if another application's YAML consumer uses a different schema. The legacy converter defaults to YAML 1.1.",
    "ប្រើបញ្ជីជ្រើសរើសកំណែបើកម្មវិធីទទួល YAML ប្រើ schema ផ្សេង។ កម្មវិធីបម្លែងចាស់កំណត់លំនាំដើមជា YAML 1.1។",
  ),
  "yaml-to-csv": both(
    "CSV is a flat text format. Leave formula protection enabled before opening the file in a spreadsheet application.",
    "CSV ជាទម្រង់អត្ថបទរាប។ ទុកការការពាររូបមន្តឱ្យបើកមុនបើកឯកសារក្នុងកម្មវិធីសៀវភៅបញ្ជី។",
  ),
  "csv-to-yaml": both(
    "Start with the correct delimiter and retain strings for identifiers with leading zeros.",
    "ចាប់ផ្ដើមពីសញ្ញាបំបែកដែលត្រឹមត្រូវ ហើយរក្សាខ្សែអក្សរសម្រាប់តម្លៃសម្គាល់ដែលចាប់ផ្ដើមដោយសូន្យ។",
  ),
  "excel-to-yaml": both(
    "Choose one XLSX worksheet. Review reported changes to workbook features and types before replacing your source.",
    "ជ្រើសសន្លឹកការងារ XLSX មួយ។ ពិនិត្យការផ្លាស់ប្ដូរមុខងារ និងប្រភេទទិន្នន័យដែលបានរាយការណ៍មុនជំនួសប្រភព។",
  ),
  "yaml-to-sql": both(
    "The destination table must already exist with compatible columns. Review the statements before running them against any database.",
    "តារាងគោលដៅត្រូវមានរួចជាមួយជួរឈរដែលត្រូវគ្នា។ ពិនិត្យពាក្យបញ្ជាមុនដំណើរការលើមូលដ្ឋានទិន្នន័យ។",
  ),
  "yaml-to-env": both(
    "The output is for compatible dotenv consumers. Inspect quoting and avoid sourcing generated text as shell commands.",
    "លទ្ធផលសម្រាប់កម្មវិធី dotenv ដែលត្រូវគ្នា។ ពិនិត្យសញ្ញាសម្រង់ និងជៀសវាងដំណើរការអត្ថបទដែលបានបង្កើតជាពាក្យបញ្ជា shell។",
  ),
  "env-to-yaml": both(
    "Supply literal assignments. Environment settings from the running machine are outside the example input.",
    "ផ្ដល់ការកំណត់តម្លៃផ្ទាល់។ ការកំណត់បរិស្ថានពីម៉ាស៊ីនដែលកំពុងដំណើរការស្ថិតក្រៅទិន្នន័យបញ្ចូលគំរូ។",
  ),
  "yaml-template-generator": both(
    "Use quoted {{name}} placeholders inside scalar values and put the names in the second YAML mapping. An entire placeholder can represent a typed value.",
    "ប្រើ placeholder {{name}} ក្នុងសញ្ញាសម្រង់នៅក្នុងតម្លៃ scalar ហើយដាក់ឈ្មោះក្នុង mapping YAML ទីពីរ។ Placeholder ដែលកាន់កាប់តម្លៃទាំងមូលអាចតំណាងឱ្យតម្លៃមានប្រភេទ។",
  ),
  "yaml-environment-config-generator": both(
    "Use a base mapping plus optional dev, stage or prod mappings. An environment's keys override those in the base.",
    "ប្រើ mapping base និង mapping dev, stage ឬ prod ជាជម្រើស។ សោក្នុងបរិស្ថានដែលបានជ្រើសកំណត់ជាន់លើតម្លៃក្នុង base។",
  ),
  "yaml-application-config-generator": both(
    "Supply a name, an optional port from 1 to 65535, and optional settings as a mapping.",
    "ផ្ដល់ name និងអាចបន្ថែម port ពី 1 ដល់ 65535 និង settings ជា mapping។",
  ),
  "yaml-multi-document-generator": both(
    "Provide a sequence whose items become individual documents.",
    "ផ្ដល់ sequence ដែលធាតុនីមួយៗនឹងក្លាយជាឯកសារដាច់ដោយឡែក។",
  ),
  "yaml-schema-generator": both(
    "The generated draft 2020-12 schema describes observed values. Review required fields and specify business constraints before reusing it.",
    "Schema draft 2020-12 ដែលបានបង្កើតពិពណ៌នាតម្លៃដែលមានក្នុងគំរូ។ ពិនិត្យវាលដែលទាមទារ និងកំណត់លក្ខខណ្ឌអាជីវកម្មមុនប្រើឡើងវិញ។",
  ),
  "yaml-schema-validator": both(
    "YAML is projected into the JSON data model. The schema can reference its own fragments, and regular expression support is bounded.",
    "YAML ត្រូវបានតំណាងក្នុងគំរូទិន្នន័យ JSON។ Schema អាចយោងទៅផ្នែកក្នុងឯកសារខ្លួន ហើយការគាំទ្រកន្សោមធម្មតាមានកំណត់។",
  ),
  "yaml-semantic-comparison": both(
    "Mapping order is ignored. Sequence order and scalar type still affect equality.",
    "មិនគិតលំដាប់ mapping។ លំដាប់ sequence និងប្រភេទ scalar នៅតែជះឥទ្ធិពលលើភាពស្មើគ្នា។",
  ),
  "yaml-merge": both(
    "Deep merges mappings and replaces arrays. Append concatenates arrays. By-key matches array records by the chosen identifier field.",
    "Deep បញ្ចូល mapping តាមជាន់ និងជំនួស array។ Append ភ្ជាប់ array។ By-key ផ្គូផ្គងកំណត់ត្រា array តាមវាលសម្គាល់ដែលបានជ្រើស។",
  ),
  "yaml-unflattener": both(
    "Use the same style as the flattener. Array indexes must start at zero with no gaps, and a path cannot be both leaf and parent.",
    "ប្រើទម្រង់ដូចកម្មវិធីពង្រាប។ លេខលំដាប់ array ត្រូវចាប់ផ្ដើមពីសូន្យដោយគ្មានចន្លោះ ហើយផ្លូវមួយមិនអាចជាថ្នាំងចុង និងថ្នាំងមេក្នុងពេលតែមួយ។",
  ),
  "yaml-indentation-fixer": both(
    "The tool can normalize valid indentation and repairs leading tabs only when that simple change yields a parseable document. Review inferred repairs.",
    "ឧបករណ៍អាចរៀបចំការចូលបន្ទាត់ដែលត្រឹមត្រូវ និងកែ tab នៅខាងដើមតែក្នុងករណីដែលការកែនេះធ្វើឱ្យអាចញែកឯកសារបាន។ ពិនិត្យការកែដែលបានប៉ាន់ប្រមាណ។",
  ),
  "yaml-anchor-resolver": both(
    "Alias expansion uses bounded data projection. The output replaces references with values, so comments and tag presentation can be lost.",
    "ការពង្រីក alias ប្រើការតំណាងទិន្នន័យដែលមានដែនកំណត់។ លទ្ធផលជំនួសសេចក្ដីយោងដោយតម្លៃ ដូច្នេះមតិយោបល់ និងទម្រង់ tag អាចបាត់បង់។",
  ),
  "kubernetes-secret-generator": both(
    "Both data and stringData expose secret material. Base64 is a transport representation. Keep the manifest with your managed secrets.",
    "ទាំង data និង stringData បង្ហាញព័ត៌មានសម្ងាត់។ Base64 ជាទម្រង់សម្រាប់ផ្ទេរទិន្នន័យ។ រក្សា manifest ជាមួយព័ត៌មានសម្ងាត់ដែលបានគ្រប់គ្រងរបស់អ្នក។",
  ),
  "kubernetes-persistentvolume-generator": both(
    "Review the export server and filesystem path. Use a storage backend available to the target cluster.",
    "ពិនិត្យម៉ាស៊ីនមេដែលផ្ដល់ការនាំចេញ និងផ្លូវប្រព័ន្ធឯកសារ។ ប្រើប្រព័ន្ធផ្ទុកដែល cluster គោលដៅអាចប្រើបាន។",
  ),
  "kubernetes-rbac-generator": both(
    "Check resource scope and the service account or subject before applying the generated Role and RoleBinding.",
    "ពិនិត្យវិសាលភាពធនធាន និងគណនីសេវា ឬប្រធានបទមុនអនុវត្ត Role និង RoleBinding ដែលបានបង្កើត។",
  ),
  "kubernetes-networkpolicy-generator": both(
    "NetworkPolicy enforcement depends on the cluster's network plugin. Verify allowed and denied traffic in the target namespace.",
    "ការអនុវត្ត NetworkPolicy អាស្រ័យលើកម្មវិធីបន្ថែមបណ្ដាញរបស់ cluster។ ផ្ទៀងផ្ទាត់ចរាចរណ៍ដែលអនុញ្ញាត និងបដិសេធក្នុង namespace គោលដៅ។",
  ),
  "docker-compose-converter": both(
    "A platform conversion is a projection. Review health, storage, service dependencies, network and profile behavior in the destination.",
    "ការបម្លែងឆ្លងវេទិកាជាការតំណាងផ្នែកខ្លះ។ ពិនិត្យសុខភាពសេវា កន្លែងផ្ទុក ភាពពឹងផ្អែក បណ្ដាញ និងឥរិយាបថ profile នៅគោលដៅ។",
  ),
  "spring-boot-profile-generator": both(
    "Supply base settings and activate the conditional document with spring.config.activate.on-profile. Check precedence with your other property sources.",
    "ផ្ដល់ការកំណត់មូលដ្ឋាន ហើយធ្វើឱ្យឯកសារតាមលក្ខខណ្ឌសកម្មដោយប្រើ spring.config.activate.on-profile។ ពិនិត្យអាទិភាពជាមួយប្រភព property ផ្សេងទៀត។",
  ),
  "openapi-yaml-validator": both(
    "Use a validator for the declared OpenAPI 3.0 or 3.1 version when checking full schema and operation semantics.",
    "ប្រើកម្មវិធីផ្ទៀងផ្ទាត់ដែលត្រូវនឹង OpenAPI 3.0 ឬ 3.1 ដែលបានប្រកាស ដើម្បីពិនិត្យ schema និងអត្ថន័យប្រតិបត្តិការទាំងមូល។",
  ),
  "asyncapi-yaml-validator": both(
    "AsyncAPI 2.x declares publish or subscribe under channels. AsyncAPI 3.x describes operations separately and adds channel references.",
    "AsyncAPI 2.x ប្រកាស publish ឬ subscribe ក្រោម channel។ AsyncAPI 3.x ពិពណ៌នាប្រតិបត្តិការដោយឡែក និងបន្ថែមសេចក្ដីយោង channel។",
  ),
  "swagger-yaml-viewer": both(
    "The viewer reads a pasted definition locally. Review server URLs in the description before using them in an API client.",
    "កម្មវិធីមើលអានការកំណត់ដែលបានបិទភ្ជាប់ក្នុងកម្មវិធីរុករក។ ពិនិត្យ URL ម៉ាស៊ីនមេក្នុងការពិពណ៌នាមុនប្រើក្នុង API client។",
  ),
  "cloudformation-template-validator": both(
    "Intrinsic tags such as !Ref and !Sub remain data during browser validation. CloudFormation resolves them in the target stack context.",
    "Tag intrinsic ដូចជា !Ref និង !Sub នៅតែជាទិន្នន័យពេលកម្មវិធីរុករកផ្ទៀងផ្ទាត់។ CloudFormation បកស្រាយពួកវាក្នុងបរិបទ stack គោលដៅ។",
  ),
};

for (const language of ["java", "typescript", "python", "c-sharp", "kotlin", "go", "php"]) notes[`yaml-to-${language}`] = model;

export function toolNote(slug: string, group: string): DocText | undefined {
  return (
    notes[slug] ??
    (slug.endsWith("-validator") && ["docker-and-kubernetes", "ci-cd-and-automation", "application-and-api-configuration"].includes(group)
      ? platform
      : undefined)
  );
}
