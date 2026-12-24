import type { YamlGuide } from "../guide";

export const ci: Record<string, YamlGuide> = {
  "github-actions-workflow-generator": [
    [
      "Build a minimal GitHub Actions workflow YAML with SHA-pinned setup actions and read-only token permissions.",
      "បង្កើតឯកសារ GitHub Actions workflow YAML មូលដ្ឋាន ដែលមាន action ភ្ជាប់តាម commit SHA និងសិទ្ធិ token ត្រឹមអាន។",
    ],
    [
      "Scaffold a repeatable pull-request and push test workflow without looking up pinned action digests manually.",
      "រៀបចំគ្រោង workflow សាកល្បងសម្រាប់ push និង pull request ដោយមិនបាច់ស្វែងរក commit SHA របស់ action ដោយដៃ។",
    ],
    [
      "Reach for this generator when onboarding a Node.js or Python repository to GitHub Actions for the first time.",
      "ប្រើឧបករណ៍នេះពេលចាប់ផ្ដើមបន្ថែម GitHub Actions ទៅឃ្លាំងកូដ Node.js ឬ Python ជាលើកដំបូង។",
    ],
    [
      "Set job to a valid job identifier, choose node or python in task, and enter the default branch before running.",
      "កំណត់ឈ្មោះសម្គាល់ការងារក្នុង job ជ្រើស node ឬ python ក្នុង task ហើយបញ្ចូល branch គោលដៅមុនដំណើរការ។",
    ],
    [
      "Create .github/workflows/ci.yml that checks out code, caches npm packages, and runs unit tests on main.",
      "បង្កើតឯកសារ .github/workflows/ci.yml ដើម្បីទាញកូដ រក្សា cache របស់ npm និងដំណើរការការសាកល្បងលើ main។",
    ],
    [
      "Commit the generated workflow alongside a lockfile so npm ci or unittest runs deterministically across runners.",
      "រក្សាទុក workflow ដែលបានបង្កើតជាមួយ lockfile ដើម្បីឱ្យ npm ci ឬ unittest ដំណើរការដូចគ្នាលើគ្រប់ runner។",
    ],
    [
      "Keep persist-credentials disabled on checkout and retain contents: read unless a later step truly needs write scope.",
      "រក្សា persist-credentials ជា false លើ checkout និងទុក contents: read លុះត្រាជំហានក្រោយពិតជាត្រូវសិទ្ធិសរសេរ។",
    ],
    "github-actions-workflow-validator",
    "platform:identifier",
    [
      "The job field starts with a number, includes spaces, or contains punctuation outside letters, digits, dashes, and underscores.",
      "វាល job ចាប់ផ្ដើមដោយលេខ មានដកឃ្លា ឬមានសញ្ញាពិសេសក្រៅពីអក្សរ លេខ សញ្ញាដក និងសញ្ញាគូសក្រោម។",
    ],
    [
      "Rename job to begin with a letter, such as unit-tests or lint_check, and regenerate the workflow file.",
      "ប្ដូរឈ្មោះ job ឱ្យចាប់ផ្ដើមដោយអក្សរ ដូចជា unit-tests ឬ lint_check រួចបង្កើតឯកសារ workflow ម្ដងទៀត។",
    ],
  ],
  "github-actions-workflow-validator": [
    [
      "Inspect a GitHub Actions YAML workflow for structural errors, broken job dependencies, unpinned actions, and injection risks.",
      "ត្រួតពិនិត្យឯកសារ GitHub Actions workflow YAML ដើម្បីរកកំហុសរចនាសម្ព័ន្ធ ភាពពឹងផ្អែក job ខូច action មិនភ្ជាប់ SHA និងហានិភ័យចាក់បញ្ចូលកូដ។",
    ],
    [
      "Catch invalid keys, cyclic needs graphs, and unsafe github.event shell expansions before pushing workflow edits.",
      "ចាប់កំហុសសោមិនត្រឹមត្រូវ រង្វង់ needs និងការពង្រីក github.event មិនមានសុវត្ថិភាពក្នុង shell មុនរុញការកែ workflow ឡើងឃ្លាំងកូដ។",
    ],
    [
      "Run an offline audit right after modifying triggers, strategy matrices, or reusable workflow calls in .github/workflows.",
      "ប្រើដើម្បីពិនិត្យក្រៅបណ្ដាញភ្លាមៗក្រោយកែ trigger, strategy matrix ឬការហៅ reusable workflow ក្នុង .github/workflows។",
    ],
    [
      "Paste the complete workflow document into source and run the check to review line-level errors and security warnings.",
      "បិទភ្ជាប់ឯកសារ workflow ទាំងមូលទៅក្នុង source រួចដំណើរការដើម្បីពិនិត្យកំហុស និងការព្រមានសុវត្ថិភាពតាមទីតាំង។",
    ],
    [
      "Verify that a multi-job release pipeline declares permissions, valid runs-on labels, and acyclic needs references.",
      "ផ្ទៀងផ្ទាត់ថា release pipeline ដែលមាន job ច្រើនបានប្រកាស permissions, runs-on ត្រឹមត្រូវ និងគ្មានវដ្ត needs។",
    ],
    [
      "Pair this browser validator with actionlint in pre-commit hooks to cover full expression typing and runner schemas.",
      "ប្រើឧបករណ៍ផ្ទៀងផ្ទាត់នេះរួមជាមួយ actionlint ក្នុង pre-commit hook ដើម្បីគ្របដណ្ដប់ការពិនិត្យកន្សោម និង schema ពេញលេញ។",
    ],
    [
      "Route untrusted pull-request fields through step env variables rather than interpolating ${{ github.event.* }} inside run.",
      "ផ្ញើទិន្នន័យ pull request ដែលមិនទុកចិត្តតាមអថេរ env របស់ជំហាន ជំនួសការដាក់ ${{ github.event.* }} ផ្ទាល់ក្នុង run។",
    ],
    "github-actions-workflow-generator",
    "platform:aWorkflowMustBeAMapping",
    [
      "The pasted source parses as a YAML sequence, scalar, or empty document instead of a top-level mapping.",
      "ខ្លឹមសារដែលបិទភ្ជាប់ក្នុង source ញែកបានជា sequence, scalar ឬឯកសារទទេ ជំនួសឱ្យ mapping ថ្នាក់កំពូល។",
    ],
    [
      "Ensure the root document contains mapping keys like name, on, and jobs without leading list dashes.",
      "ត្រូវប្រាកដថាឯកសារឫសមានសោ mapping ដូចជា name, on និង jobs ដោយគ្មានសញ្ញាដកបញ្ជីនៅខាងដើម។",
    ],
  ],
  "gitlab-ci-cd-generator": [
    [
      "Produce a starter .gitlab-ci.yml pipeline with a declared test stage, container image, and runnable script block.",
      "បង្កើតឯកសារ .gitlab-ci.yml មូលដ្ឋានដែលមាន stage សាកល្បង container image និងប្លុក script ដែលអាចដំណើរការបាន។",
    ],
    [
      "Assemble clean GitLab CI job YAML quickly when spinning up automated testing on Docker-based shared runners.",
      "រៀបចំ YAML សម្រាប់ការងារ GitLab CI បានលឿនពេលបង្កើតការសាកល្បងស្វ័យប្រវត្តិលើ Docker shared runner។",
    ],
    [
      "Start here whenever a new GitLab repository needs a baseline .gitlab-ci.yml before adding cache or deploy stages.",
      "ចាប់ផ្ដើមពីឧបករណ៍នេះរាល់ពេលឃ្លាំងកូដ GitLab ថ្មីត្រូវការ .gitlab-ci.yml មូលដ្ឋានមុនបន្ថែម cache ឬដំណាក់កាល deploy។",
    ],
    [
      "Provide a valid job name, pick node or python in task, and optionally override the default container tag in image.",
      "បញ្ចូលឈ្មោះ job ត្រឹមត្រូវ ជ្រើស node ឬ python ក្នុង task ហើយអាចកំណត់ container tag ផ្ទាល់ខ្លួនក្នុង image។",
    ],
    [
      "Generate a lightweight node:22-alpine test job for a frontend monorepo targeting GitLab SaaS runners.",
      "បង្កើតការងារសាកល្បង node:22-alpine ស្រាលមួយសម្រាប់គម្រោង frontend ដែលដំណើរការលើ GitLab SaaS runner។",
    ],
    [
      "Pin image to a specific digest or minor version so upstream base image updates cannot unexpectedly break builds.",
      "កំណត់ image ទៅកំណែរង ឬ digest ជាក់លាក់ ដើម្បីកុំឱ្យការអាប់ដេត base image ខាងក្រៅធ្វើឱ្យ build បរាជ័យដោយមិនដឹងខ្លួន។",
    ],
    [
      "Store registry credentials and deploy tokens as masked GitLab CI/CD variables rather than hardcoding them in script.",
      "រក្សាទុកព័ត៌មានចូល registry និង deploy token ជា GitLab CI/CD variables ដែលបានបិទបាំង ជំនួសការសរសេរផ្ទាល់ក្នុង script។",
    ],
    "gitlab-ci-cd-validator",
    "platform:identifier",
    [
      "The chosen job identifier violates the allowed naming pattern by starting with punctuation or containing whitespace.",
      "ឈ្មោះសម្គាល់ job ដែលបានបញ្ចូលខុសលំនាំអនុញ្ញាត ដោយចាប់ផ្ដើមពីសញ្ញាពិសេស ឬមានដកឃ្លានៅខាងក្នុង។",
    ],
    [
      "Enter an alphanumeric job key starting with a letter, like test_suite or verify-api, then run again.",
      "បញ្ចូលឈ្មោះ job ដែលចាប់ផ្ដើមដោយអក្សរ ដូចជា test_suite ឬ verify-api រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "gitlab-ci-cd-validator": [
    [
      "Validate .gitlab-ci.yml locally for undeclared stages, missing job scripts, cyclic needs graphs, and exposed secrets.",
      "ផ្ទៀងផ្ទាត់ .gitlab-ci.yml ក្នុងកម្មវិធីរុករកដើម្បីរក stage មិនបានប្រកាស job ខ្វះ script រង្វង់ needs និងព័ត៌មានសម្ងាត់ដែលបង្ហាញ។",
    ],
    [
      "Detect broken DAG dependencies and malformed visible job mappings prior to committing changes to a GitLab branch.",
      "ស្វែងរកភាពពឹងផ្អែក DAG ដែលខូច និង mapping ការងារមិនត្រឹមត្រូវមុនពេល commit ការផ្លាស់ប្ដូរទៅសាខា GitLab។",
    ],
    [
      "Check complex multi-stage GitLab pipelines whenever you refactor hidden templates, stage names, or cross-job needs.",
      "ពិនិត្យ GitLab pipeline ច្រើនដំណាក់កាលរាល់ពេលអ្នកកែសម្រួល template លាក់ ឈ្មោះ stage ឬការតភ្ជាប់ needs រវាងការងារ។",
    ],
    [
      "Copy your .gitlab-ci.yml content into source and execute validation to inspect every stage and dependency finding.",
      "ចម្លងខ្លឹមសារ .gitlab-ci.yml របស់អ្នកទៅក្នុង source រួចដំណើរការផ្ទៀងផ្ទាត់ដើម្បីពិនិត្យលទ្ធផល stage និងភាពពឹងផ្អែក។",
    ],
    [
      "Catch a renamed stage that leaves a downstream deploy job pointing at a stage missing from the top-level stages list.",
      "ចាប់កំហុសការប្ដូរឈ្មោះ stage ដែលធ្វើឱ្យការងារ deploy ខាងក្រោយយោងទៅ stage ដែលគ្មានក្នុងបញ្ជី stages ថ្នាក់កំពូល។",
    ],
    [
      "After local checks pass, confirm external include files and rules expressions with the GitLab CI Lint endpoint.",
      "ក្រោយការពិនិត្យក្នុងមូលដ្ឋានឆ្លងកាត់ សូមផ្ទៀងផ្ទាត់ឯកសារ include ខាងក្រៅ និងកន្សោម rules ជាមួយ GitLab CI Lint។",
    ],
    [
      "Review any plaintext credential warning immediately and rotate keys that were ever pasted into pipeline YAML.",
      "ពិនិត្យការព្រមានអំពីព័ត៌មានសម្ងាត់អក្សរធម្មតាភ្លាមៗ ហើយប្ដូរសោណាដែលធ្លាប់បានដាក់ចូលក្នុង pipeline YAML។",
    ],
    "gitlab-ci-cd-generator",
    "platform:ciConfigurationMustBeAMapping",
    [
      "The YAML in source resolves to a list or scalar rather than a mapping of GitLab keywords and job definitions.",
      "YAML ក្នុង source ត្រូវបានញែកជាបញ្ជី ឬ scalar ជំនួសឱ្យ mapping នៃពាក្យគន្លឹះ និងការកំណត់ការងារ GitLab។",
    ],
    [
      "Provide a single YAML mapping containing stages, include, or named job blocks, then rerun the validator.",
      "ផ្ដល់ YAML mapping តែមួយដែលមាន stages, include ឬប្លុកការងារមានឈ្មោះ រួចដំណើរការផ្ទៀងផ្ទាត់ម្ដងទៀត។",
    ],
  ],
  "azure-pipelines-generator": [
    [
      "Generate an azure-pipelines.yml file configured with a branch trigger, Ubuntu pool, runtime task, and test script.",
      "បង្កើតឯកសារ azure-pipelines.yml ដែលកំណត់ trigger តាមសាខា, Ubuntu pool, task ដំឡើង runtime និងស្គ្រីបសាកល្បង។",
    ],
    [
      "Produce ready-to-edit Azure DevOps pipeline YAML with standard UseNode or UsePythonVersion task syntax.",
      "បង្កើត Azure DevOps pipeline YAML ដែលត្រៀមស្រាប់សម្រាប់កែសម្រួល ដោយប្រើវាក្យសម្ពន្ធ UseNode ឬ UsePythonVersion ត្រឹមត្រូវ។",
    ],
    [
      "Use this builder when configuring continuous integration for an Azure Repos or GitHub project in Azure DevOps.",
      "ប្រើឧបករណ៍នេះពេលរៀបចំការធ្វើសមាហរណកម្មជាបន្តបន្ទាប់សម្រាប់គម្រោង Azure Repos ឬ GitHub ក្នុង Azure DevOps។",
    ],
    [
      "Fill in job with an identifier, select node or python under task, and set branch to the trigger branch name.",
      "បំពេញឈ្មោះសម្គាល់ក្នុង job ជ្រើស node ឬ python ក្នុង task ហើយកំណត់ឈ្មោះសាខា trigger ក្នុង branch។",
    ],
    [
      "Bootstrap an Azure Pipelines build that activates Python 3.12 on ubuntu-latest and executes unittest discovery.",
      "ចាប់ផ្ដើម build របស់ Azure Pipelines ដែលបើកប្រើ Python 3.12 លើ ubuntu-latest និងដំណើរការ unittest discovery។",
    ],
    [
      "Switch vmImage to an explicit version such as ubuntu-24.04 once your team standardizes its hosted agent image.",
      "ប្ដូរ vmImage ទៅកំណែជាក់លាក់ដូចជា ubuntu-24.04 នៅពេលក្រុមរបស់អ្នកកំណត់ស្តង់ដារ agent image ច្បាស់លាស់។",
    ],
    [
      "Bind secrets through Azure DevOps variable groups or Key Vault links instead of embedding tokens in pipeline YAML.",
      "ភ្ជាប់ព័ត៌មានសម្ងាត់តាម Azure DevOps variable groups ឬ Key Vault ជំនួសការដាក់ token ផ្ទាល់ក្នុង pipeline YAML។",
    ],
    "azure-pipelines-validator",
    "platform:identifier",
    [
      "The supplied job name includes invalid characters or begins with a digit instead of an ASCII letter.",
      "ឈ្មោះ job ដែលបានបញ្ចូលមានតួអក្សរមិនត្រឹមត្រូវ ឬចាប់ផ្ដើមដោយលេខជំនួសឱ្យអក្សរឡាតាំង។",
    ],
    [
      "Change job to a letter-prefixed identifier using only letters, numbers, dashes, or underscores, and run again.",
      "ប្ដូរ job ទៅឈ្មោះសម្គាល់ដែលចាប់ផ្ដើមដោយអក្សរ និងប្រើតែអក្សរ លេខ សញ្ញាដក ឬគូសក្រោម រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "azure-pipelines-validator": [
    [
      "Check azure-pipelines.yml for root layout conflicts, unknown top-level keywords, cyclic dependsOn chains, and leaked secrets.",
      "ពិនិត្យ azure-pipelines.yml ដើម្បីរកជម្លោះប្លង់ថ្នាក់កំពូល ពាក្យគន្លឹះមិនស្គាល់ វដ្ត dependsOn និងព័ត៌មានសម្ងាត់ដែលលេចធ្លាយ។",
    ],
    [
      "Catch mutually exclusive stages, jobs, steps, or extends blocks before queuing a broken run in Azure DevOps.",
      "ចាប់កំហុសប្លុក stages, jobs, steps ឬ extends ដែលមិនអាចប្រើរួមគ្នាបាន មុនដាក់ដំណើរការដែលបរាជ័យក្នុង Azure DevOps។",
    ],
    [
      "Validate edits whenever you refactor a single-job pipeline into multi-stage deployments with dependsOn rules.",
      "ផ្ទៀងផ្ទាត់ការកែរាល់ពេលអ្នកបំប្លែង pipeline ការងារតែមួយទៅជាការដាក់ដំណើរការច្រើន stage ដោយមានលក្ខខណ្ឌ dependsOn។",
    ],
    [
      "Insert your full Azure Pipelines YAML into source and run the validator to inspect structural and dependency findings.",
      "បញ្ចូល Azure Pipelines YAML ទាំងមូលរបស់អ្នកទៅក្នុង source រួចដំណើរការផ្ទៀងផ្ទាត់ដើម្បីពិនិត្យបញ្ហារចនាសម្ព័ន្ធ និងភាពពឹងផ្អែក។",
    ],
    [
      "Verify that a release stage referencing build and security_scan via dependsOn contains no misspelled stage names.",
      "ផ្ទៀងផ្ទាត់ថា release stage ដែលយោងទៅ build និង security_scan តាម dependsOn គ្មានឈ្មោះ stage សរសេរខុស។",
    ],
    [
      "Follow browser validation with Azure DevOps Validate or Preview Run when your pipeline expands external templates.",
      "បន្ទាប់ពីផ្ទៀងផ្ទាត់ក្នុងកម្មវិធីរុករក សូមប្រើ Validate ឬ Preview Run ក្នុង Azure DevOps ពេល pipeline ប្រើ template ខាងក្រៅ។",
    ],
    [
      "Inspect variable blocks for accidental API keys and move sensitive values into secret pipeline variables.",
      "ពិនិត្យប្លុក variables ដើម្បីការពារការច្រឡំដាក់ API key ហើយផ្លាស់ទីតម្លៃសម្ងាត់ទៅជា secret pipeline variables។",
    ],
    "azure-pipelines-generator",
    "platform:selectExactlyOneRootLayout",
    [
      "The pipeline root either omits stages, jobs, steps, and extends or declares more than one of them together.",
      "ថ្នាក់ឫសរបស់ pipeline មិនបានដាក់ stages, jobs, steps ឬ extends ទេ ឬបានប្រកាសលើសពីមួយក្នុងពេលតែមួយ។",
    ],
    [
      "Keep only one root layout key—such as stages containing nested jobs and steps—and revalidate source.",
      "រក្សាសោប្លង់ថ្នាក់កំពូលតែមួយប៉ុណ្ណោះ ដូចជា stages ដែលផ្ទុក jobs និង steps ខាងក្នុង រួចផ្ទៀងផ្ទាត់ source ម្ដងទៀត។",
    ],
  ],
  "bitbucket-pipelines-generator": [
    [
      "Create a bitbucket-pipelines.yml definition with a base container image and a default pipeline test step.",
      "បង្កើតឯកសារ bitbucket-pipelines.yml ដែលមាន base container image និងជំហានសាកល្បងក្នុង default pipeline។",
    ],
    [
      "Generate clean Bitbucket Pipelines YAML with properly nested pipelines, default, step, and script keys.",
      "បង្កើត Bitbucket Pipelines YAML ស្អាតដែលមានរចនាសម្ព័ន្ធ pipelines, default, step និង script ត្រឹមត្រូវតាមលំដាប់។",
    ],
    [
      "Use this tool when enabling Bitbucket Pipelines for a repository and needing a fast, valid starting configuration.",
      "ប្រើឧបករណ៍នេះពេលបើកដំណើរការ Bitbucket Pipelines សម្រាប់ឃ្លាំងកូដ ហើយត្រូវការការកំណត់ចាប់ផ្ដើមដែលត្រឹមត្រូវរហ័ស។",
    ],
    [
      "Choose node or python in task and optionally enter a custom Docker image reference in image before generating.",
      "ជ្រើស node ឬ python ក្នុង task ហើយអាចបញ្ចូល Docker image ផ្ទាល់ខ្លួនក្នុង image មុនចុចបង្កើត។",
    ],
    [
      "Produce a default branch pipeline running npm ci && npm test inside node:22-alpine for pull-request verification.",
      "បង្កើត default pipeline ដែលដំណើរការ npm ci && npm test ក្នុង node:22-alpine សម្រាប់ផ្ទៀងផ្ទាត់ pull request។",
    ],
    [
      "Add branch-specific sections and dependency caches under definitions after validating the baseline step in Bitbucket.",
      "បន្ថែមផ្នែកតាមសាខា និង cache ក្រោម definitions ក្រោយពេលសាកល្បងជំហានមូលដ្ឋានក្នុង Bitbucket ជោគជ័យ។",
    ],
    [
      "Keep deployment passwords and SSH keys inside Bitbucket Repository Variables marked as secured rather than in YAML.",
      "រក្សាទុកពាក្យសម្ងាត់ deploy និងសោ SSH ក្នុង Bitbucket Repository Variables ដែលបានការពារ ជំនួសការសរសេរក្នុង YAML។",
    ],
    "ci-cd-yaml-reference",
    "platform:aNonemptyStringIsRequired",
    [
      "A required generator input evaluated to an empty string or exceeded the supported text bounds.",
      "ទិន្នន័យចាំបាច់របស់ឧបករណ៍បង្កើតមានតម្លៃទទេ ឬលើសដែនកំណត់ប្រវែងអត្ថបទដែលគាំទ្រ។",
    ],
    [
      "Pick a supported task preset and either leave image blank for the default tag or supply a valid Docker reference.",
      "ជ្រើស task ដែលគាំទ្រ ហើយទុក image ទទេសម្រាប់តម្លៃលំនាំដើម ឬបញ្ចូលឈ្មោះ Docker image ដែលត្រឹមត្រូវ។",
    ],
  ],
  "circleci-config-generator": [
    [
      "Generate a CircleCI 2.1 configuration YAML defining a Docker executor job, checkout step, and wired ci workflow.",
      "បង្កើតឯកសារកំណត់ CircleCI 2.1 YAML ដែលកំណត់ការងារ Docker executor, ជំហាន checkout និង workflow ci ភ្ជាប់ស្រាប់។",
    ],
    [
      "Scaffold version 2.1 CircleCI files using official cimg convenience images without misaligning jobs and workflows.",
      "រៀបចំគ្រោងឯកសារ CircleCI កំណែ 2.1 ដោយប្រើ cimg convenience images ផ្លូវការ ដោយមិនច្រឡំការភ្ជាប់ jobs និង workflows។",
    ],
    [
      "Turn to this builder when setting up .circleci/config.yml for a new Node.js or Python service.",
      "ប្រើឧបករណ៍នេះពេលរៀបចំ .circleci/config.yml សម្រាប់សេវា Node.js ឬ Python ថ្មី។",
    ],
    [
      "Specify an identifier in job, choose node or python in task, and optionally override the cimg Docker tag in image.",
      "កំណត់ឈ្មោះសម្គាល់ក្នុង job ជ្រើស node ឬ python ក្នុង task ហើយអាចប្ដូរ cimg Docker tag ក្នុង image តាមតម្រូវការ។",
    ],
    [
      "Build a .circleci/config.yml running Python 3.12 unit tests on cimg/python:3.12 under a named ci workflow.",
      "បង្កើត .circleci/config.yml ដែលដំណើរការការសាកល្បង Python 3.12 លើ cimg/python:3.12 ក្រោម workflow ci។",
    ],
    [
      "Verify the saved file with circleci config validate locally once you add orbs, caching, or workspace persistence.",
      "ផ្ទៀងផ្ទាត់ឯកសារដែលបានរក្សាទុកជាមួយ circleci config validate ពេលអ្នកបន្ថែម orbs, cache ឬ workspace persistence។",
    ],
    [
      "Inject API tokens through CircleCI Contexts or Project Environment Variables instead of writing literals in run steps.",
      "បញ្ចូល API token តាម CircleCI Contexts ឬ Project Environment Variables ជំនួសការសរសេរតម្លៃផ្ទាល់ក្នុងជំហាន run។",
    ],
    "ci-cd-yaml-reference",
    "platform:identifier",
    [
      "The job field contains characters disallowed in the workflow job key or does not start with a letter.",
      "វាល job មានតួអក្សរដែលមិនអនុញ្ញាតសម្រាប់ឈ្មោះការងារក្នុង workflow ឬមិនបានចាប់ផ្ដើមដោយអក្សរ។",
    ],
    [
      "Use a concise job identifier like test-backend or run_checks and regenerate the CircleCI configuration.",
      "ប្រើឈ្មោះសម្គាល់ job ខ្លីដូចជា test-backend ឬ run_checks រួចបង្កើតការកំណត់ CircleCI ម្ដងទៀត។",
    ],
  ],
  "ansible-playbook-generator": [
    [
      "Build a clean Ansible connectivity playbook using FQCN ansible.builtin.ping and ansible.builtin.debug tasks.",
      "បង្កើត Ansible playbook ពិនិត្យការតភ្ជាប់ស្អាតមួយដោយប្រើ task ឈ្មោះពេញ ansible.builtin.ping និង ansible.builtin.debug។",
    ],
    [
      "Create a safe, idempotent smoke-test playbook to verify SSH reachability and inventory targeting before real changes.",
      "បង្កើត playbook សាកល្បងសុវត្ថិភាពដើម្បីផ្ទៀងផ្ទាត់ការតភ្ជាប់ SSH និងគោលដៅ inventory មុនធ្វើការផ្លាស់ប្ដូរពិតប្រាកដ។",
    ],
    [
      "Use this tool when verifying a freshly provisioned host group or demonstrating modern FQCN Ansible task structure.",
      "ប្រើឧបករណ៍នេះពេលផ្ទៀងផ្ទាត់ក្រុម host ដែលទើបបង្កើតថ្មី ឬបង្ហាញរចនាសម្ព័ន្ធ task តាម FQCN របស់ Ansible។",
    ],
    [
      "Set hosts to the target group pattern, customize message for debug output, and toggle gatherFacts as needed.",
      "កំណត់ក្រុមគោលដៅក្នុង hosts បញ្ចូលសារបង្ហាញក្នុង message ហើយបើក ឬបិទ gatherFacts តាមតម្រូវការ។",
    ],
    [
      "Generate a fast reachability check for staging web servers with gather_facts turned off to reduce round trips.",
      "បង្កើត playbook ពិនិត្យការតភ្ជាប់លឿនសម្រាប់ម៉ាស៊ីនមេ staging ដោយបិទ gather_facts ដើម្បីកាត់បន្ថយពេលវេលារត់។",
    ],
    [
      "Keep fully qualified collection names such as ansible.builtin.ping as you expand the playbook with additional tasks.",
      "បន្តប្រើឈ្មោះ collection ពេញលេញដូចជា ansible.builtin.ping នៅពេលអ្នកពង្រីក playbook ដោយបន្ថែម task ផ្សេងទៀត។",
    ],
    [
      "Avoid putting Jinja2 expressions or unescaped variables into literal host selectors or debug messages from untrusted input.",
      "ជៀសវាងដាក់កន្សោម Jinja2 ឬអថេរដែលមិនបានត្រួតពិនិត្យចូលក្នុង hosts ឬ message ពីប្រភពដែលមិនទុកចិត្ត។",
    ],
    "ansible-playbook-validator",
    "platform:templateDelimitersAreExcludedFromThese",
    [
      "Either hosts or message contains curly braces { or }, which the generator blocks to prevent unintended Jinja2 templating.",
      "វាល hosts ឬ message មានសញ្ញាវង់ក្រចកអង្កាញ់ { ឬ } ដែលឧបករណ៍បដិសេធដើម្បីការពារការបកស្រាយ Jinja2 ដោយអចេតនា។",
    ],
    [
      "Remove braces from hosts and message so both values remain plain literals, then add deliberate Jinja2 expressions manually.",
      "ដកសញ្ញាវង់ក្រចកអង្កាញ់ចេញពី hosts និង message ឱ្យនៅជាអត្ថបទធម្មតា រួចបន្ថែមកន្សោម Jinja2 ដោយដៃបើចាំបាច់។",
    ],
  ],
  "ansible-playbook-validator": [
    [
      "Audit an Ansible playbook YAML document for root list structure, missing hosts, empty tasks, and hardcoded credentials.",
      "ត្រួតពិនិត្យឯកសារ Ansible playbook YAML ដើម្បីរកកំហុសបញ្ជីឫស ការខ្វះ hosts task គ្មានសកម្មភាព និងព័ត៌មានសម្ងាត់សរសេរផ្ទាល់។",
    ],
    [
      "Spot structural play mistakes across tasks, pre_tasks, post_tasks, and handlers before running ansible-playbook.",
      "រកឃើញកំហុសរចនាសម្ព័ន្ធក្នុង tasks, pre_tasks, post_tasks និង handlers មុនដំណើរការពាក្យបញ្ជា ansible-playbook។",
    ],
    [
      "Run this browser check after hand-editing playbooks, refactoring handlers, or importing third-party automation snippets.",
      "ប្រើការពិនិត្យនេះក្រោយកែ playbook ដោយដៃ កែសម្រួល handlers ឬយកបំណែកកូដស្វ័យប្រវត្តិកម្មពីខាងក្រៅមកប្រើ។",
    ],
    [
      "Paste the playbook YAML into source and run validation to list every malformed play, task, or credential warning.",
      "បិទភ្ជាប់ playbook YAML ទៅក្នុង source រួចដំណើរការផ្ទៀងផ្ទាត់ដើម្បីមើលបញ្ជីកំហុស play, task និងការព្រមានសុវត្ថិភាព។",
    ],
    [
      "Catch a task block that specifies name and when conditions but accidentally omits the module action key.",
      "ចាប់កំហុសប្លុក task ដែលមានតែ name និងលក្ខខណ្ឌ when ប៉ុន្តែភ្លេចដាក់សោ module សម្រាប់អនុវត្តសកម្មភាព។",
    ],
    [
      "Follow local validation with ansible-playbook --syntax-check and ansible-lint in your automation environment.",
      "បន្ទាប់ពីផ្ទៀងផ្ទាត់ក្នុងកម្មវិធីរុករក សូមដំណើរការ ansible-playbook --syntax-check និង ansible-lint ក្នុងបរិស្ថានការងារ។",
    ],
    [
      "Encrypt passwords, API tokens, and private keys with Ansible Vault instead of placing plaintext strings in vars.",
      "បំប្លែងពាក្យសម្ងាត់ API token និងសោឯកជនដោយ Ansible Vault ជំនួសការដាក់អត្ថបទធម្មតាក្នុង vars។",
    ],
    "ansible-playbook-generator",
    "platform:aPlaybookMustBeANonempty",
    [
      "The YAML in source is a mapping or an empty array instead of a non-empty top-level list of plays.",
      "YAML ក្នុង source ជា mapping ឬបញ្ជីទទេ ជំនួសឱ្យបញ្ជី play ថ្នាក់កំពូលដែលមានធាតុយ៉ាងតិចមួយ។",
    ],
    [
      "Wrap each play as a YAML sequence item starting with a leading dash before name and hosts, then revalidate.",
      "រុំ play នីមួយៗជាធាតុក្នុង sequence YAML ដោយផ្ដើមពីសញ្ញាដកមុន name និង hosts រួចផ្ទៀងផ្ទាត់ម្ដងទៀត។",
    ],
  ],
  "ansible-inventory-generator": [
    [
      "Construct a structured YAML Ansible inventory grouping named hosts under all.children with a configured ansible_user.",
      "បង្កើត Ansible inventory ជា YAML ដែលរៀបចំក្រុម host ក្រោម all.children ជាមួយការកំណត់ ansible_user ស្រាប់។",
    ],
    [
      "Convert a plain newline-separated host list into clean YAML inventory syntax without indentation mistakes.",
      "បម្លែងបញ្ជីឈ្មោះ host មួយបន្ទាត់មួយទៅជា YAML inventory ស្អាតដោយគ្មានកំហុសការចូលបន្ទាត់។",
    ],
    [
      "Use this generator when replacing legacy INI inventory files or onboarding a new cluster of servers into Ansible.",
      "ប្រើឧបករណ៍នេះពេលប្ដូរពីឯកសារ INI inventory ចាស់ ឬបញ្ចូលក្រុមម៉ាស៊ីនមេថ្មីទៅក្នុង Ansible។",
    ],
    [
      "Enter a group identifier in group, list one host per line in hosts, and set the SSH account in remoteUser.",
      "បញ្ចូលឈ្មោះក្រុមក្នុង group រាយឈ្មោះ host មួយក្នុងមួយបន្ទាត់ក្នុង hosts ហើយកំណត់គណនី SSH ក្នុង remoteUser។",
    ],
    [
      "Create an inventory.yaml file assigning web01.example.com and web02.example.com to the web group for the deploy user.",
      "បង្កើតឯកសារ inventory.yaml ដែលដាក់ web01.example.com និង web02.example.com ចូលក្រុម web សម្រាប់អ្នកប្រើ deploy។",
    ],
    [
      "Verify the saved inventory with ansible-inventory -i inventory.yaml --list to confirm group inheritance and host variables.",
      "ផ្ទៀងផ្ទាត់ inventory ដែលបានរក្សាទុកជាមួយ ansible-inventory -i inventory.yaml --list ដើម្បីពិនិត្យក្រុម និងអថេរ host។",
    ],
    [
      "Configure SSH key authentication and least-privilege sudo accounts rather than setting ansible_password in inventory files.",
      "ប្រើការផ្ទៀងផ្ទាត់តាមសោ SSH និងគណនី sudo សិទ្ធិតិចបំផុត ជំនួសការដាក់ ansible_password ក្នុងឯកសារ inventory។",
    ],
    "ansible-playbook-generator",
    "platform:enterOneLiteralHostNamePer",
    [
      "One or more lines in hosts include spaces, brackets, ports, or characters invalid in a literal hostname.",
      "មានមួយ ឬច្រើនបន្ទាត់ក្នុង hosts ដែលមានដកឃ្លា វង់ក្រចក ច្រក port ឬតួអក្សរមិនត្រឹមត្រូវសម្រាប់ឈ្មោះ host។",
    ],
    [
      "Place one plain DNS hostname or IPv4 address on each line of hosts without inline variables, then run again.",
      "ដាក់ឈ្មោះ DNS host ឬអាសយដ្ឋាន IPv4 ធម្មតាមួយក្នុងមួយបន្ទាត់ក្នុង hosts ដោយគ្មានអថេរភ្ជាប់ រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "argo-cd-application-generator": [
    [
      "Generate an Argo CD Application manifest targeting a Git repository, revision, manifest path, and Kubernetes namespace.",
      "បង្កើត manifest Argo CD Application ដែលភ្ជាប់ទៅឃ្លាំង Git, revision, ផ្លូវ manifest និង namespace របស់ Kubernetes។",
    ],
    [
      "Assemble argoproj.io/v1alpha1 Application YAML quickly with consistent metadata, source, and in-cluster destination fields.",
      "រៀបចំ YAML សម្រាប់ argoproj.io/v1alpha1 Application បានរហ័ស ដោយមាន metadata, source និង destination ក្នុង cluster ត្រឹមត្រូវ។",
    ],
    [
      "Reach for this generator when registering a new GitOps workload with an Argo CD control plane.",
      "ប្រើឧបករណ៍នេះពេលចុះឈ្មោះ workload GitOps ថ្មីជាមួយប្រព័ន្ធគ្រប់គ្រង Argo CD។",
    ],
    [
      "Fill in name, repository, revision, repositoryPath, and destination namespace, then generate the Application manifest.",
      "បំពេញ name, repository, revision, repositoryPath និង namespace គោលដៅ រួចបង្កើតឯកសារ Application manifest។",
    ],
    [
      "Declare an Argo CD Application in the argocd namespace syncing manifests/prod from main into the billing namespace.",
      "ប្រកាស Argo CD Application ក្នុង namespace argocd ដើម្បីធ្វើសមកាលកម្ម manifests/prod ពី main ទៅ namespace billing។",
    ],
    [
      "Review project permissions, syncPolicy options, and destination server URL before applying the manifest to a production cluster.",
      "ពិនិត្យសិទ្ធិ project, ជម្រើស syncPolicy និង URL ម៉ាស៊ីនមេគោលដៅមុនអនុវត្ត manifest លើ production cluster។",
    ],
    [
      "Use scoped AppProjects and read-only Git deploy keys so an Application cannot deploy into unauthorized namespaces.",
      "ប្រើ AppProject ដែលកំណត់វិសាលភាព និងសោ Git ត្រឹមអាន ដើម្បីការពារកុំឱ្យ Application ដាក់ដំណើរការចូល namespace គ្មានការអនុញ្ញាត។",
    ],
    "kubernetes-manifest-validator",
    "platform:aNonemptyStringIsRequired",
    [
      "A required Argo CD field such as name, repository, or repositoryPath was submitted empty or exceeded input limits.",
      "វាលចាំបាច់របស់ Argo CD ដូចជា name, repository ឬ repositoryPath ត្រូវបានទុកទទេ ឬលើសដែនកំណត់ទិន្នន័យបញ្ចូល។",
    ],
    [
      "Supply non-empty values for name, repository, revision, repositoryPath, and namespace, then regenerate the YAML.",
      "បញ្ចូលតម្លៃមិនទទេសម្រាប់ name, repository, revision, repositoryPath និង namespace រួចបង្កើត YAML ម្ដងទៀត។",
    ],
  ],
  "tekton-pipeline-generator": [
    [
      "Produce a Tekton v1 Pipeline manifest linking a named pipeline task step to a reusable Task reference.",
      "បង្កើត Tekton v1 Pipeline manifest ដែលភ្ជាប់ជំហានការងារក្នុង pipeline ទៅកាន់ Task reference ដែលប្រើឡើងវិញបាន។",
    ],
    [
      "Draft tekton.dev/v1 Pipeline YAML cleanly before wiring params, workspaces, and PipelineRun triggers.",
      "ព្រាងឯកសារ tekton.dev/v1 Pipeline YAML ឱ្យបានស្អាតមុនភ្ជាប់ params, workspaces និង PipelineRun។",
    ],
    [
      "Use this builder when defining cloud-native CI workflows on Kubernetes clusters running Tekton Pipelines.",
      "ប្រើឧបករណ៍នេះពេលកំណត់ CI workflow បែប cloud-native លើ Kubernetes cluster ដែលដំណើរការ Tekton Pipelines។",
    ],
    [
      "Enter the pipeline metadata name, assign the step identifier in taskName, and specify the referenced Task in taskRef.",
      "បញ្ចូលឈ្មោះ pipeline ក្នុង name កំណត់ឈ្មោះជំហានក្នុង taskName ហើយបញ្ជាក់ឈ្មោះ Task យោងក្នុង taskRef។",
    ],
    [
      "Create a Tekton Pipeline named release-checks that invokes a cluster-installed run-tests Task.",
      "បង្កើត Tekton Pipeline ឈ្មោះ release-checks ដែលហៅប្រើ Task run-tests ដែលបានដំឡើងរួចក្នុង cluster។",
    ],
    [
      "Confirm the referenced Task exists in the same namespace or switch taskRef to a resolver bundle before creating a PipelineRun.",
      "បញ្ជាក់ថា Task យោងមានក្នុង namespace ដូចគ្នា ឬប្ដូរ taskRef ទៅ resolver bundle មុនបង្កើត PipelineRun។",
    ],
    [
      "Run Tekton tasks under a dedicated ServiceAccount with minimal RBAC permissions rather than a cluster-admin account.",
      "ដំណើរការ Tekton task ក្រោម ServiceAccount ដោយឡែកដែលមានសិទ្ធិ RBAC តិចបំផុត ជំនួសឱ្យគណនី cluster-admin។",
    ],
    "kubernetes-manifest-validator",
    "platform:aNonemptyStringIsRequired",
    [
      "One of the Tekton identifier fields was left blank or failed text length validation.",
      "វាលឈ្មោះសម្គាល់ណាមួយរបស់ Tekton ត្រូវបានទុកទទេ ឬមិនឆ្លងកាត់ការផ្ទៀងផ្ទាត់ប្រវែងអត្ថបទ។",
    ],
    [
      "Provide valid lowercase DNS-style names in name, taskName, and taskRef, then generate the Pipeline YAML again.",
      "បញ្ចូលឈ្មោះអក្សរតូចតាមទម្រង់ DNS ក្នុង name, taskName និង taskRef រួចបង្កើត Pipeline YAML ម្ដងទៀត។",
    ],
  ],
  "prometheus-config-generator": [
    [
      "Create a prometheus.yml scrape configuration defining a global scrape interval and a static-target scrape job.",
      "បង្កើតការកំណត់ scrape ក្នុង prometheus.yml ដែលកំណត់ចន្លោះពេល global scrape_interval និងការងារ scrape គោលដៅថេរ។",
    ],
    [
      "Emit valid Prometheus global and scrape_configs YAML without manually nesting static_configs target arrays.",
      "បង្កើត YAML សម្រាប់ global និង scrape_configs របស់ Prometheus ត្រឹមត្រូវ ដោយមិនបាច់រៀបចំស្រទាប់ static_configs ដោយដៃ។",
    ],
    [
      "Use this generator when wiring a new metrics endpoint into a local or staging Prometheus server.",
      "ប្រើឧបករណ៍នេះពេលភ្ជាប់ metrics endpoint ថ្មីទៅកាន់ម៉ាស៊ីនមេ Prometheus ក្នុងមូលដ្ឋាន ឬ staging។",
    ],
    [
      "Set job for job_name, specify a Go duration in interval, and enter one host:port endpoint per line in targets.",
      "កំណត់ឈ្មោះក្នុង job បញ្ចូលរយៈពេលក្នុង interval ហើយរាយ endpoint ទម្រង់ host:port មួយក្នុងមួយបន្ទាត់ក្នុង targets។",
    ],
    [
      "Configure Prometheus to poll api-1.internal:9100 and api-2.internal:9100 every 15s under a job named backend-metrics.",
      "កំណត់ Prometheus ឱ្យទាញទិន្នន័យពី api-1.internal:9100 និង api-2.internal:9100 រៀងរាល់ 15s ក្រោម job ឈ្មោះ backend-metrics។",
    ],
    [
      "Test the saved prometheus.yml with promtool check config before reloading your monitoring instance.",
      "សាកល្បងឯកសារ prometheus.yml ដែលបានរក្សាទុកជាមួយ promtool check config មុនពេល reload សេវាត្រួតពិនិត្យ។",
    ],
    [
      "Protect scrape endpoints with TLS or bearer_token_file paths instead of embedding inline credentials in prometheus.yml.",
      "ការពារ scrape endpoint ដោយប្រើ TLS ឬឯកសារ bearer_token_file ជំនួសការដាក់ព័ត៌មានសម្ងាត់ផ្ទាល់ក្នុង prometheus.yml។",
    ],
    "alertmanager-config-generator",
    "platform:aNonemptyStringIsRequired",
    [
      "A required scrape field such as job, interval, or targets was missing or exceeded the allowed text size.",
      "វាល scrape ចាំបាច់ដូចជា job, interval ឬ targets ត្រូវបានទុកទទេ ឬលើសទំហំអត្ថបទដែលអនុញ្ញាត។",
    ],
    [
      "Enter a non-empty job name, a duration like 15s or 1m in interval, and at least one endpoint in targets.",
      "បញ្ចូលឈ្មោះ job មិនទទេ រយៈពេលដូចជា 15s ឬ 1m ក្នុង interval និងយ៉ាងតិច endpoint មួយក្នុង targets។",
    ],
  ],
  "alertmanager-config-generator": [
    [
      "Build an alertmanager.yml routing configuration connecting a root alert route to a webhook receiver with resolved notices.",
      "បង្កើតការកំណត់ route ក្នុង alertmanager.yml ដែលភ្ជាប់ root route ទៅ webhook receiver ដោយមានការជូនដំណឹងពេលដោះស្រាយរួច។",
    ],
    [
      "Generate properly aligned Alertmanager route and receivers blocks without mismatched receiver names.",
      "បង្កើតប្លុក route និង receivers របស់ Alertmanager ដែលតម្រឹមត្រឹមត្រូវ ដោយមិនច្រឡំឈ្មោះ receiver។",
    ],
    [
      "Use this tool when connecting Prometheus alerts to a webhook bridge, incident bot, or staging notification endpoint.",
      "ប្រើឧបករណ៍នេះពេលភ្ជាប់ការជូនដំណឹង Prometheus ទៅ webhook bridge, incident bot ឬ endpoint ជូនដំណឹងក្នុង staging។",
    ],
    [
      "Name the destination in receiver, enter the webhook HTTPS endpoint in receiverUrl, and choose repeat cadence in interval.",
      "ដាក់ឈ្មោះគោលដៅក្នុង receiver បញ្ចូល HTTPS endpoint របស់ webhook ក្នុង receiverUrl និងកំណត់ចន្លោះពេលផ្ញើម្ដងទៀតក្នុង interval។",
    ],
    [
      "Route grouped alertname incidents to an internal on-call webhook every 4h while forwarding resolved state updates.",
      "បញ្ជូនការជូនដំណឹងដែលបានដាក់ក្រុមតាម alertname ទៅ webhook ក្រុមប្រចាំការរៀងរាល់ 4h ព្រមទាំងផ្ញើស្ថានភាពដោះស្រាយរួច។",
    ],
    [
      "Validate the resulting file using amtool check-config alertmanager.yml before restarting Alertmanager.",
      "ផ្ទៀងផ្ទាត់ឯកសារលទ្ធផលដោយប្រើ amtool check-config alertmanager.yml មុនចាប់ផ្ដើម Alertmanager ឡើងវិញ។",
    ],
    [
      "Use HTTPS webhook endpoints and supply webhook authentication via mounted secret files rather than URL query tokens.",
      "ប្រើ HTTPS webhook endpoint និងផ្ដល់ការផ្ទៀងផ្ទាត់តាមឯកសារសម្ងាត់ ជំនួសការដាក់ token ក្នុង query របស់ URL។",
    ],
    "prometheus-config-generator",
    "platform:aNonemptyStringIsRequired",
    [
      "One of the Alertmanager fields—receiver, receiverUrl, or interval—was empty or outside text limits.",
      "វាលណាមួយរបស់ Alertmanager ដូចជា receiver, receiverUrl ឬ interval មានតម្លៃទទេ ឬលើសដែនកំណត់អត្ថបទ។",
    ],
    [
      "Populate receiver, a valid webhook URL in receiverUrl, and a duration such as 4h in interval before running again.",
      "បំពេញ receiver, URL webhook ត្រឹមត្រូវក្នុង receiverUrl និងរយៈពេលដូចជា 4h ក្នុង interval មុនដំណើរការម្ដងទៀត។",
    ],
  ],
};
