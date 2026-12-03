-- Update generate-pdf-report output type to "pdf" and upgrade the 25 AI tool Khmer descriptions to proper Khmer.
UPDATE tool_definitions
SET definition_json = replace(definition_json, '"output":"json"', '"output":"pdf"')
WHERE slug = 'generate-pdf-report';

UPDATE tool_translations tr
SET short_description = CASE t.slug
    WHEN 'ai-document-rewriting' THEN 'សរសេរឡើងវិញនូវខ្លឹមសារ PDF ដោយប្រើ AI ដើម្បីឱ្យកាន់តែច្បាស់លាស់ និងវិជ្ជាជីវៈ (ត្រូវការការយល់ព្រម)។'
    WHEN 'ai-grammar-correction' THEN 'កែតម្រូវវេយ្យាករណ៍អត្ថបទ PDF ដោយប្រើ AI និងបង្ហាញចំណុចដែលបានកែ (ត្រូវការការយល់ព្រម)។'
    WHEN 'ai-proofreading' THEN 'ពិនិត្យអក្ខរាវិរុទ្ធ វណ្ណយុត្តិ និងភាពច្បាស់លាស់នៃអត្ថបទ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'ask-questions-about-pdf' THEN 'សួរសំណួរអំពីខ្លឹមសារ PDF និងទទួលបានចម្លើយភ្ជាប់ជាមួយលេខទំព័រ (ត្រូវការការយល់ព្រម)។'
    WHEN 'chat-with-pdf' THEN 'សន្ទនា និងសួរសំណួរអំពីឯកសារ PDF របស់អ្នកដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'compare-two-pdfs-with-ai' THEN 'ប្រៀបធៀបឯកសារ PDF ចំនួនពីរ និងសង្ខេបភាពខុសគ្នាដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'convert-pdf-into-study-notes' THEN 'បំលែងឯកសារ PDF ទៅជាកំណត់ត្រាសិក្សាសង្ខេបដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'cross-document-ai-search' THEN 'ស្វែងរកព័ត៌មានឆ្លងកាត់ឯកសារ PDF ពីរដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'detect-changes-between-pdfs' THEN 'រកមើលការបន្ថែម ការលុប និងការផ្លាស់ប្តូររវាងឯកសារ PDF ពីរដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'detect-contradictions' THEN 'រកមើលភាពផ្ទុយគ្នា ឬព័ត៌មានមិនស៊ីសង្វាក់គ្នានៅក្នុងឯកសារ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'document-classification' THEN 'ចាត់ថ្នាក់ប្រភេទឯកសារ វិស័យ និងប្រធានបទចម្បងនៃ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'explain-complex-documents' THEN 'ពន្យល់ឯកសារ PDF ស្មុគស្មាញជាភាសាសាមញ្ញ និងងាយយល់ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'extract-action-items' THEN 'ទាញយកភារកិច្ចដែលត្រូវធ្វើ អ្នកទទួលខុសត្រូវ និងកាលបរិច្ឆេទកំណត់ពី PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'extract-dates-and-deadlines' THEN 'ទាញយកកាលបរិច្ឆេទ ពេលវេលា និងកាលបរិច្ឆេទផុតកំណត់ទាំងអស់ពី PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'extract-key-information-with-ai' THEN 'ទាញយកព័ត៌មានសំខាន់ៗ និងទិន្នន័យស្នូលពី PDF ជាទម្រង់ JSON ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'extract-names-and-entities' THEN 'ទាញយកឈ្មោះមនុស្ស អង្គការ និងទីតាំងពី PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-document-outline' THEN 'បង្កើតគ្រោងមាតិកា និងផ្នែកសំខាន់ៗនៃឯកសារ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-executive-summary' THEN 'សរសេរសេចក្តីសង្ខេបប្រតិបត្តិ រកឃើញសំខាន់ៗ និងអនុសាសន៍ពី PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-flashcards' THEN 'បង្កើតកាតសិក្សា (Flashcards) ពីខ្លឹមសារ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-pdf-report' THEN 'បង្កើតរបាយការណ៍វិភាគជាឯកសារ PDF ពីខ្លឹមសារឯកសារដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-questions-from-pdf' THEN 'បង្កើតសំណួរ និងចម្លើយពីខ្លឹមសារ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'generate-quiz-from-pdf' THEN 'បង្កើតកម្រងសំណួរជម្រើសច្រើន (Quiz) ពី PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'identify-important-clauses' THEN 'កំណត់ប្រការច្បាប់ ហិរញ្ញវត្ថុ ឬគោលការណ៍សំខាន់ៗក្នុង PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'summarize-pdf' THEN 'សង្ខេបចំណុចសំខាន់ៗនៃឯកសារ PDF ដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    WHEN 'translate-pdf' THEN 'បកប្រែអត្ថបទ PDF ទៅជាភាសាគោលដៅដោយប្រើ AI (ត្រូវការការយល់ព្រម)។'
    ELSE tr.short_description
END
FROM tool_definitions t
WHERE tr.tool_id = t.id
  AND tr.locale = 'kh'
  AND t.strategy = 'AI_PROVIDER';
