-- Page copy for powerpoint-to-images now that the slides are drawn in the browser (no server, no LibreOffice).
UPDATE tool_content_sections
SET body_html_en = '<p>PowerPoint to Images draws each slide in your browser and saves it as a PNG or JPG picture in one ZIP. Add your file, press the button and download the pictures.</p>',
    body_html_kh = '<p>PowerPoint to Images គូរស្លាយនីមួយៗនៅក្នុងកម្មវិធីរុករករបស់អ្នក ហើយរក្សាទុកជារូបភាព PNG ឬ JPG ក្នុង ZIP តែមួយ។ បន្ថែមឯកសារ ចុចប៊ូតុង ហើយទាញយករូបភាព។</p>'
WHERE section_key = 'about'
  AND tool_id IN (SELECT id FROM tool_definitions WHERE slug = 'powerpoint-to-images');

UPDATE tool_content_sections
SET body_html_en = '<ul><li>Up to 100 slides at a time. Use first and last slide for the rest.</li><li>Slides are drawn by your browser, so complex layouts, special fonts, charts and advanced effects can look a little different from PowerPoint. Password-protected files and macros are not supported.</li><li>Very large pictures are refused with a clear message. Lower the resolution (DPI) if that happens.</li><li>Your computer does the work, so big presentations take longer on slower devices.</li><li>Everything runs on your device with no AI and no outside services, so the same file and options always give the same result.</li></ul>',
    body_html_kh = '<ul><li>រហូតដល់ ១០០ ស្លាយក្នុងមួយដង។ ប្រើស្លាយដំបូង និងចុងក្រោយសម្រាប់ផ្នែកដែលនៅសល់។</li><li>ស្លាយត្រូវបានគូរដោយកម្មវិធីរុករករបស់អ្នក ដូច្នេះប្លង់ស្មុគស្មាញ ពុម្ពអក្សរពិសេស ក្រាហ្វ និងឥទ្ធិពលកម្រិតខ្ពស់អាចមើលទៅខុសពី PowerPoint បន្តិច។ ឯកសារមានពាក្យសម្ងាត់ និង macro មិនត្រូវបានគាំទ្រទេ។</li><li>រូបភាពធំពេកត្រូវបានបដិសេធដោយមានសារច្បាស់លាស់។ សូមបន្ថយកម្រិតច្បាស់ (DPI) ប្រសិនបើកើតមានបែបនេះ។</li><li>កុំព្យូទ័ររបស់អ្នកធ្វើការងារនេះ ដូច្នេះបទបង្ហាញធំៗចំណាយពេលយូរជាងនៅលើឧបករណ៍យឺត។</li><li>អ្វីៗទាំងអស់ដំណើរការលើឧបករណ៍របស់អ្នក ដោយគ្មាន AI និងសេវាកម្មខាងក្រៅ ដូច្នេះឯកសារ និងជម្រើសដូចគ្នាតែងតែផ្តល់លទ្ធផលដូចគ្នា។</li></ul>'
WHERE section_key = 'good_to_know'
  AND tool_id IN (SELECT id FROM tool_definitions WHERE slug = 'powerpoint-to-images');

UPDATE tool_content_sections
SET body_html_en = '<p>Your file never leaves your device. The slides are drawn and zipped in your browser, and nothing is uploaded. Macros and scripts are never run.</p>',
    body_html_kh = '<p>ឯកសាររបស់អ្នកមិនចាកចេញពីឧបករណ៍របស់អ្នកទេ។ ស្លាយត្រូវបានគូរ និងបង្ហាប់ក្នុងកម្មវិធីរុករករបស់អ្នក ហើយគ្មានអ្វីត្រូវបានផ្ទុកឡើងឡើយ។ Macro និងស្គ្រីបមិនដែលដំណើរការឡើយ។</p>'
WHERE section_key = 'privacy'
  AND tool_id IN (SELECT id FROM tool_definitions WHERE slug = 'powerpoint-to-images');
