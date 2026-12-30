import type { YamlGuide } from "../guide";

export const models: Record<string, YamlGuide> = {
  "yaml-to-java": [
    [
      "Infer Java POJO classes with private boxed fields, List collections, and getter/setter accessors from a YAML sample.",
      "សន្និដ្ឋានថ្នាក់ Java POJO ដែលមានវាល private ប្រភេទ boxed, បណ្ដុំ List និងមេតូដ getter/setter ពីឯកសារ YAML គំរូ។",
    ],
    [
      "Bootstrap strongly typed JVM domain models in a single compilation unit before wiring SnakeYAML or Jackson deserialization.",
      "បង្កើតគំរូទិន្នន័យ JVM មានប្រភេទច្បាស់លាស់ក្នុងឯកសារតែមួយ មុនភ្ជាប់ការបកប្រែទិន្នន័យជាមួយ SnakeYAML ឬ Jackson។",
    ],
    [
      "Reach for this generator when a Spring Boot or Quarkus service needs Java classes matching a sample YAML payload.",
      "ប្រើឧបករណ៍បង្កើតនេះ នៅពេលសេវា Spring Boot ឬ Quarkus ត្រូវការថ្នាក់ Java ដែលត្រូវនឹងទិន្នន័យ YAML គំរូ។",
    ],
    [
      "Paste a representative YAML document into source, select the scalar schema via version, and enter the public Java class identifier in rootName.",
      "បិទភ្ជាប់ YAML គំរូមួយក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version និងបញ្ចូលឈ្មោះថ្នាក់សាធារណៈក្នុង rootName។",
    ],
    [
      "Generate a Product class and nested Supplier helper class for binding an e-commerce catalog YAML file.",
      "បង្កើតថ្នាក់ Product និងថ្នាក់ជំនួយ Supplier ខាងក្នុង សម្រាប់ភ្ជាប់ជាមួយឯកសារ YAML កាតាឡុកពាណិជ្ជកម្មអេឡិចត្រូនិក។",
    ],
    [
      "Save the file using the exact rootName.java filename, compile with javac, and add Jackson annotations if YAML keys use hyphens.",
      "រក្សាទុកឯកសារតាមឈ្មោះ rootName.java ឱ្យដូចគ្នា ចងក្រងដោយ javac និងបន្ថែម annotation Jackson បើសោ YAML មានសញ្ញាដក។",
    ],
    [
      "Generated Java classes only declare structure; configure safe SnakeYAML constructors and Bean Validation before loading external files.",
      "ថ្នាក់ Java ដែលបង្កើតប្រកាសតែរចនាសម្ព័ន្ធ សូមកំណត់ SnakeYAML សុវត្ថិភាព និង Bean Validation មុនផ្ទុកឯកសារខាងក្រៅ។",
    ],
    "yaml-to-kotlin",
    "conversion:name",
    [
      "The supplied rootName began with a lowercase letter, digit, or unsupported punctuation symbol.",
      "ឈ្មោះ rootName ដែលបានបញ្ចូលចាប់ផ្ដើមដោយអក្សរតូច លេខ ឬមានសញ្ញាវណ្ណយុត្តិដែលមិនគាំទ្រ។",
    ],
    [
      "Start rootName with an uppercase Latin letter followed only by Latin letters and digits, such as ProductConfig.",
      "ចាប់ផ្ដើម rootName ដោយអក្សរឡាតាំងធំ ហើយប្រើតែអក្សរឡាតាំង និងលេខប៉ុណ្ណោះ ដូចជា ProductConfig។",
    ],
  ],
  "yaml-to-typescript": [
    [
      "Derive exported TypeScript interfaces with exact property keys, array annotations, and nested child types from YAML.",
      "បង្កើត interface TypeScript ដែល export រួច ជាមួយឈ្មោះសោដើម ទម្រង់ array និងប្រភេទរងខាងក្នុង ពីឯកសារ YAML។",
    ],
    [
      "Give frontend apps and Node.js adapters compile-time autocomplete and type safety over parsed YAML documents.",
      "ផ្ដល់ការបំពេញកូដស្វ័យប្រវត្តិ និងសុវត្ថិភាពប្រភេទពេលចងក្រង សម្រាប់កម្មវិធីផ្នែកមុខ និង Node.js ដែលអានឯកសារ YAML។",
    ],
    [
      "Ideal when a React, Next.js, or CLI workspace parses YAML configs into JavaScript objects and needs interface contracts.",
      "សមស្របបំផុតពេលគម្រោង React, Next.js ឬ CLI ញែកការកំណត់ YAML ជា object JavaScript ហើយត្រូវការកិច្ចសន្យា interface។",
    ],
    [
      "Load your sample YAML inside source, confirm the YAML parser revision under version, and specify the exported interface identifier in rootName.",
      "ដាក់ YAML គំរូតំណាងក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version, កំណត់ឈ្មោះ interface កំពូលក្នុង rootName រួចដំណើរការ។",
    ],
    [
      "Create TypeScript interfaces preserving quoted hyphenated keys like product-id for a typed documentation loader.",
      "បង្កើត interface TypeScript ដែលរក្សាសោមានសញ្ញាដកក្នុងសម្រង់ដូចជា product-id សម្រាប់កម្មវិធីផ្ទុកឯកសារមានប្រភេទ។",
    ],
    [
      "Review optional properties, union types, and big integers emitted as strings against multiple real YAML samples before freezing types.",
      "ពិនិត្យវាលជាជម្រើស ប្រភេទ union និងចំនួនគត់ធំដែលក្លាយជាអត្ថបទ ធៀបនឹងគំរូ YAML ពិតច្រើនមុនកំណត់ប្រភេទថេរ។",
    ],
    [
      "TypeScript interfaces disappear at runtime; validate untrusted YAML with Zod or JSON Schema before asserting the generated type.",
      "Interface របស់ TypeScript បាត់ពេលដំណើរការ សូមផ្ទៀងផ្ទាត់ YAML មិនទាន់ទុកចិត្តជាមួយ Zod ឬ JSON Schema មុនប្រើប្រភេទនោះ។",
    ],
    "yaml-to-json",
    "conversion:singleDocument",
    [
      "The YAML input contained multiple --- documents or no document at all, so a single root interface could not be inferred.",
      "ប្រភព YAML មានឯកសារច្រើនបំបែកដោយ --- ឬគ្មានឯកសារណាមួយ ដូច្នេះមិនអាចសន្និដ្ឋាន interface ឫសតែមួយបានទេ។",
    ],
    [
      "Isolate one representative YAML document containing all expected nested fields, then regenerate the TypeScript interfaces.",
      "ជ្រើសយកឯកសារ YAML គំរូតែមួយដែលមានវាលស្រទាប់ក្នុងគ្រប់គ្រាន់ រួចបង្កើត interface TypeScript ឡើងវិញ។",
    ],
  ],
  "yaml-to-python": [
    [
      "Emit Python @dataclass definitions with typing annotations and snake_case attributes ordered from nested children to root.",
      "បង្កើតនិយមន័យ @dataclass របស់ Python ជាមួយសេចក្ដីសម្គាល់ typing និងឈ្មោះវាល snake_case តាមលំដាប់ពីថ្នាក់កូនទៅថ្នាក់ឫស។",
    ],
    [
      "Turn sample YAML files into typed Python containers for ETL pipelines, FastAPI services, and automation scripts.",
      "ប្រែក្លាយឯកសារ YAML គំរូ ទៅជាថ្នាក់ផ្ទុកទិន្នន័យមានប្រភេទសម្រាប់បំពង់ ETL, សេវា FastAPI និងស្គ្រីបស្វ័យប្រវត្តិកម្ម។",
    ],
    [
      "Useful when Python engineers want structured dataclasses instead of untyped nested dictionaries from yaml.safe_load.",
      "មានប្រយោជន៍ពេលវិស្វករ Python ចង់បាន dataclass មានរចនាសម្ព័ន្ធ ជំនួសឱ្យ dictionary ស្រទាប់គ្មានប្រភេទពី yaml.safe_load។",
    ],
    [
      "Supply YAML fields through source, adjust scalar interpretation using version, and assign the primary Python dataclass symbol in rootName.",
      "ផ្ដល់ YAML គំរូក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version, កំណត់ឈ្មោះ dataclass មេក្នុង rootName រួចនាំចេញ។",
    ],
    [
      "Generate Supplier and Product dataclasses with List[str] hints for a Python inventory ingestion script.",
      "បង្កើត dataclass Supplier និង Product ដែលមានប្រភេទ List[str] សម្រាប់ស្គ្រីបនាំចូលសារពើភណ្ឌ Python។",
    ],
    [
      "Check renamed snake_case fields carefully and map raw dictionary keys explicitly instead of unpacking **data blindly.",
      "ពិនិត្យឈ្មោះវាល snake_case ដែលបានប្ដូរឱ្យល្អិតល្អន់ ហើយផ្គូផ្គងសោ dictionary ផ្ទាល់ ជំនួសឱ្យការពន្លា **data ដោយផ្ទាល់។",
    ],
    [
      "Always parse untrusted YAML with yaml.safe_load and enforce runtime validation because Python type hints are not security checks.",
      "ត្រូវប្រើ yaml.safe_load ជានិច្ចសម្រាប់ YAML មិនទាន់ទុកចិត្ត និងផ្ទៀងផ្ទាត់ពេលដំណើរការ ព្រោះ type hint របស់ Python មិនមែនជាការត្រួតពិនិត្យសុវត្ថិភាពទេ។",
    ],
    "yaml-to-json",
    "core:parse",
    [
      "Syntax errors such as misaligned indentation or broken quotes prevented the YAML parser from building an AST.",
      "កំហុសវាក្យសម្ព័ន្ធដូចជាការចូលបន្ទាត់មិនស្មើ ឬសញ្ញាសម្រង់ខូច បានរារាំងកម្មវិធីញែក YAML មិនឱ្យសង់ AST បាន។",
    ],
    [
      "Correct the invalid YAML syntax at the reported line and column before running Python dataclass generation again.",
      "ជួសជុលវាក្យសម្ព័ន្ធ YAML ដែលខុសត្រង់បន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ មុនដំណើរការបង្កើត dataclass Python ម្ដងទៀត។",
    ],
  ],
  "yaml-to-c-sharp": [
    [
      "Synthesize C# public classes with PascalCase auto-properties, List<T> collections, and JsonPropertyName bindings from YAML.",
      "បង្កើតថ្នាក់សាធារណៈ C# ដែលមាន auto-property ទម្រង់ PascalCase, បណ្ដុំ List<T> និងគុណលក្ខណៈ JsonPropertyName ពី YAML។",
    ],
    [
      "Accelerate .NET model authoring by mapping nested YAML structures into strongly typed C# classes ready for deserializers.",
      "ពន្លឿនការសរសេរគំរូ .NET ដោយផ្គូផ្គងរចនាសម្ព័ន្ធ YAML ជាស្រទាប់ ទៅជាថ្នាក់ C# មានប្រភេទច្បាស់លាស់សម្រាប់កម្មវិធីបកទិន្នន័យ។",
    ],
    [
      "Best suited for ASP.NET Core or worker services consuming YAML configurations via YamlDotNet or JSON-bridged pipelines.",
      "សមស្របបំផុតសម្រាប់សេវា ASP.NET Core ឬកម្មវិធីផ្ទៃក្រោយដែលអានការកំណត់ YAML តាម YamlDotNet ឬតាម JSON។",
    ],
    [
      "Drop your payload into source, configure legacy or core parsing via version, and declare the outer C# POCO type in rootName.",
      "បញ្ចូល YAML គំរូក្នុង source, កំណត់ YAML 1.2 ឬ 1.1 ក្នុង version, បញ្ជាក់ឈ្មោះថ្នាក់ C# ខាងក្រៅក្នុង rootName រួចបង្កើត។",
    ],
    [
      "Scaffold C# Product and Supplier DTOs preserving hyphenated YAML keys through [JsonPropertyName] attributes.",
      "បង្កើតគ្រោងថ្នាក់ DTO Product និង Supplier របស់ C# ដោយរក្សាសោ YAML មានសញ្ញាដកតាមរយៈគុណលក្ខណៈ [JsonPropertyName]។",
    ],
    [
      "Review nullable reference annotations and swap [JsonPropertyName] for [YamlMember] if binding directly with YamlDotNet.",
      "ពិនិត្យការកំណត់ nullable និងប្ដូរ [JsonPropertyName] ទៅ [YamlMember] ប្រសិនបើភ្ជាប់ផ្ទាល់ជាមួយ YamlDotNet។",
    ],
    [
      "Treat inferred C# properties as unchecked input holders and apply DataAnnotations or FluentValidation before persisting records.",
      "ចាត់ទុក property C# ដែលបានបង្កើតជាអ្នកផ្ទុកទិន្នន័យមិនទាន់ផ្ទៀងផ្ទាត់ ហើយប្រើ DataAnnotations ឬ FluentValidation មុនរក្សាទុក។",
    ],
    "yaml-to-java",
    "conversion:name",
    [
      "The rootName identifier contained spaces, hyphens, or a lowercase initial character disallowed for the C# root class.",
      "ឈ្មោះសម្គាល់ rootName មានចន្លោះ សញ្ញាដក ឬអក្សរដើមតូច ដែលមិនអនុញ្ញាតសម្រាប់ថ្នាក់ឫស C# ទេ។",
    ],
    [
      "Enter a PascalCase ASCII identifier starting with A–Z and containing only letters and digits, such as StoreConfig.",
      "បញ្ចូលឈ្មោះ ASCII ទម្រង់ PascalCase ចាប់ផ្ដើមពី A–Z និងមានតែអក្សរ និងលេខប៉ុណ្ណោះ ដូចជា StoreConfig។",
    ],
  ],
  "yaml-to-kotlin": [
    [
      "Produce immutable Kotlin data classes with val constructor parameters and typed List properties directly from YAML.",
      "បង្កើត data class Kotlin ដែលមិនអាចកែប្រែបាន ជាមួយប៉ារ៉ាម៉ែត្រ val ក្នុង constructor និង property List មានប្រភេទផ្ទាល់ពី YAML។",
    ],
    [
      "Create concise, dependency-free Kotlin models for Android apps, Ktor backends, or Gradle plugins reading YAML data.",
      "បង្កើតគំរូ Kotlin ខ្លីច្បាស់ដោយគ្មានបណ្ណាល័យបន្ថែម សម្រាប់កម្មវិធី Android, សេវា Ktor ឬ plugin Gradle ដែលអាន YAML។",
    ],
    [
      "Pick this tool when you want clean Kotlin data classes without boilerplate Gson or Moshi annotations baked in.",
      "ជ្រើសឧបករណ៍នេះ នៅពេលចង់បាន data class Kotlin ស្អាត ដោយមិនមាន annotation Gson ឬ Moshi លើសតម្រូវការ។",
    ],
    [
      "Insert example configuration under source, pick your resolution dialect with version, and name the main Kotlin data class using rootName.",
      "បញ្ចូលឯកសារ YAML តែមួយក្នុង source, កំណត់ YAML 1.2 ឬ 1.1 ក្នុង version, ដាក់ឈ្មោះ data class មេក្នុង rootName រួចដំណើរការ។",
    ],
    [
      "Model a YAML catalog record into immutable Product and Supplier data classes with Long, String, and List<String> fields.",
      "បម្លែងកំណត់ត្រាកាតាឡុក YAML ទៅជា data class Product និង Supplier ដែលមានវាល Long, String និង List<String>។",
    ],
    [
      "Add nullable defaults and @SerialName annotations where optional or hyphenated YAML keys appear across real environments.",
      "បន្ថែមតម្លៃលំនាំដើម nullable និង @SerialName ត្រង់សោ YAML ជាជម្រើស ឬមានសញ្ញាដកដែលមានក្នុងបរិស្ថានពិត។",
    ],
    [
      "Compile with kotlinc and validate incoming payloads at deserialization boundaries rather than trusting sample-inferred non-null types.",
      "ចងក្រងជាមួយ kotlinc ហើយផ្ទៀងផ្ទាត់ទិន្នន័យចូលត្រង់ចំណុចបកប្រែ ជំនួសឱ្យការទុកចិត្តទាំងស្រុងលើប្រភេទមិនទទេដែលបានសន្និដ្ឋាន។",
    ],
    "yaml-to-java",
    "conversion:mapping",
    [
      "The YAML document used unsupported constructs or non-string mapping keys that could not be projected into Kotlin properties.",
      "ឯកសារ YAML ប្រើរចនាសម្ព័ន្ធមិនគាំទ្រ ឬសោ mapping មិនមែនជាអត្ថបទ ដែលមិនអាចបម្លែងជា property របស់ Kotlin បាន។",
    ],
    [
      "Replace complex or non-string YAML keys with standard string field names so every entry maps cleanly to a Kotlin val.",
      "ជំនួសសោ YAML ស្មុគស្មាញ ឬមិនមែនអត្ថបទ ដោយឈ្មោះវាលអត្ថបទស្តង់ដារ ដើម្បីឱ្យគ្រប់ធាតុផ្គូផ្គងនឹង val របស់ Kotlin។",
    ],
  ],
  "yaml-to-go": [
    [
      "Construct exported Go struct definitions inside package models with typed slices and struct tags from a YAML input.",
      "បង្កើតនិយមន័យ struct Go សាធារណៈក្នុង package models ជាមួយ slice មានប្រភេទ និង struct tag ពីទិន្នន័យ YAML។",
    ],
    [
      "Turn YAML configuration samples into idiomatic Go structs with int64, bool, string, and slice fields ready for microservices.",
      "ប្រែក្លាយ YAML គំរូទៅជា Go struct តាមស្តង់ដារ ជាមួយវាល int64, bool, string និង slice សម្រាប់សេវា microservice។",
    ],
    [
      "Handy before writing unmarshaling code in Go CLI tools, Kubernetes operators, or backend services loading YAML files.",
      "ងាយស្រួលមុនសរសេរកូដ unmarshal ក្នុងឧបករណ៍ CLI Go, កម្មវិធី Kubernetes operator ឬសេវាផ្ទៃក្រោយដែលផ្ទុក YAML។",
    ],
    [
      "Place structured YAML inside source, toggle 1.2 or 1.1 decoding in version, and type the exported Go struct identifier into rootName.",
      "ដាក់អត្ថបទ YAML ក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version, វាយឈ្មោះ Go struct សាធារណៈក្នុង rootName រួចបម្លែង។",
    ],
    [
      "Generate Product and Supplier structs with tagged fields for unmarshaling deployment settings in Go.",
      "បង្កើត struct Product និង Supplier ដែលមាន field tag សម្រាប់បកប្រែការកំណត់ដាក់ពង្រាយនៅក្នុងភាសា Go។",
    ],
    [
      'Run gofmt, adjust package names, and add yaml:"key" struct tags alongside the generated json tags if using gopkg.in/yaml.v3.',
      'ដំណើរការ gofmt កែឈ្មោះ package និងបន្ថែម struct tag yaml:"key" ទន្ទឹមនឹង tag json ប្រសិនបើប្រើ gopkg.in/yaml.v3។',
    ],
    [
      "Enforce reader size limits and KnownFields strict decoding in Go so untrusted YAML inputs cannot smuggle unexpected fields.",
      "កំណត់ដែនទំហំអាន និងបើក KnownFields strict decoding ក្នុង Go ដើម្បីកុំឱ្យ YAML មិនទាន់ទុកចិត្តលួចបញ្ចូលវាលចម្លែក។",
    ],
    "yaml-to-typescript",
    "conversion:name",
    [
      "The provided rootName did not begin with an uppercase Latin letter or included characters invalid for an exported Go type.",
      "ឈ្មោះ rootName ដែលបានផ្ដល់មិនចាប់ផ្ដើមដោយអក្សរឡាតាំងធំ ឬមានតួអក្សរមិនត្រឹមត្រូវសម្រាប់ប្រភេទ Go សាធារណៈ។",
    ],
    [
      "Choose a capitalized alphanumeric struct name like ServiceSpec with no underscores or punctuation, then generate again.",
      "ជ្រើសឈ្មោះ struct ចាប់ផ្ដើមដោយអក្សរធំមានតែអក្សរ និងលេខដូចជា ServiceSpec ដោយគ្មានសញ្ញាផ្សេង រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "yaml-to-php": [
    [
      "Build strict-typed PHP 8 value classes with public typed properties and PHPDoc array annotations from a YAML payload.",
      "បង្កើតថ្នាក់ PHP 8 ប្រភេទតឹងរ៉ឹង (strict_types) ដែលមាន property សាធារណៈមានប្រភេទ និង PHPDoc array ពីទិន្នន័យ YAML។",
    ],
    [
      "Separate typed PHP domain objects from Symfony Yaml parsing logic when ingesting structured configuration files.",
      "បំបែក object ដែន PHP មានប្រភេទចេញពីកូដញែក Symfony Yaml នៅពេលនាំចូលឯកសារកំណត់មានរចនាសម្ព័ន្ធ។",
    ],
    [
      "Targeted at Laravel, Symfony, and modern PHP 8 services migrating raw associative arrays into strongly typed DTO classes.",
      "រចនាសម្រាប់សេវា Laravel, Symfony និង PHP 8 សម័យថ្មី ដែលផ្លាស់ប្ដូរពី associative array ធម្មតាទៅជាថ្នាក់ DTO មានប្រភេទ។",
    ],
    [
      "Provide an example object via source, choose the YAML dialect through version, and define the top PHP 8 class name inside rootName.",
      "ផ្ដល់ YAML គំរូមួយក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version, កំណត់ឈ្មោះថ្នាក់ PHP មេក្នុង rootName រួចនាំចេញ។",
    ],
    [
      "Generate strict_types Supplier and Product classes complete with /** @var string[] */ hints for a Laravel config importer.",
      "បង្កើតថ្នាក់ Supplier និង Product មាន strict_types ព្រមទាំង /** @var string[] */ សម្រាប់កម្មវិធីនាំចូលការកំណត់ Laravel។",
    ],
    [
      "Lint the saved file with php -l, add namespaces and constructors, and map hyphenated YAML keys explicitly during hydration.",
      "ពិនិត្យវាក្យសម្ព័ន្ធឯកសារដោយ php -l បន្ថែម namespace និង constructor រួចផ្គូផ្គងសោមានសញ្ញាដកឱ្យច្បាស់ពេលបំពេញទិន្នន័យ។",
    ],
    [
      "Disable PHP object deserialization flags when calling Symfony Yaml::parse so untrusted YAML cannot instantiate arbitrary classes.",
      "បិទទង់បកប្រែ PHP object ពេលហៅ Symfony Yaml::parse ដើម្បីកុំឱ្យ YAML មិនទាន់ទុកចិត្តអាចបង្កើតថ្នាក់ចៃដន្យបាន។",
    ],
    "yaml-to-python",
    "conversion:singleDocument",
    [
      "The source was blank or held multiple YAML documents separated by --- instead of one root object for PHP class inference.",
      "ប្រភពទទេ ឬមានឯកសារ YAML ច្រើនបំបែកដោយ --- ជំនួសឱ្យ object ឫសតែមួយសម្រាប់សន្និដ្ឋានថ្នាក់ PHP។",
    ],
    [
      "Supply a single YAML document representing the target record shape, then rerun the PHP class generator.",
      "ផ្ដល់ឯកសារ YAML តែមួយដែលតំណាងឱ្យទម្រង់កំណត់ត្រាគោលដៅ រួចដំណើរការឧបករណ៍បង្កើតថ្នាក់ PHP ម្ដងទៀត។",
    ],
  ],
};
