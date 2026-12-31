/* Khmer pages: translate the known explanatory lines of generated text (comments, findings, troubleshooting).
 * Only whole known sentences are replaced; commands, expressions, identifiers, logs and code stay as written.
 * `{}` in the English key is a variable part, reused in the Khmer text as {1}, {2}, … */

const TABLE: readonly (readonly [string, string])[] = [
  // ---- shared script and crontab comments
  ["WARNING: this job {}.", "ព្រមាន៖ ការងារនេះ {1}។"],
  ["saves crontabs and can prune old backups", "រក្សាទុក crontab ហើយអាចលុបច្បាប់បម្រុងចាស់ៗ"],
  ["removes a crontab", "លុប crontab មួយ"],
  ["removes Docker images", "លុប Docker image"],
  ["removes Docker containers", "លុប Docker container"],
  ["removes Docker build cache", "លុប cache សម្រាប់ build របស់ Docker"],
  ["deletes rows older than {} days from {} table(s)", "លុបជួរទិន្នន័យចាស់ជាង {1} ថ្ងៃ ពីតារាងចំនួន {2}"],
  ["deletes rows older than {} days from {}", "លុបជួរទិន្នន័យចាស់ជាង {1} ថ្ងៃ ពី {2}"],
  [
    "moves rows older than {} days from {} to {} (deleting them from the source)",
    "ផ្លាស់ទីជួរទិន្នន័យចាស់ជាង {1} ថ្ងៃ ពី {2} ទៅ {3} (ដោយលុបចេញពីប្រភព)",
  ],
  ["drops the partition that is {} months old (all its rows)", "លុប partition ដែលមានអាយុ {1} ខែ (រួមទាំងជួរទិន្នន័យទាំងអស់)"],
  ["TODO: the work of the job", "TODO៖ កិច្ចការរបស់ការងារ"],
  ["TODO: the work of the job; make it idempotent", "TODO៖ កិច្ចការរបស់ការងារ ត្រូវធ្វើឱ្យដំណើរការម្តងទៀតបានដោយសុវត្ថិភាព (idempotent)"],
  ["TODO: the work of the job (async)", "TODO៖ កិច្ចការរបស់ការងារ (async)"],
  ["TODO: the work of the job; raise an exception to exit non-zero", "TODO៖ កិច្ចការរបស់ការងារ បង្កើត exception ដើម្បីចេញដោយកូដមិនមែនសូន្យ"],
  ["TODO: the work of the job (spawn it if it can be slow)", "TODO៖ កិច្ចការរបស់ការងារ (បើអាចយឺត ត្រូវដំណើរការជា process ដាច់ដោយឡែក)"],
  ["TODO: the work of the job; fireDate is the time it was scheduled for", "TODO៖ កិច្ចការរបស់ការងារ fireDate គឺជាពេលដែលបានកំណត់ឱ្យដំណើរការ"],
  [
    "TODO: the work of the job. An exception here is logged and the schedule continues.",
    "TODO៖ កិច្ចការរបស់ការងារ។ exception នៅទីនេះត្រូវបានកត់ក្នុង log ហើយកាលវិភាគនៅតែបន្ត។",
  ],
  ["crontab of root (edit with: crontab -e)", "crontab របស់ root (កែដោយ៖ crontab -e)"],
  ["crontab of deploy (edit with: crontab -e -u deploy)", "crontab របស់ deploy (កែដោយ៖ crontab -e -u deploy)"],
  ["crontab (the wrapper keeps % signs out of the crontab line):", "crontab (ស្គ្រីបរុំ ជួយកុំឱ្យមានសញ្ញា % ក្នុងបន្ទាត់ crontab)៖"],
  [
    "Credentials: ~/.pgpass (chmod 600) with the line  {}  -- never put the password in this script.",
    "ព័ត៌មានផ្ទៀងផ្ទាត់៖ ~/.pgpass (chmod 600) ដែលមានបន្ទាត់  {1}  -- កុំដាក់ពាក្យសម្ងាត់ក្នុងស្គ្រីបនេះ។",
  ],
  [
    "Credentials: ~/.my.cnf-job (chmod 600) with [client] user=backup and password=... -- never put the password in this script.",
    "ព័ត៌មានផ្ទៀងផ្ទាត់៖ ~/.my.cnf-job (chmod 600) ដែលមាន [client] user=backup និង password=... -- កុំដាក់ពាក្យសម្ងាត់ក្នុងស្គ្រីបនេះ។",
  ],
  ["safety: the directory must exist, be absolute and not be a system directory", "សុវត្ថិភាព៖ ថតត្រូវតែមាន ជាផ្លូវពេញ ហើយមិនមែនជាថតប្រព័ន្ធ"],
  ["runs on the last weekday of the month", "ដំណើរការនៅថ្ងៃធ្វើការចុងក្រោយនៃខែ"],
  ["runs only on the requested occurrence of the weekday", "ដំណើរការតែលើកទីដែលបានស្នើ នៃថ្ងៃក្នុងសប្តាហ៍នោះ"],
  ["runs the command only on the last day of the month", "ដំណើរការពាក្យបញ្ជាតែនៅថ្ងៃចុងក្រោយនៃខែ"],
  ["runs on the first weekday of the month", "ដំណើរការនៅថ្ងៃធ្វើការដំបូងនៃខែ"],
  ["runs the command only in every second week", "ដំណើរការពាក្យបញ្ជាតែរៀងរាល់ពីរសប្តាហ៍ម្តង"],
  ["skips the run on dates listed in the holiday file", "រំលងការដំណើរការនៅកាលបរិច្ឆេទដែលមានក្នុងឯកសារថ្ងៃឈប់សម្រាក"],
  ["/etc/cron-holidays.txt (one date per line):", "/etc/cron-holidays.txt (មួយកាលបរិច្ឆេទក្នុងមួយបន្ទាត់)៖"],
  ["runs only in {}", "ដំណើរការតែក្នុងឆ្នាំ {1}"],
  ["Hardening: remove any line that stops your script from working.", "ពង្រឹងសុវត្ថិភាព៖ ដកបន្ទាត់ណាដែលធ្វើឱ្យស្គ្រីបរបស់អ្នកមិនដំណើរការ។"],
  [
    "The event scheduler must be ON:  SET GLOBAL event_scheduler = ON;  (and event_scheduler=ON in my.cnf to survive a restart)",
    "event scheduler ត្រូវតែបើក (ON)៖  SET GLOBAL event_scheduler = ON;  (ហើយ event_scheduler=ON ក្នុង my.cnf ដើម្បីនៅតែបើកក្រោយ restart)",
  ],
  [
    "Event times use the SERVER time zone (@@time_zone), not UTC unless it is set to UTC.",
    "ពេលវេលា event ប្រើល្វែងម៉ោងរបស់ SERVER (@@time_zone) មិនមែន UTC ទេ លុះត្រាតែកំណត់ជា UTC។",
  ],
  [
    "Removal (commented out: tick confirm after you checked the list above); only objects older than {}:",
    "ការលុប (បានបិទជាមតិ៖ ធីក confirm ក្រោយពិនិត្យបញ្ជីខាងលើ) តែវត្ថុដែលចាស់ជាង {1}៖",
  ],
  ["Removal (ACTIVE because you ticked confirm); only objects older than {}:", "ការលុប (សកម្ម ព្រោះអ្នកបានធីក confirm) តែវត្ថុដែលចាស់ជាង {1}៖"],
  ["info: A seconds field of 0 was added.", "ព័ត៌មាន៖ បានបន្ថែមវាលវិនាទីតម្លៃ 0។"],
  ["info: NCRONTAB requires six fields; the seconds were set to 0.", "ព័ត៌មាន៖ NCRONTAB ត្រូវការវាលប្រាំមួយ វិនាទីត្រូវបានកំណត់ជា 0។"],
  ["/etc/cron.d/<name> (no dots in the file name; needs a user column)", "/etc/cron.d/<name> (ឈ្មោះឯកសារគ្មានចុច ហើយត្រូវមានជួរឈរ user)"],
  [
    "install: crontab -e   |   sudo cp file /etc/cron.d/myjob && sudo chmod 644 /etc/cron.d/myjob",
    "ដំឡើង៖ crontab -e   |   sudo cp file /etc/cron.d/myjob && sudo chmod 644 /etc/cron.d/myjob",
  ],
  ["check the next run", "ពិនិត្យការដំណើរការបន្ទាប់"],
  [".gitlab-ci.yml: run a job only in scheduled pipelines", ".gitlab-ci.yml៖ ដំណើរការ job តែក្នុង pipeline តាមកាលវិភាគ"],
  ["cron.write()  # installs the entry: run it yourself only after review", "cron.write()  # ដំឡើងធាតុនេះ៖ ដំណើរការដោយខ្លួនឯង តែក្រោយពិនិត្យហើយ"],
  ["installs the entry: run it yourself only after review", "ដំឡើងធាតុនេះ៖ ដំណើរការដោយខ្លួនឯង តែក្រោយពិនិត្យហើយ"],
  ["the same schedule as a cron string", "កាលវិភាគដដែល ជាខ្សែអក្សរ cron"],
  ["the one real crontab entry Laravel needs", "ធាតុ crontab ពិតតែមួយដែល Laravel ត្រូវការ"],
  ["optional: run wp-cron.php from a real cron instead of visits", "ជាជម្រើស៖ ដំណើរការ wp-cron.php ពី cron ពិត ជំនួសការពឹងលើអ្នកចូលមើល"],
  ["host crontab: run in an existing container", "crontab របស់ host៖ ដំណើរការក្នុង container ដែលមានស្រាប់"],
  [
    "cron inside the container (file /etc/cron.d/job, mode 0644, ends with a newline)",
    "cron ក្នុង container (ឯកសារ /etc/cron.d/job, mode 0644, បញ្ចប់ដោយបន្ទាត់ថ្មី)",
  ],
  // ---- linux / crontab tools
  [
    "Not a variable assignment and not a job (a job needs five schedule fields or an @macro, then the command).",
    "មិនមែនជាការកំណត់អថេរ ហើយក៏មិនមែនជាការងារ (ការងារត្រូវមានវាលកាលវិភាគប្រាំ ឬ @macro បន្ទាប់មកពាក្យបញ្ជា)។",
  ],
  [
    "The command has {} unescaped % character(s). cron turns % into a newline and sends what follows to stdin; write \\% (for example in date +\\%F).",
    "ពាក្យបញ្ជាមានតួអក្សរ % ចំនួន {1} ដែលមិនបាន escape។ cron បំប្លែង % ជាបន្ទាត់ថ្មី ហើយបញ្ជូនអ្វីដែលនៅបន្ទាប់ទៅ stdin សូមសរសេរ \\% (ឧទាហរណ៍ date +\\%F)។",
  ],
  ["Fields: minute hour day-of-month month day-of-week command", "វាល៖ នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃនៃសប្តាហ៍ ពាក្យបញ្ជា"],
  ["Fields: minute hour day-of-month month day-of-week USER command", "វាល៖ នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃនៃសប្តាហ៍ USER ពាក្យបញ្ជា"],
  [
    "Files in /etc/cron.d must be owned by root, mode 0644, and the name may contain only letters, digits, - and _ on Debian.",
    "ឯកសារក្នុង /etc/cron.d ត្រូវជាកម្មសិទ្ធិរបស់ root, mode 0644 ហើយលើ Debian ឈ្មោះអាចមានតែអក្សរ លេខ - និង _។",
  ],
  [
    "cron's default PATH is only /usr/bin:/bin. Set PATH above the jobs.",
    "PATH លំនាំដើមរបស់ cron មានតែ /usr/bin:/bin ប៉ុណ្ណោះ។ សូមកំណត់ PATH ខាងលើការងារ។",
  ],
  ["cron does not read ~/.bashrc or ~/.profile, whatever SHELL is.", "cron មិនអាន ~/.bashrc ឬ ~/.profile ទេ ទោះ SHELL ជាអ្វីក៏ដោយ។"],
  [
    "The first unescaped % in a command is a newline for cron in every shell: write \\%.",
    "% ដំបូងដែលមិនបាន escape ក្នុងពាក្យបញ្ជា គឺជាបន្ទាត់ថ្មីសម្រាប់ cron គ្រប់ shell៖ សូមសរសេរ \\%។",
  ],
  [
    "Usage: ./backup-crontabs.sh            (save, list old backups)",
    "របៀបប្រើ៖ ./backup-crontabs.sh            (រក្សាទុក និងបង្ហាញច្បាប់បម្រុងចាស់)",
  ],
  [
    "       PRUNE=1 ./backup-crontabs.sh    (also delete backups older than {} days)",
    "       PRUNE=1 ./backup-crontabs.sh    (លុបច្បាប់បម្រុងចាស់ជាង {1} ថ្ងៃផងដែរ)",
  ],
  [
    "Usage: ./restore-crontab.sh            (shows the difference, changes nothing)",
    "របៀបប្រើ៖ ./restore-crontab.sh            (បង្ហាញភាពខុសគ្នា មិនកែអ្វីទេ)",
  ],
  [
    "       CONFIRM=yes ./restore-crontab.sh (replaces the crontab after saving a safety copy)",
    "       CONFIRM=yes ./restore-crontab.sh (ជំនួស crontab ក្រោយរក្សាទុកច្បាប់ការពារ)",
  ],
  [
    "Usage: ./migrate-crontabs.sh export     (old host: writes the archive)",
    "របៀបប្រើ៖ ./migrate-crontabs.sh export     (host ចាស់៖ សរសេរឯកសារ archive)",
  ],
  [
    "       CONFIRM=yes ./migrate-crontabs.sh import   (new host: replaces the crontabs)",
    "       CONFIRM=yes ./migrate-crontabs.sh import   (host ថ្មី៖ ជំនួស crontab)",
  ],
  ["--- the job (add to your crontab) ---", "--- ការងារ (បន្ថែមទៅ crontab របស់អ្នក) ---"],
  ["--- disable (comment the line below the marker out) ---", "--- បិទ (ដាក់បន្ទាត់ក្រោមសញ្ញាសម្គាល់ជាមតិ) ---"],
  ["--- enable (remove the leading # again) ---", "--- បើក (ដក # ខាងមុខចេញវិញ) ---"],
  [
    "crontab -e saves only when the editor exits normally and checks the syntax of the lines on save (Vixie/Debian).",
    "crontab -e រក្សាទុកតែពេល editor ចេញជាធម្មតា ហើយពិនិត្យវាក្យសម្ព័ន្ធបន្ទាត់ពេលរក្សាទុក (Vixie/Debian)។",
  ],
  [
    'WARNING: step 2 and any command that ends in "| crontab -" replace everything. If "crontab -l" fails',
    'ព្រមាន៖ ជំហានទី 2 និងពាក្យបញ្ជាណាដែលបញ្ចប់ដោយ "| crontab -" ជំនួសទាំងអស់។ បើ "crontab -l" បរាជ័យ',
  ],
  [
    "because of a typo the pipe can install an EMPTY crontab; keep the backup from step 1.",
    "ដោយសារវាយខុស pipe អាចដំឡើង crontab ទទេ សូមរក្សាច្បាប់បម្រុងពីជំហានទី 1។",
  ],
  ["a. look at what would be removed", "a. មើលអ្វីដែលនឹងត្រូវលុប"],
  ["c. remove it (-i asks for confirmation on Debian and cronie)", "c. លុបវា (-i សួរបញ្ជាក់លើ Debian និង cronie)"],
  [
    "WARNING: while cron is stopped no scheduled job runs and nothing catches up the missed runs (anacron aside).",
    "ព្រមាន៖ ពេល cron ឈប់ គ្មានការងារតាមកាលវិភាគដំណើរការ ហើយការដំណើរការដែលខកខានមិនត្រូវបានធ្វើសងទេ (លើកលែង anacron)។",
  ],
  [
    "WARNING: while cron is disabled no scheduled job runs and nothing catches up the missed runs (anacron aside).",
    "ព្រមាន៖ ពេល cron ត្រូវបានបិទ គ្មានការងារតាមកាលវិភាគដំណើរការ ហើយការដំណើរការដែលខកខានមិនត្រូវបានធ្វើសងទេ (លើកលែង anacron)។",
  ],
  [
    "cron rereads crontab files on its own; a restart is rarely needed after editing a crontab.",
    "cron អានឯកសារ crontab ឡើងវិញដោយខ្លួនឯង កម្រត្រូវ restart ក្រោយកែ crontab។",
  ],
  ["1. is the daemon running?", "1. daemon កំពុងដំណើរការឬទេ?"],
  ["2. is the job in a crontab?", "2. ការងារមាននៅក្នុង crontab ឬទេ?"],
  ["3. did cron start it?", "3. cron បានចាប់ផ្តើមវាឬទេ?"],
  [
    "4. did the command write what you expect? Check the log file or the mail of the user:",
    "4. ពាក្យបញ្ជាបានសរសេរអ្វីដែលអ្នករំពឹងឬទេ? ពិនិត្យឯកសារ log ឬសំបុត្ររបស់អ្នកប្រើ៖",
  ],
  ["cron refuses these files when they are not owned by root", "cron បដិសេធឯកសារទាំងនេះ បើមិនមែនកម្មសិទ្ធិរបស់ root"],
  [
    "In a crontab the command line is the same, except that a literal % must be written as \\% there.",
    "ក្នុង crontab បន្ទាត់ពាក្យបញ្ជាដូចគ្នា លើកលែងតែ % ពិតត្រូវសរសេរជា \\%។",
  ],
  [
    "1. add this line with: crontab -e   (it runs every minute: REMOVE it after one run)",
    "1. បន្ថែមបន្ទាត់នេះដោយ៖ crontab -e   (វាដំណើរការរៀងរាល់នាទី៖ ត្រូវដកចេញក្រោយដំណើរការម្តង)",
  ],
  ["2. after a minute compare with your interactive shell", "2. ក្រោយមួយនាទី ប្រៀបធៀបជាមួយ shell អន្តរកម្មរបស់អ្នក"],
  ["3. remove the test line again, then delete the file", "3. ដកបន្ទាត់សាកល្បងចេញវិញ រួចលុបឯកសារ"],
  [
    "Dry run of a cron job. Nothing is started unless you run:  RUN=1 ./dry-run.sh",
    "ការសាកល្បងការងារ cron។ គ្មានអ្វីចាប់ផ្តើមទេ លុះត្រាតែអ្នកដំណើរការ៖  RUN=1 ./dry-run.sh",
  ],
  [
    "API_TOKEN looks like a secret: keep it in a file with mode 600 and read it in the script instead of storing it here.",
    "API_TOKEN ហាក់ជាព័ត៌មានសម្ងាត់៖ រក្សាក្នុងឯកសារ mode 600 ហើយអានវាក្នុងស្គ្រីប ជំនួសការរក្សាទុកនៅទីនេះ។",
  ],
  [
    "bash-only syntax ([[ ]], arrays, <(...) , {a,b}) fails under /bin/sh; with SHELL={} it follows that shell.",
    "វាក្យសម្ព័ន្ធដែលមានតែ bash ([[ ]], array, <(...) , {a,b}) បរាជ័យក្រោម /bin/sh ជាមួយ SHELL={1} វាធ្វើតាម shell នោះ។",
  ],
  ["writable by group or others: cron refuses it (INSECURE MODE)", "ក្រុម ឬអ្នកដទៃអាចសរសេរបាន៖ cron បដិសេធវា (INSECURE MODE)"],
  [
    "name has a dot or other characters: Debian cron ignores /etc/cron.d files whose name is not letters, digits, - and _",
    "ឈ្មោះមានចុច ឬតួអក្សរផ្សេង៖ cron របស់ Debian មិនអើពើឯកសារ /etc/cron.d ដែលឈ្មោះមិនមែនជាអក្សរ លេខ - និង _",
  ],
  ["owner is deploy, should be root (run-parts runs it as root)", "ម្ចាស់គឺ deploy តែគួរជា root (run-parts ដំណើរការវាជា root)"],
  ["writable by group or others: anyone could change who may use cron", "ក្រុម ឬអ្នកដទៃអាចសរសេរបាន៖ នរណាក៏អាចប្តូរអ្នកដែលមានសិទ្ធិប្រើ cron"],
  ["list another user's crontab as root: sudo crontab -l -u USER", "បង្ហាញ crontab របស់អ្នកប្រើផ្សេងដោយសិទ្ធិ root៖ sudo crontab -l -u USER"],
  ["Back up first: {}", "បម្រុងទុកជាមុន៖ {1}"],
  [
    "WARNING: creating /etc/cron.allow locks out every user not listed in it (root always may).",
    "ព្រមាន៖ ការបង្កើត /etc/cron.allow រារាំងអ្នកប្រើទាំងអស់ដែលមិនមានក្នុងបញ្ជី (root ប្រើបានជានិច្ច)។",
  ],
  ["without systemd (older SysV init): {}", "គ្មាន systemd (SysV init ចាស់)៖ {1}"],
  ["on older systems use yum instead of dnf", "លើប្រព័ន្ធចាស់ ប្រើ yum ជំនួស dnf"],
  ["the job script: executable by owner and group, not world-writable", "ស្គ្រីបការងារ៖ ម្ចាស់ និងក្រុមអាចដំណើរការ អ្នកដទៃមិនអាចសរសេរ"],
  ["{}: wrap a cron command and log what happens.", "{1}៖ រុំពាក្យបញ្ជា cron ហើយកត់ត្រាអ្វីដែលកើតឡើង។"],
  ["root-owned: the job user cannot edit what it runs", "ជាកម្មសិទ្ធិ root៖ អ្នកប្រើរបស់ការងារមិនអាចកែអ្វីដែលវាដំណើរការ"],
  ["then edit {} and fill in the values", "បន្ទាប់មកកែ {1} ហើយបំពេញតម្លៃ"],
  ["m  h  dom mon dow  command", "m  h  dom mon dow  ពាក្យបញ្ជា"],
  [
    "daily dump with a date in the file name (note the escaped percent signs)",
    "dump ប្រចាំថ្ងៃដែលមានកាលបរិច្ឆេទក្នុងឈ្មោះឯកសារ (កត់សម្គាល់សញ្ញាភាគរយដែលបាន escape)",
  ],
  // ---- systemd
  [
    "After=network-online.target only orders; it works together with Wants=network-online.target and a network-wait service (systemd-networkd-wait-online or NetworkManager-wait-online).",
    "After=network-online.target កំណត់តែលំដាប់ វាធ្វើការរួមជាមួយ Wants=network-online.target និង service រង់ចាំបណ្តាញ (systemd-networkd-wait-online ឬ NetworkManager-wait-online)។",
  ],
  [
    'Columns: NEXT, LEFT, LAST, PASSED, UNIT, ACTIVATES. "n/a" in NEXT means the timer has no future trigger.',
    'ជួរឈរ៖ NEXT, LEFT, LAST, PASSED, UNIT, ACTIVATES។ "n/a" ក្នុង NEXT មានន័យថា timer គ្មានការកេះនាពេលអនាគត។',
  ],
  ["This unit has no [Install] section on purpose: a {} starts it.", "unit នេះគ្មានផ្នែក [Install] ដោយចេតនា៖ {1} ជាអ្នកចាប់ផ្តើមវា។"],
  ["verify on the machine: systemd-analyze calendar {}", "ផ្ទៀងផ្ទាត់លើម៉ាស៊ីន៖ systemd-analyze calendar {1}"],
  [
    "The job starts somewhere between the scheduled time and +{}s (RandomizedDelaySec + AccuracySec).",
    "ការងារចាប់ផ្តើមនៅចន្លោះពេលកំណត់ និង +{1}s (RandomizedDelaySec + AccuracySec)។",
  ],
  [
    "--now also starts it. Enabling the .service is not needed: the timer starts it.",
    "--now ចាប់ផ្តើមវាផង។ មិនចាំបាច់ enable .service ទេ៖ timer ជាអ្នកចាប់ផ្តើម។",
  ],
  [
    "Use an absolute path, chmod +x, and test the command as the service user.",
    "ប្រើផ្លូវពេញ, chmod +x ហើយសាកល្បងពាក្យបញ្ជាក្នុងនាមអ្នកប្រើរបស់ service។",
  ],
  [
    "list-timers shows n/a for NEXT: the timer has no future trigger (never activated, or all monotonic triggers already passed).",
    "list-timers បង្ហាញ n/a ក្នុង NEXT៖ timer គ្មានការកេះនាពេលអនាគត (មិនធ្លាប់ activate ឬការកេះ monotonic ទាំងអស់បានកន្លងហួស)។",
  ],
  [
    "Monotonic timers do not catch up after a reboot: the clock restarts at boot.",
    "timer ប្រភេទ monotonic មិនធ្វើសងក្រោយ reboot ទេ៖ នាឡិកាចាប់ផ្តើមឡើងវិញពេល boot។",
  ],
  // ---- docker
  ["{}  (chmod 750; test it by hand first)", "{1}  (chmod 750; សាកល្បងដោយដៃជាមុន)"],
  ["up -d recreates only services whose image or configuration changed", "up -d បង្កើតឡើងវិញតែ service ដែល image ឬការកំណត់បានផ្លាស់ប្តូរ"],
  [
    "Scheduled docker save of images. Old files are only listed unless PRUNE=1.",
    "docker save នៃ image តាមកាលវិភាគ។ ឯកសារចាស់គ្រាន់តែបង្ហាញក្នុងបញ្ជី លុះត្រាតែ PRUNE=1។",
  ],
  [
    "Scheduled tar backup of named volumes through a throw-away container. Old files are only listed unless PRUNE=1.",
    "ការបម្រុង tar នៃ volume ដែលមានឈ្មោះ តាមកាលវិភាគ ដោយប្រើ container បណ្តោះអាសន្ន។ ឯកសារចាស់គ្រាន់តែបង្ហាញក្នុងបញ្ជី លុះត្រាតែ PRUNE=1។",
  ],
  [
    "1. /etc/docker/daemon.json (merge with your existing settings), then: sudo systemctl restart docker",
    "1. /etc/docker/daemon.json (បញ្ចូលរួមជាមួយការកំណត់ដែលមានស្រាប់) បន្ទាប់មក៖ sudo systemctl restart docker",
  ],
  [
    "2. alternative for existing containers: /etc/logrotate.d/docker-containers",
    "2. ជម្រើសផ្សេងសម្រាប់ container ដែលមានស្រាប់៖ /etc/logrotate.d/docker-containers",
  ],
  [
    "logrotate runs from cron.daily or a systemd timer, so no extra crontab line is needed.",
    "logrotate ដំណើរការពី cron.daily ឬ systemd timer ដូច្នេះមិនត្រូវការបន្ទាត់ crontab បន្ថែមទេ។",
  ],
  [
    "cron does not read ~/.profile, so docker and docker compose see only what is set here.",
    "cron មិនអាន ~/.profile ទេ ដូច្នេះ docker និង docker compose ឃើញតែអ្វីដែលកំណត់នៅទីនេះ។",
  ],
  [
    "Pattern 1: the HOST cron runs docker exec into an existing container.",
    "លំនាំទី 1៖ cron របស់ HOST ដំណើរការ docker exec ចូល container ដែលមានស្រាប់។",
  ],
  ["For a one-off container instead: {}", "ជំនួសដោយ container ប្រើម្តង៖ {1}"],
  ["Use flock if a run can take longer than the interval: {}", "ប្រើ flock បើការដំណើរការអាចយូរជាងចន្លោះពេល៖ {1}"],
  [
    "-T is not a docker exec flag: docker exec only allocates a TTY with -t, so leave -t out in cron.",
    "-T មិនមែនជា flag របស់ docker exec ទេ៖ docker exec បង្កើត TTY តែពេលមាន -t ដូច្នេះកុំដាក់ -t ក្នុង cron។",
  ],
  [
    "Pattern 2: Ofelia reads job labels from your containers. Schedule uses SECONDS first (6 fields): {}",
    "លំនាំទី 2៖ Ofelia អាន label ការងារពី container របស់អ្នក។ កាលវិភាគដាក់វិនាទីមុនគេ (6 វាល)៖ {1}",
  ],
  ["SECURITY: access to the Docker socket is root-equivalent on the host.", "សុវត្ថិភាព៖ សិទ្ធិចូល Docker socket ស្មើនឹងសិទ្ធិ root លើ host។"],
  [
    "supercronic: a cron for containers. It runs in the foreground, logs to stdout and keeps the container environment.",
    "supercronic៖ cron សម្រាប់ container។ វាដំណើរការនៅ foreground កត់ log ទៅ stdout ហើយរក្សាអថេរបរិស្ថានរបស់ container។",
  ],
  [
    "Fill in the SHA1 shown on the release page for that file; the build fails when it does not match.",
    "បំពេញ SHA1 ដែលបង្ហាញលើទំព័រ release សម្រាប់ឯកសារនោះ បើមិនត្រូវគ្នា build នឹងបរាជ័យ។",
  ],
  ["Validate the schedule at build time", "ផ្ទៀងផ្ទាត់កាលវិភាគពេល build"],
  [
    "Job output goes to the container log through PID 1's file descriptors.",
    "លទ្ធផលការងារទៅ log របស់ container តាម file descriptor របស់ PID 1។",
  ],
  ["--- crontab (next to the Dockerfile) ---", "--- crontab (ក្បែរ Dockerfile) ---"],
  ["--- crontab (next to the Dockerfile; must end with a newline) ---", "--- crontab (ក្បែរ Dockerfile ត្រូវបញ្ចប់ដោយបន្ទាត់ថ្មី) ---"],
  [
    "/etc/cron.d files: owned by root, mode 0644, a user column, a final newline, and a name without dots.",
    "ឯកសារ /etc/cron.d៖ ជាកម្មសិទ្ធិ root, mode 0644, មានជួរឈរ user, បន្ទាត់ថ្មីនៅចុង និងឈ្មោះគ្មានចុច។",
  ],
  [
    "cron jobs do not inherit the container environment: write it to a file the jobs source (see the crontab).",
    "ការងារ cron មិនទទួលអថេរបរិស្ថានរបស់ container ទេ៖ សរសេរវាទៅឯកសារដែលការងារ source (មើល crontab)។",
  ],
  [
    'Ofelia schedule is "0 0 3 * * *" (seconds first). The Docker socket gives root-level control of the host.',
    'កាលវិភាគ Ofelia គឺ "0 0 3 * * *" (វិនាទីមុន)។ Docker socket ផ្តល់ការគ្រប់គ្រងកម្រិត root លើ host។',
  ],
  [
    "Dockerfile.cron: see the Docker Cron Dockerfile Generator (supercronic).",
    "Dockerfile.cron៖ មើល Docker Cron Dockerfile Generator (supercronic)។",
  ],
  ["crontab for that image:", "crontab សម្រាប់ image នោះ៖"],
  [
    "DB_PASSWORD is a secret: load it from a file with mode 600 inside the script (set -a; . /etc/app.env; set +a)",
    "DB_PASSWORD ជាព័ត៌មានសម្ងាត់៖ ផ្ទុកវាពីឯកសារ mode 600 ក្នុងស្គ្រីប (set -a; . /etc/app.env; set +a)",
  ],
  ["supercronic already logs to stdout. Read it with: {}", "supercronic កត់ log ទៅ stdout រួចហើយ។ អានដោយ៖ {1}"],
  [
    "A file is copied into /etc/cron.d. cron ignores it unless it is owned by root, mode 0644 and ends with a newline.",
    "ឯកសារត្រូវបានចម្លងទៅ /etc/cron.d។ cron មិនអើពើវា លុះត្រាតែជាកម្មសិទ្ធិ root, mode 0644 និងបញ្ចប់ដោយបន្ទាត់ថ្មី។",
  ],
  [
    "Add RUN chmod 0644 /etc/cron.d/NAME and make sure the file ends with a newline.",
    "បន្ថែម RUN chmod 0644 /etc/cron.d/NAME ហើយប្រាកដថាឯកសារបញ្ចប់ដោយបន្ទាត់ថ្មី។",
  ],
  [
    "docker cannot reach the daemon: it is stopped, or DOCKER_HOST is not set in the cron environment.",
    "docker មិនអាចភ្ជាប់ daemon៖ វាឈប់ ឬ DOCKER_HOST មិនបានកំណត់ក្នុងបរិស្ថាន cron។",
  ],
  [
    "Start Docker; set DOCKER_HOST in the crontab for rootless Docker.",
    "ចាប់ផ្តើម Docker សម្រាប់ rootless Docker ត្រូវកំណត់ DOCKER_HOST ក្នុង crontab។",
  ],
  ["cron's PATH does not contain docker (default PATH is /usr/bin:/bin).", "PATH របស់ cron មិនមាន docker (PATH លំនាំដើមគឺ /usr/bin:/bin)។"],
  // ---- kubernetes
  [
    "No securityContext: consider runAsNonRoot and allowPrivilegeEscalation: false.",
    "គ្មាន securityContext៖ គួរពិចារណា runAsNonRoot និង allowPrivilegeEscalation: false។",
  ],
  [
    "A memory limit kills the container (OOMKilled, exit 137) when exceeded; a CPU limit only throttles.",
    "លើស memory limit នឹងសម្លាប់ container (OOMKilled, exit 137) ចំណែក CPU limit គ្រាន់តែបន្ថយល្បឿន។",
  ],
  [
    "Preferred: create the Secret from a protected file instead of putting values in YAML.",
    "វិធីល្អជាង៖ បង្កើត Secret ពីឯកសារដែលបានការពារ ជំនួសការដាក់តម្លៃក្នុង YAML។",
  ],
  ["  secret.env (chmod 600, never in git):", "  secret.env (chmod 600, កុំដាក់ក្នុង git)៖"],
  [
    "- If more than 100 runs are missed (controller down, suspended) and no deadline is set, the CronJob stops scheduling with the error 'too many missed start times'; with a deadline the controller counts only misses inside the window.",
    "- បើខកខានលើស 100 ដង (controller ដួល ឬ suspend) ហើយគ្មាន deadline, CronJob ឈប់កំណត់ពេលដោយ error 'too many missed start times' បើមាន deadline, controller រាប់តែការខកខានក្នុងចន្លោះនោះ។",
  ],
  [
    "- successfulJobsHistoryLimit and failedJobsHistoryLimit keep that many finished Jobs (and their Pods and logs) for inspection.",
    "- successfulJobsHistoryLimit និង failedJobsHistoryLimit រក្សា Job ដែលបានបញ្ចប់តាមចំនួននោះ (រួមទាំង Pod និង log) សម្រាប់ពិនិត្យ។",
  ],
  [
    "- ttlSecondsAfterFinished deletes a finished Job after the time; use it with a history limit that is not 0.",
    "- ttlSecondsAfterFinished លុប Job ដែលបានបញ្ចប់ក្រោយពេលកំណត់ ប្រើវាជាមួយ history limit ដែលមិនមែន 0។",
  ],
  [
    "- Never creates a new Pod for every retry, which keeps one log per attempt but can leave many Pods behind (limited by backoffLimit).",
    "- Never បង្កើត Pod ថ្មីរាល់ការសាកម្តងទៀត ដែលរក្សា log មួយក្នុងមួយដង តែអាចបន្សល់ Pod ច្រើន (កំណត់ដោយ backoffLimit)។",
  ],
  [
    "spec.suspend: true stops NEW Jobs from being created; Jobs already running are not affected.",
    "spec.suspend: true ឈប់បង្កើត Job ថ្មី Job ដែលកំពុងដំណើរការមិនរងផលប៉ះពាល់។",
  ],
  [
    "Runs missed while suspended are counted when you resume; see startingDeadlineSeconds.",
    "ការដំណើរការដែលខកខានពេល suspend ត្រូវបានរាប់ពេលអ្នក resume សូមមើល startingDeadlineSeconds។",
  ],
  [
    "- backoffLimit is the number of retries before the Job fails (default 6, exponential delay up to 6 minutes).",
    "- backoffLimit ជាចំនួនសាកម្តងទៀតមុន Job បរាជ័យ (លំនាំដើម 6, ពន្យារកើនជាលំដាប់រហូតដល់ 6 នាទី)។",
  ],
  [
    "- activeDeadlineSeconds caps the total time of a Job including retries; after it the Job is failed and its Pods are terminated.",
    "- activeDeadlineSeconds កំណត់ពេលសរុបអតិបរមារបស់ Job រួមទាំងការសាកម្តងទៀត ហួសពីនេះ Job បរាជ័យ ហើយ Pod ត្រូវបានបញ្ចប់។",
  ],
  [
    "Run once now (a copy of the CronJob's jobTemplate; it does not change the schedule)",
    "ដំណើរការម្តងឥឡូវនេះ (ចម្លងពី jobTemplate របស់ CronJob មិនប្តូរកាលវិភាគ)",
  ],
  [
    "Note: a manual run ignores concurrencyPolicy, so it can overlap a scheduled run.",
    "ចំណាំ៖ ការដំណើរការដោយដៃមិនអើពើ concurrencyPolicy ដូច្នេះអាចជាន់គ្នាជាមួយការដំណើរការតាមកាលវិភាគ។",
  ],
  [
    "restartPolicy must be OnFailure or Never in a Job (it is required and Always is invalid).",
    "restartPolicy ក្នុង Job ត្រូវតែជា OnFailure ឬ Never (ចាំបាច់ ហើយ Always មិនត្រឹមត្រូវ)។",
  ],
  ["a due run is skipped while the previous runs", "ការដំណើរការដល់ពេលត្រូវបានរំលង ខណៈការដំណើរការមុនកំពុងដំណើរការ"],
  [
    "No startingDeadlineSeconds: after more than 100 missed runs the CronJob stops scheduling ('too many missed start times').",
    "គ្មាន startingDeadlineSeconds៖ ក្រោយខកខានលើស 100 ដង CronJob ឈប់កំណត់ពេល ('too many missed start times')។",
  ],
  [
    "activeDeadlineSeconds ({}) is longer than the shortest gap between runs ({}): with Allow runs can overlap or be skipped.",
    "activeDeadlineSeconds ({1}) វែងជាងចន្លោះខ្លីបំផុតរវាងការដំណើរការ ({2})៖ ជាមួយ Allow ការដំណើរការអាចជាន់គ្នា ឬត្រូវរំលង។",
  ],
  [
    "QoS class: {}. Guaranteed = requests equal limits for CPU and memory; BestEffort pods are evicted first.",
    "ថ្នាក់ QoS៖ {1}។ Guaranteed = requests ស្មើ limits ទាំង CPU និង memory, Pod ប្រភេទ BestEffort ត្រូវបណ្តេញមុនគេ។",
  ],
  [
    '{} secret-looking variable(s) reference Secret "{}" instead of carrying a value.',
    'អថេរហាក់ជាសម្ងាត់ចំនួន {1} យោងទៅ Secret "{2}" ជំនួសការផ្ទុកតម្លៃ។',
  ],
  [
    "emptyDir is deleted when the Pod ends: copy results out before the job finishes.",
    "emptyDir ត្រូវលុបពេល Pod បញ្ចប់៖ ចម្លងលទ្ធផលចេញមុនការងារចប់។",
  ],
  [
    "More than 100 runs were missed, so the controller stopped scheduling this CronJob (controller down, cluster paused or schedule too frequent with suspend).",
    "ខកខានលើស 100 ដង ដូច្នេះ controller ឈប់កំណត់ពេល CronJob នេះ (controller ដួល cluster ផ្អាក ឬកាលវិភាគញឹកពេកជាមួយ suspend)។",
  ],
  [
    "Set startingDeadlineSeconds so only recent misses count, then delete/recreate or patch the CronJob.",
    "កំណត់ startingDeadlineSeconds ឱ្យរាប់តែការខកខានថ្មីៗ រួចលុប/បង្កើតឡើងវិញ ឬ patch CronJob។",
  ],
  ["Check the image reference and imagePullSecrets.", "ពិនិត្យ image reference និង imagePullSecrets។"],
  // ---- application schedulers
  [
    "ShedLock: every instance wakes up, the first to get the database lock runs the task.",
    "ShedLock៖ instance ទាំងអស់ភ្ញាក់ឡើង មួយណាបាន lock ក្នុង database មុន ដំណើរការ task។",
  ],
  [
    "+ simple, works with @Scheduled   - needs clocks in sync (NTP) and lockAtMostFor longer than the task",
    "+ សាមញ្ញ ប្រើជាមួយ @Scheduled បាន   - ត្រូវការនាឡិកាស្របគ្នា (NTP) និង lockAtMostFor យូរជាង task",
  ],
  [
    "+ persistent jobs, misfire handling, failover   - more moving parts, needs the Quartz tables and NTP",
    "+ រក្សាការងារអចិន្ត្រៃយ៍ ដោះស្រាយ misfire និង failover   - មានផ្នែកច្រើនជាង ត្រូវការតារាង Quartz និង NTP",
  ],
  ["repeatCount -1: the trigger fires forever.", "repeatCount -1៖ trigger ដំណើរការជារៀងរហូត។"],
  ["repeatCount {}: the trigger fires {} time(s) in total.", "repeatCount {1}៖ trigger ដំណើរការសរុប {2} ដង។"],
  ["recomputed from the wall clock, so DST changes are followed", "គណនាឡើងវិញពីនាឡិកាជាក់ស្តែង ដូច្នេះតាមការផ្លាស់ប្តូរ DST"],
  ["an uncaught error here would not stop the schedule but would be lost", "error ដែលមិនបានចាប់នៅទីនេះ មិនបញ្ឈប់កាលវិភាគ តែនឹងបាត់បង់"],
  ["celery.py / settings: run ONE beat process:  {}", "celery.py / settings៖ ដំណើរការ beat តែមួយ process៖  {1}"],
  ["{}  (also create empty __init__.py in management/ and commands/)", "{1}  (បង្កើត __init__.py ទទេក្នុង management/ និង commands/ ផងដែរ)"],
  [
    "By default Spring uses ONE scheduler thread: a slow task delays the others. See the TaskScheduler / thread pool generators.",
    "តាមលំនាំដើម Spring ប្រើ scheduler thread តែមួយ៖ task យឺតធ្វើឱ្យ task ផ្សេងយឺតតាម។ មើល generator របស់ TaskScheduler / thread pool។",
  ],
  [
    "With several application instances every instance runs the task: use ShedLock or a Kubernetes CronJob to run it once.",
    "បើមាន application ច្រើន instance ទាំងអស់ដំណើរការ task៖ ប្រើ ShedLock ឬ Kubernetes CronJob ដើម្បីដំណើរការតែម្តង។",
  ],
  [
    "The annotated method must return void and take no arguments; @EnableScheduling must be on a @Configuration class.",
    "method ដែលមាន annotation ត្រូវ return void ហើយគ្មាន argument, @EnableScheduling ត្រូវនៅលើ class @Configuration។",
  ],
  [
    "fixedRate starts a run every interval measured from the START of the previous run. A run longer than the interval makes the next one start late (single thread) or overlap (several threads).",
    "fixedRate ចាប់ផ្តើមរៀងរាល់ចន្លោះពេល រាប់ពីពេលចាប់ផ្តើមនៃការដំណើរការមុន។ បើយូរជាងចន្លោះ ការបន្ទាប់ចាប់ផ្តើមយឺត (thread មួយ) ឬជាន់គ្នា (ច្រើន thread)។",
  ],
  [
    "fixedDelay waits the interval after the previous run FINISHED, so runs never overlap.",
    "fixedDelay រង់ចាំចន្លោះពេលក្រោយការដំណើរការមុនបានចប់ ដូច្នេះមិនជាន់គ្នាទេ។",
  ],
  [
    "Spring cron: when both day-of-month and day-of-week are restricted BOTH must match (unlike Vixie cron, which uses OR).",
    "Spring cron៖ បើកំណត់ទាំងថ្ងៃនៃខែ និងថ្ងៃនៃសប្តាហ៍ ត្រូវផ្គូផ្គងទាំងពីរ (ខុសពី Vixie cron ដែលប្រើ OR)។",
  ],
  [
    "Daylight saving: a time in the spring-forward gap is skipped for that day by CronExpression; verify with a test around the change.",
    "ម៉ោងរដូវក្តៅ (DST)៖ CronExpression រំលងម៉ោងដែលនៅក្នុងចន្លោះលោតទៅមុខសម្រាប់ថ្ងៃនោះ ផ្ទៀងផ្ទាត់ដោយ test ជុំវិញការប្តូរ។",
  ],
  ["or keep the text in application.properties: {}", "ឬរក្សាអត្ថបទក្នុង application.properties៖ {1}"],
  [
    "Spring Boot picks a bean of type TaskScheduler for @Scheduled tasks. With this bean present the spring.task.scheduling.* properties do not apply to it.",
    "Spring Boot ប្រើ bean ប្រភេទ TaskScheduler សម្រាប់ task @Scheduled។ ពេលមាន bean នេះ property spring.task.scheduling.* មិនអនុវត្តលើវាទេ។",
  ],
  [
    "With virtual threads Spring Boot uses a SimpleAsyncTaskScheduler and pool.size is ignored.",
    "ជាមួយ virtual thread, Spring Boot ប្រើ SimpleAsyncTaskScheduler ហើយ pool.size មិនត្រូវបានប្រើ។",
  ],
  ["pom.xml (check the current version on Maven Central)", "pom.xml (ពិនិត្យ version បច្ចុប្បន្នលើ Maven Central)"],
  [
    "usingDbTime() makes the database clock the reference and avoids clock skew between instances.",
    "usingDbTime() យកនាឡិកា database ជាគោល ហើយជៀសវាងនាឡិកាខុសគ្នារវាង instance។",
  ],
  [
    "Whatever you choose: make the job idempotent. A lock does not protect against a run that is retried after a crash.",
    "ទោះជ្រើសអ្វី៖ ធ្វើឱ្យការងារ idempotent។ lock មិនការពារការដំណើរការដែលសាកម្តងទៀតក្រោយ crash ទេ។",
  ],
  [
    "See the ShedLock Configuration Generator for the code and the lock table.",
    "មើល ShedLock Configuration Generator សម្រាប់កូដ និងតារាង lock។",
  ],
  [
    "Quartz cluster: instances share a JDBC job store and Quartz decides which instance fires a trigger.",
    "Quartz cluster៖ instance ចែករំលែក JDBC job store ហើយ Quartz សម្រេចថា instance ណាដំណើរការ trigger។",
  ],
  ["See the Quartz Cluster Configuration Generator.", "មើល Quartz Cluster Configuration Generator។"],
  ["refireImmediately=false: do not retry in a tight loop", "refireImmediately=false៖ កុំសាកម្តងទៀតជា loop ញាប់ៗ"],
  [
    "Quartz: when day-of-month and day-of-week are both restricted one of them must be ?; the second field is seconds.",
    "Quartz៖ បើកំណត់ទាំងថ្ងៃនៃខែ និងថ្ងៃនៃសប្តាហ៍ មួយក្នុងចំណោមនោះត្រូវជា ?, ហើយមានវាលវិនាទី។",
  ],
  [
    "quartz.properties (RAMJobStore: jobs live in memory and are lost on restart)",
    "quartz.properties (RAMJobStore៖ ការងារនៅក្នុង memory ហើយបាត់ពេល restart)",
  ],
  [
    "A misfire is a trigger that could not fire on time (all threads busy, scheduler down) by more than org.quartz.jobStore.misfireThreshold (default 60000 ms).",
    "misfire គឺ trigger ដែលមិនអាចដំណើរការទាន់ពេល (thread រវល់ទាំងអស់ ឬ scheduler ដួល) លើស org.quartz.jobStore.misfireThreshold (លំនាំដើម 60000 ms)។",
  ],
  [
    "CronTrigger: FireAndProceed (fire once now, then follow the schedule) | DoNothing (wait for the next scheduled time) | IgnoreMisfires (fire every missed run now).",
    "CronTrigger៖ FireAndProceed (ដំណើរការម្តងឥឡូវ រួចតាមកាលវិភាគ) | DoNothing (រង់ចាំពេលកំណត់បន្ទាប់) | IgnoreMisfires (ដំណើរការរាល់ការខកខានឥឡូវ)។",
  ],
  [
    "The password comes from the environment: Quartz does not expand ${...}, so set it in code:",
    "ពាក្យសម្ងាត់មកពីបរិស្ថាន៖ Quartz មិនពន្លា ${...} ទេ ដូច្នេះកំណត់ក្នុងកូដ៖",
  ],
  ["never let it escape: an exception cancels the Timer", "កុំឱ្យ exception ចេញក្រៅ៖ វាបោះបង់ Timer"],
  [
    "Data source and delegate: see the Quartz JDBC Job Store Configuration Generator (same on every node).",
    "data source និង delegate៖ មើល Quartz JDBC Job Store Configuration Generator (ដូចគ្នាលើគ្រប់ node)។",
  ],
  [
    "All nodes: NTP running, same Quartz version, same job classes on the classpath.",
    "គ្រប់ node៖ NTP ដំណើរការ, Quartz version ដូចគ្នា, job class ដូចគ្នាលើ classpath។",
  ],
  [
    "Spring Boot (application.properties) with spring-boot-starter-quartz",
    "Spring Boot (application.properties) ជាមួយ spring-boot-starter-quartz",
  ],
  ["Spring Boot alternative (application.properties)", "ជម្រើស Spring Boot (application.properties)"],
  [
    "A long job blocks the loop; run it in a thread if needed. There is no time zone support: the machine's local time is used.",
    "ការងារយូររារាំង loop បើចាំបាច់ដំណើរការក្នុង thread។ គ្មានការគាំទ្រល្វែងម៉ោង៖ ប្រើម៉ោងក្នុងតំបន់របស់ម៉ាស៊ីន។",
  ],
  [
    "crontab (crontab -e as the app user). flock stops two runs overlapping.",
    "crontab (crontab -e ក្នុងនាមអ្នកប្រើ app)។ flock ការពារការដំណើរការពីរជាន់គ្នា។",
  ],
  [
    'or with django-crontab (pip install django-crontab; add "django_crontab" to INSTALLED_APPS; python manage.py crontab add)',
    'ឬប្រើ django-crontab (pip install django-crontab; បន្ថែម "django_crontab" ទៅ INSTALLED_APPS; python manage.py crontab add)',
  ],
  [
    "crontab (one line for ALL scheduled tasks; Laravel decides which are due)",
    "crontab (មួយបន្ទាត់សម្រាប់ task តាមកាលវិភាគទាំងអស់ Laravel សម្រេចថាមួយណាដល់ពេល)",
  ],
  [
    "Hangfire retries a failed job 10 times by default: decorate the method with [AutomaticRetry(Attempts = 0)] to disable it.",
    "Hangfire សាកការងារបរាជ័យម្តងទៀត 10 ដងតាមលំនាំដើម៖ ដាក់ [AutomaticRetry(Attempts = 0)] លើ method ដើម្បីបិទ។",
  ],
  [
    "Cronos handles daylight saving time: a time in the gap runs at the end of the gap; a repeated time runs once.",
    "Cronos ដោះស្រាយ DST៖ ម៉ោងក្នុងចន្លោះដំណើរការនៅចុងចន្លោះ ម៉ោងដែលកើតពីរដងដំណើរការតែម្តង។",
  ],
  [
    "PeriodicTimer skips ticks while the work is still running, so runs never overlap.",
    "PeriodicTimer រំលង tick ខណៈការងារនៅកំពុងដំណើរការ ដូច្នេះមិនជាន់គ្នា។",
  ],
  ["{}  (plus a storage package)", "{1}  (បូកនឹង storage package មួយ)"],
  ["Preview the crontab:   {}", "មើល crontab ជាមុន៖   {1}"],
  ["Install it:            {}", "ដំឡើង៖                 {1}"],
  ["Remove it again:       {}", "ដកចេញវិញ៖              {1}"],
  // ---- CI and cloud
  [
    "Times are UTC. GitHub may delay or skip runs under load; do not rely on exact minutes.",
    "ម៉ោងជា UTC។ GitHub អាចពន្យារ ឬរំលងការដំណើរការពេលផ្ទុកខ្លាំង កុំពឹងលើនាទីជាក់លាក់។",
  ],
  ["lets you also run it by hand", "អនុញ្ញាតឱ្យដំណើរការដោយដៃផងដែរ"],
  ["Create the schedule (token from your environment, never typed into a file):", "បង្កើតកាលវិភាគ (token ពីអថេរបរិស្ថាន កុំសរសេរក្នុងឯកសារ)៖"],
  ["Create the schedule in CI/CD > Schedules with cron: {}", "បង្កើតកាលវិភាគក្នុង CI/CD > Schedules ដោយ cron៖ {1}"],
  ["Create the schedule through the REST API (token from the environment):", "បង្កើតកាលវិភាគតាម REST API (token ពីអថេរបរិស្ថាន)៖"],
  [
    "H lets Jenkins pick a stable minute from the job name so many jobs do not all start at :00.",
    "H ឱ្យ Jenkins ជ្រើសនាទីថេរតាមឈ្មោះការងារ ដើម្បីកុំឱ្យការងារច្រើនចាប់ផ្តើមនៅ :00 ព្រមគ្នា។",
  ],
  [
    "Prefer a webhook (GitHub/GitLab plugin) and keep polling only as a fallback.",
    "គួរប្រើ webhook (plugin GitHub/GitLab) ហើយទុក polling ជាជម្រើសបម្រុងប៉ុណ្ណោះ។",
  ],
  ["Azure DevOps cron is UTC.", "cron របស់ Azure DevOps ប្រើ UTC។"],
  [
    "sam validate && sam deploy --guided   (nothing is deployed by this tool)",
    "sam validate && sam deploy --guided   (ឧបករណ៍នេះមិន deploy អ្វីទេ)",
  ],
  [
    "rate() runs every N units from the moment the rule is created; use cron() for fixed clock times.",
    "rate() ដំណើរការរៀងរាល់ N ឯកតា រាប់ពីពេលបង្កើត rule ប្រើ cron() សម្រាប់ម៉ោងថេរ។",
  ],
  ["Dry review: {}   Pause: {}", "ពិនិត្យដោយមិនកែ៖ {1}   ផ្អាក៖ {2}"],
  ["Set CRON_SECRET in the project environment variables. Times are UTC.", "កំណត់ CRON_SECRET ក្នុងអថេរបរិស្ថានរបស់ project។ ម៉ោងជា UTC។"],
  [
    "controller.cron is the expression that fired; controller.scheduledTime is the planned time (ms)",
    "controller.cron ជា expression ដែលបានដំណើរការ, controller.scheduledTime ជាពេលដែលបានគ្រោង (ms)",
  ],
  [
    "Credentials come from the platform secret store (secrets.* / CI/CD variables), never from this file.",
    "ព័ត៌មានផ្ទៀងផ្ទាត់មកពី secret store របស់វេទិកា (secrets.* / អថេរ CI/CD) មិនមែនពីឯកសារនេះទេ។",
  ],
  [
    "Rules always evaluate in UTC. The Lambda function resource (logical id {}) must exist in the same template.",
    "rule គណនាជា UTC ជានិច្ច។ Lambda function resource (logical id {1}) ត្រូវមានក្នុង template ដដែល។",
  ],
  [
    "Unlike EventBridge rules, Scheduler evaluates the expression in ScheduleExpressionTimezone (daylight saving aware).",
    "ខុសពី rule របស់ EventBridge, Scheduler គណនា expression តាម ScheduleExpressionTimezone (គិត DST)។",
  ],
  [
    "Time zone: set the app setting WEBSITE_TIME_ZONE (for example {} on Windows plans, {} on Linux).",
    "ល្វែងម៉ោង៖ កំណត់ app setting WEBSITE_TIME_ZONE (ឧទាហរណ៍ {1} លើ Windows plan, {2} លើ Linux)។",
  ],
  // ---- databases
  ["List jobs:        {}", "បង្ហាញ job៖        {1}"],
  ["Keep the history table small: {}", "រក្សាតារាងប្រវត្តិឱ្យតូច៖ {1}"],
  [
    "pgAgent catalogue (schema pgagent). jscweekdays: index 1 = Sunday; jscmonthdays: index 32 = last day of month.",
    "កាតាឡុក pgAgent (schema pgagent)។ jscweekdays៖ index 1 = ថ្ងៃអាទិត្យ, jscmonthdays៖ index 32 = ថ្ងៃចុងខែ។",
  ],
  ["a scheduled VACUUM (ANALYZE) script for one table or the database", "ស្គ្រីប VACUUM (ANALYZE) តាមកាលវិភាគ សម្រាប់តារាងមួយ ឬ database"],
  [
    "autovacuum already vacuums most tables: schedule this only for tables where it lags (check pg_stat_user_tables.n_dead_tup).",
    "autovacuum vacuum តារាងភាគច្រើនរួចហើយ៖ កំណត់ពេលនេះតែសម្រាប់តារាងដែលវាតាមមិនទាន់ (ពិនិត្យ pg_stat_user_tables.n_dead_tup)។",
  ],
  ["a scheduled ANALYZE script that refreshes planner statistics", "ស្គ្រីប ANALYZE តាមកាលវិភាគ ដែលធ្វើបច្ចុប្បន្នភាពស្ថិតិ planner"],
  [
    "a maintenance script: stats check, ANALYZE, bloat report and optional REINDEX CONCURRENTLY",
    "ស្គ្រីបថែទាំ៖ ពិនិត្យស្ថិតិ, ANALYZE, របាយការណ៍ bloat និង REINDEX CONCURRENTLY ជាជម្រើស",
  ],
  [
    "a replication lag check script that exits non-zero when the lag is too large",
    "ស្គ្រីបពិនិត្យ replication lag ដែលចេញដោយកូដមិនមែនសូន្យពេល lag ធំពេក",
  ],
  ["Run on a STANDBY: seconds since the last replayed transaction.", "ដំណើរការលើ STANDBY៖ វិនាទីចាប់ពី transaction ដែលបាន replay ចុងក្រោយ។"],
  [
    "An idle primary also shows a growing lag here: pair this with the primary-side view.",
    "primary ដែលទំនេរក៏បង្ហាញ lag កើនឡើងនៅទីនេះដែរ៖ ប្រើរួមជាមួយ view ខាង primary។",
  ],
  ["Disable: {}      Drop: {}", "បិទ៖ {1}      លុប៖ {2}"],
  ["Disable: {}   Remove: {}", "បិទ៖ {1}   ដកចេញ៖ {2}"],
  ["Remove the job:   {}", "ដក job ចេញ៖   {1}"],
  [
    "pg_cron runs jobs as the role that scheduled them; give {} only the privileges the jobs need.",
    "pg_cron ដំណើរការ job ដោយ role ដែលបានកំណត់ពេលវា ផ្តល់ឱ្យ {1} តែសិទ្ធិដែល job ត្រូវការ។",
  ],
  ["GNU date is required (-d). On macOS install coreutils.", "ត្រូវការ GNU date (-d)។ លើ macOS ដំឡើង coreutils។"],
  ["Nightly pg_dump of {}", "pg_dump ប្រចាំយប់នៃ {1}"],
  ["Retention: list the files older than {} days first.", "ការរក្សាទុក៖ បង្ហាញឯកសារចាស់ជាង {1} ថ្ងៃជាមុន។"],
  [
    "REINDEX CONCURRENTLY (PostgreSQL 12+) does not block writes but needs extra disk space and cannot run in a transaction block.",
    "REINDEX CONCURRENTLY (PostgreSQL 12+) មិនរារាំងការសរសេរ តែត្រូវការទំហំថាសបន្ថែម ហើយមិនអាចដំណើរការក្នុង transaction block។",
  ],
  [
    "(retention delete is commented out: enable it with the confirm option after you read the list above)",
    "(ការលុបតាមកំណត់រក្សាទុកត្រូវបានបិទជាមតិ៖ បើកដោយជម្រើស confirm ក្រោយអានបញ្ជីខាងលើ)",
  ],
  [
    "REINDEX is off: enable the reindex option to add REINDEX DATABASE CONCURRENTLY.",
    "REINDEX ត្រូវបានបិទ៖ បើកជម្រើស reindex ដើម្បីបន្ថែម REINDEX DATABASE CONCURRENTLY។",
  ],
  ["1. Dry run (always active): how many rows match?", "1. សាកល្បង (សកម្មជានិច្ច)៖ មានប៉ុន្មានជួរដែលត្រូវគ្នា?"],
  ["2. Batched delete ({} rows per statement)", "2. លុបជាបាច់ ({1} ជួរក្នុងមួយ statement)"],
  ["Delete rows older than {} days from {}", "លុបជួរចាស់ជាង {1} ថ្ងៃ ពី {2}"],
  ["Commented out: enable the confirm option after you read the count above.", "បានបិទជាមតិ៖ បើកជម្រើស confirm ក្រោយអានចំនួនខាងលើ។"],
  [
    "Commented out: enable the confirm option after you check the count and that the archive table exists.",
    "បានបិទជាមតិ៖ បើកជម្រើស confirm ក្រោយពិនិត្យចំនួន និងថាមានតារាង archive។",
  ],
  ["Commented out: enable confirm to delete one batch per run.", "បានបិទជាមតិ៖ បើក confirm ដើម្បីលុបមួយបាច់ក្នុងមួយដំណើរការ។"],
  [
    "Commented out: enable confirm to drop the partition that is older than the keep window (check the list above first).",
    "បានបិទជាមតិ៖ បើក confirm ដើម្បីលុប partition ដែលចាស់ជាងរយៈពេលរក្សា (ពិនិត្យបញ្ជីខាងលើជាមុន)។",
  ],
  ["Load {} into {}", "ផ្ទុក {1} ចូល {2}"],
  ["Archive rows older than {} days from {} to {}", "រក្សាជា archive នូវជួរចាស់ជាង {1} ថ្ងៃ ពី {2} ទៅ {3}"],
  ["Scheduled read-only report", "របាយការណ៍អានតែប៉ុណ្ណោះ តាមកាលវិភាគ"],
  [
    "Keep the newest {} reports (listing only; enable the delete yourself after checking):",
    "រក្សារបាយការណ៍ថ្មីបំផុត {1} (គ្រាន់តែបង្ហាញបញ្ជី បើកការលុបដោយខ្លួនឯងក្រោយពិនិត្យ)៖",
  ],
  ["Export {}", "នាំចេញ {1}"],
  ["Retention of {} days", "រក្សាទុក {1} ថ្ងៃ"],
  ["Partition maintenance of {}", "ថែទាំ partition នៃ {1}"],
  ["Database health check", "ពិនិត្យសុខភាព database"],
  ["Restore test of the newest backup", "សាកល្បងស្ដារច្បាប់បម្រុងថ្មីបំផុត"],
  // ---- automation, monitoring
  [
    "{}: scheduled command with timeout, lock and logging. Generated by Cron Tools: review before use.",
    "{1}៖ ពាក្យបញ្ជាតាមកាលវិភាគ មាន timeout, lock និង log។ បង្កើតដោយ Cron Tools៖ ពិនិត្យមុនប្រើ។",
  ],
  [
    "{}: scheduled program with timeout and mutex. Generated by Cron Tools: review before use.",
    "{1}៖ កម្មវិធីតាមកាលវិភាគ មាន timeout និង mutex។ បង្កើតដោយ Cron Tools៖ ពិនិត្យមុនប្រើ។",
  ],
  ["tick the confirmation to delete", "ធីកការបញ្ជាក់ដើម្បីលុប"],
  ["tick the confirmation to delete the archived originals", "ធីកការបញ្ជាក់ដើម្បីលុបឯកសារដើមដែលបាន archive"],
  ["tick the confirmation to delete old journal files", "ធីកការបញ្ជាក់ដើម្បីលុបឯកសារ journal ចាស់"],
  ["tick the confirmation to start", "ធីកការបញ្ជាក់ដើម្បីចាប់ផ្តើម"],
  ["tick the confirmation: this takes the site offline", "ធីកការបញ្ជាក់៖ ការនេះធ្វើឱ្យគេហទំព័រ offline"],
  ["tick the confirmation to restart", "ធីកការបញ្ជាក់ដើម្បី restart"],
  ["retention: keep the newest $KEEP, list the rest", "ការរក្សាទុក៖ រក្សា $KEEP ថ្មីបំផុត បង្ហាញបញ្ជីសល់"],
  ["retention: keep the newest $KEEP snapshots", "ការរក្សាទុក៖ រក្សា snapshot ថ្មីបំផុត $KEEP"],
  ["newest first; skip the newest MIN_KEEP; keep anything younger than DAYS", "ថ្មីបំផុតមុន រំលង MIN_KEEP ថ្មីបំផុត រក្សាអ្វីដែលថ្មីជាង DAYS"],
  ["debug: shows what would happen, changes nothing", "debug៖ បង្ហាញអ្វីដែលនឹងកើតឡើង មិនកែអ្វីទេ"],
  ["system journal (uncomment after reading man journalctl):", "system journal (ដកសញ្ញាមតិចេញក្រោយអាន man journalctl)៖"],
  ["keep only the newest markers of this job", "រក្សាតែសញ្ញាសម្គាល់ថ្មីបំផុតរបស់ការងារនេះ"],
  [
    "anacron (/etc/anacrontab): period in days, delay in minutes, id, command",
    "anacron (/etc/anacrontab)៖ រយៈពេលគិតជាថ្ងៃ, ពន្យារគិតជានាទី, id, ពាក្យបញ្ជា",
  ],
  ["period delay id          command", "period delay id          ពាក្យបញ្ជា"],
  ["systemd timer: catch up after downtime", "systemd timer៖ ធ្វើសងក្រោយពេលម៉ាស៊ីនបិទ"],
  ["the watched job must run this on success:  {}", "ការងារដែលតាមដានត្រូវដំណើរការនេះពេលជោគជ័យ៖  {1}"],
  ["ClamAV exits 1 when an infected file is found, 2 on error", "ClamAV ចេញដោយ 1 ពេលរកឃើញឯកសារមានមេរោគ, 2 ពេលមាន error"],
  ["Health check: {}", "ពិនិត្យសុខភាព៖ {1}"],
  ["Graceful shutdown: {}", "ការបិទដោយរលូន៖ {1}"],
  ["Cron security review", "ការពិនិត្យសុវត្ថិភាព cron"],
  ["Container cron review", "ការពិនិត្យ cron ក្នុង container"],
  ["Kubernetes CronJob: still start a late run within this many seconds", "Kubernetes CronJob៖ នៅតែចាប់ផ្តើមការដំណើរការយឺតក្នុងរយៈពេលវិនាទីនេះ"],
  // ---- explanations inside reference tables
  ["only {}", "តែ {1}"],
  ["Quartz: noon on the last Friday of every month", "Quartz៖ ថ្ងៃត្រង់ នៃថ្ងៃសុក្រចុងក្រោយរាល់ខែ"],
  ["Quartz: noon on the last day of every month", "Quartz៖ ថ្ងៃត្រង់ នៃថ្ងៃចុងក្រោយរាល់ខែ"],
  // ---- other findings
  [
    "Name must be lower-case letters, digits, '-' and '.' and start and end with a letter or digit.",
    "ឈ្មោះត្រូវជាអក្សរតូច លេខ '-' និង '.' ហើយចាប់ផ្តើម និងបញ្ចប់ដោយអក្សរ ឬលេខ។",
  ],
  ["Must be Allow, Forbid or Replace.", "ត្រូវតែជា Allow, Forbid ឬ Replace។"],
  ["Below 10 seconds the Job may never start (controller sync period).", "ក្រោម 10 វិនាទី Job អាចមិនចាប់ផ្តើមឡើយ (រយៈពេល sync របស់ controller)។"],
  ["Container image is required.", "ត្រូវការ container image។"],
  ["OK: all values are inside their ranges.", "OK៖ តម្លៃទាំងអស់ស្ថិតក្នុងចន្លោះរបស់វា។"],
  [
    "@reboot runs when the cron daemon starts, not only at boot, and some minimal systems do not support it.",
    "@reboot ដំណើរការពេល cron daemon ចាប់ផ្តើម មិនមែនតែពេល boot ទេ ហើយប្រព័ន្ធតូចៗខ្លះមិនគាំទ្រ។",
  ],
  // ---- findings and troubleshooting
  [
    "PATH contains an empty entry or '.', which lets a job run a program from the current directory.",
    "PATH មានធាតុទទេ ឬ '.' ដែលអនុញ្ញាតឱ្យការងារដំណើរការកម្មវិធីពីថតបច្ចុប្បន្ន។",
  ],
  [
    "Day-of-month and day-of-week are both restricted: Vixie cron runs the job when EITHER matches (not both).",
    "បានកំណត់ទាំងថ្ងៃនៃខែ និងថ្ងៃនៃសប្តាហ៍៖ Vixie cron ដំណើរការពេលណាមួយត្រូវគ្នា (មិនមែនទាំងពីរ)។",
  ],
  [
    "The output is not redirected and MAILTO is not set; cron mails the output to the owner or drops it if no mail system exists.",
    "លទ្ធផលមិនបានបញ្ជូនបន្ត ហើយ MAILTO មិនបានកំណត់៖ cron ផ្ញើលទ្ធផលតាមសំបុត្រទៅម្ចាស់ ឬបោះបង់បើគ្មានប្រព័ន្ធសំបុត្រ។",
  ],
  ["Same schedule, user and command as line {}.", "កាលវិភាគ អ្នកប្រើ និងពាក្យបញ្ជាដូចបន្ទាត់ទី {1}។"],
  ["Removed {} duplicate job(s):", "បានដកការងារស្ទួនចំនួន {1}៖"],
  ["Crontab of user {}. Edit with: crontab -e   (as root: {})", "crontab របស់អ្នកប្រើ {1}។ កែដោយ៖ crontab -e   (ជា root៖ {2})"],
  [
    "Jobs here run as root; give each job the least work it needs and prefer a service account when possible.",
    "ការងារនៅទីនេះដំណើរការជា root៖ ផ្តល់ការងារនីមួយៗតែអ្វីដែលចាំបាច់ ហើយគួរប្រើគណនី service បើអាច។",
  ],
  [
    "Put these lines above the jobs. cron mails any output (stdout or stderr) of a job to MAILTO.",
    "ដាក់បន្ទាត់ទាំងនេះខាងលើការងារ។ cron ផ្ញើលទ្ធផល (stdout ឬ stderr) របស់ការងារទៅ MAILTO។",
  ],
  [
    "Quiet jobs send no mail. To send mail only on failure, wrap the job so it prints only on error.",
    "ការងារស្ងាត់មិនផ្ញើសំបុត្រទេ។ ដើម្បីផ្ញើតែពេលបរាជ័យ ត្រូវរុំការងារឱ្យបោះពុម្ពតែពេលមាន error។",
  ],
  [
    "Turn mail off: cron discards the output (redirect output to a log file instead)",
    "បិទសំបុត្រ៖ cron បោះបង់លទ្ធផល (គួរបញ្ជូនលទ្ធផលទៅឯកសារ log ជំនួស)",
  ],
  [
    "By default cron runs commands with /bin/sh (dash on Debian and Ubuntu).",
    "តាមលំនាំដើម cron ដំណើរការពាក្យបញ្ជាដោយ /bin/sh (dash លើ Debian និង Ubuntu)។",
  ],
  ["Restores the crontab of {} from {}.", "ស្ដារ crontab របស់ {1} ពី {2}។"],
  ["The job has no command.", "ការងារគ្មានពាក្យបញ្ជា។"],
  [
    "Ubuntu minimal images may not write /var/log/syslog; use journalctl.",
    "image Ubuntu minimal អាចមិនសរសេរ /var/log/syslog ទេ៖ ប្រើ journalctl។",
  ],
  ["Prefer '{}' over editing the spool file by hand.", "គួរប្រើ '{1}' ជាជាងកែឯកសារ spool ដោយដៃ។"],
  ["Install (as root):", "ដំឡើង (ជា root)៖"],
  ["Confirm on the target machine with: {}", "បញ្ជាក់លើម៉ាស៊ីនគោលដៅដោយ៖ {1}"],
  ["A run missed while the machine was off happens once at the next start.", "ការដំណើរការដែលខកខានពេលម៉ាស៊ីនបិទ នឹងកើតឡើងម្តងពេលបើកបន្ទាប់។"],
  ["A missed run is skipped.", "ការដំណើរការដែលខកខានត្រូវបានរំលង។"],
  ["Check the stored stamp: {}", "ពិនិត្យ stamp ដែលបានរក្សា៖ {1}"],
  [
    "Persistent catch-up does not run if the stamp file was removed or the timer never ran before.",
    "ការធ្វើសងរបស់ Persistent មិនដំណើរការ បើឯកសារ stamp ត្រូវបានលុប ឬ timer មិនធ្លាប់ដំណើរការ។",
  ],
  ["Use this for fleets that should not hit one server at the same second.", "ប្រើសម្រាប់ក្រុមម៉ាស៊ីនដែលមិនគួរហៅម៉ាស៊ីនមេតែមួយក្នុងវិនាទីដូចគ្នា។"],
  ["A job that is running now keeps running; stop it with: {}", "ការងារដែលកំពុងដំណើរការនៅតែបន្ត បញ្ឈប់ដោយ៖ {1}"],
  [
    "ExecStart could not be executed: wrong path, missing execute permission or missing shebang.",
    "មិនអាចដំណើរការ ExecStart៖ ផ្លូវខុស ខ្វះសិទ្ធិ execute ឬខ្វះ shebang។",
  ],
  ["The job ran but exited with a non-zero status.", "ការងារបានដំណើរការ តែចេញដោយ status មិនមែនសូន្យ។"],
  ["Read the job output with {} and fix the script.", "អានលទ្ធផលការងារដោយ {1} ហើយកែស្គ្រីប។"],
  ["Check it with systemd-analyze calendar 'EXPR'.", "ពិនិត្យដោយ systemd-analyze calendar 'EXPR'។"],
  [
    "Check Active: state, restart the timer, and make sure OnCalendar or OnUnitActiveSec has a starting trigger.",
    "ពិនិត្យស្ថានភាព Active: restart timer ហើយប្រាកដថា OnCalendar ឬ OnUnitActiveSec មានការកេះចាប់ផ្តើម។",
  ],
  ["Scheduled docker {} of one container", "docker {1} លើ container មួយ តាមកាលវិភាគ"],
  ["Scheduled rebuild or pull and recreate of a Compose project", "rebuild ឬ pull រួចបង្កើតឡើងវិញនូវ project Compose តាមកាលវិភាគ"],
  [
    "Old images stay on disk until you prune them (see the image prune generator).",
    "image ចាស់នៅលើថាសរហូតដល់អ្នក prune (មើល generator សម្រាប់ image prune)។",
  ],
  ["Scheduled container health check with optional restart", "ពិនិត្យសុខភាព container តាមកាលវិភាគ ដោយ restart ជាជម្រើស"],
  [
    "Scheduled dump of a database that runs in a container. The password is read from a protected env file, never written here.",
    "dump database ក្នុង container តាមកាលវិភាគ។ ពាក្យសម្ងាត់អានពីឯកសារ env ដែលបានការពារ មិនសរសេរនៅទីនេះទេ។",
  ],
  ["Test without changing anything: {}", "សាកល្បងដោយមិនកែអ្វី៖ {1}"],
  ["Scheduled docker image prune. Removes unused images.", "docker image prune តាមកាលវិភាគ។ លុប image ដែលមិនប្រើ។"],
  ["Scheduled docker container prune. Removes stopped containers.", "docker container prune តាមកាលវិភាគ។ លុប container ដែលបានឈប់។"],
  ["Scheduled docker builder prune. Removes build cache.", "docker builder prune តាមកាលវិភាគ។ លុប cache សម្រាប់ build។"],
  [
    "Scheduled check that containers run and URLs answer. Exits non-zero when something is wrong.",
    "ពិនិត្យតាមកាលវិភាគថា container ដំណើរការ ហើយ URL ឆ្លើយតប។ ចេញដោយកូដមិនមែនសូន្យពេលមានបញ្ហា។",
  ],
  ["Put these lines at the top of the crontab that runs docker commands.", "ដាក់បន្ទាត់ទាំងនេះខាងលើ crontab ដែលដំណើរការពាក្យបញ្ជា docker។"],
  [
    "The cron user must be able to use the Docker socket: member of the docker group (root-equivalent) or rootless Docker.",
    "អ្នកប្រើ cron ត្រូវអាចប្រើ Docker socket៖ ជាសមាជិកក្រុម docker (ស្មើសិទ្ធិ root) ឬ rootless Docker។",
  ],
  [
    "Inside the container, send job output to the container log (PID 1) so docker logs shows it:",
    "ក្នុង container បញ្ជូនលទ្ធផលការងារទៅ log របស់ container (PID 1) ដើម្បីឱ្យ docker logs បង្ហាញ៖",
  ],
  [
    "The image switches to a non-root USER. Debian cron and BusyBox crond need root to run; supercronic works as non-root.",
    "image ប្តូរទៅ USER មិនមែន root។ Debian cron និង BusyBox crond ត្រូវការ root ចំណែក supercronic ដំណើរការដោយមិនមែន root។",
  ],
  [
    "Use supercronic for non-root containers, or run cron as root and drop privileges in the job (su-exec, gosu).",
    "ប្រើ supercronic សម្រាប់ container មិនមែន root ឬដំណើរការ cron ជា root ហើយបន្ថយសិទ្ធិក្នុងការងារ (su-exec, gosu)។",
  ],
  [
    "Pattern matching on the pasted text only; review the real files and the running container too.",
    "ផ្គូផ្គងតែលើអត្ថបទដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ សូមពិនិត្យឯកសារពិត និង container ដែលកំពុងដំណើរការផង។",
  ],
  [
    "The Docker socket is mounted read-write: anything in the container controls the host (root-equivalent).",
    "Docker socket ត្រូវបាន mount បែប read-write៖ អ្វីៗក្នុង container អាចគ្រប់គ្រង host (ស្មើសិទ្ធិ root)។",
  ],
  ["Avoid it, or use a socket proxy limited to the calls the job needs.", "ជៀសវាង ឬប្រើ socket proxy ដែលកំណត់តែការហៅដែលការងារត្រូវការ។"],
  [
    "The container is privileged: it can access host devices and bypass most isolation.",
    "container មានសិទ្ធិ privileged៖ អាចចូលប្រើឧបករណ៍ host និងរំលងការញែកដាច់ភាគច្រើន។",
  ],
  ["Drop privileged and add only the capabilities you need.", "ដក privileged ចេញ ហើយបន្ថែមតែ capability ដែលត្រូវការ។"],
  [
    "An unpinned or :latest image: scheduled rebuilds can pull different software each run.",
    "image មិនបានកំណត់ version ឬ :latest៖ ការ rebuild តាមកាលវិភាគអាចទាញកម្មវិធីខុសគ្នារាល់ដង។",
  ],
  ["Pin a version tag or digest.", "កំណត់ version tag ឬ digest ឱ្យច្បាស់។"],
  ["Docker cron", "cron ក្នុង Docker"],
  ["Remove -t (use -i only when you pipe input).", "ដក -t ចេញ (ប្រើ -i តែពេល pipe input)។"],
  ["No resources: the Pod is BestEffort and may be evicted first.", "គ្មាន resources៖ Pod ជា BestEffort ហើយអាចត្រូវបណ្តេញមុនគេ។"],
  [
    "Not set: the schedule uses the kube-controller-manager time zone (usually UTC).",
    "មិនបានកំណត់៖ កាលវិភាគប្រើល្វែងម៉ោងរបស់ kube-controller-manager (ជាទូទៅ UTC)។",
  ],
  [
    "- A due run is SKIPPED while the previous Job runs (counted as a missed run).",
    "- ការដំណើរការដល់ពេលត្រូវបានរំលង ខណៈ Job មុនកំពុងដំណើរការ (រាប់ជាការខកខាន)។",
  ],
  [
    "- Default is Allow. Forbid is the safest for jobs that must not overlap (backups, migrations).",
    "- លំនាំដើមគឺ Allow។ Forbid មានសុវត្ថិភាពបំផុតសម្រាប់ការងារដែលមិនត្រូវជាន់គ្នា (backup, migration)។",
  ],
  [
    "- The policy applies per CronJob only; it does not lock work across different CronJobs.",
    "- policy អនុវត្តតែក្នុង CronJob នីមួយៗ មិន lock ការងាររវាង CronJob ផ្សេងគ្នាទេ។",
  ],
  ["- The running Job is deleted and replaced by the new one.", "- Job ដែលកំពុងដំណើរការត្រូវលុប ហើយជំនួសដោយ Job ថ្មី។"],
  [
    "- A run that could not start within this many seconds after its scheduled time counts as missed and is skipped.",
    "- ការដំណើរការដែលមិនអាចចាប់ផ្តើមក្នុងចំនួនវិនាទីនេះក្រោយពេលកំណត់ រាប់ជាខកខាន ហើយត្រូវរំលង។",
  ],
  [
    "- Values below 10 seconds can mean the Job never starts, because the controller checks about every 10 seconds.",
    "- តម្លៃក្រោម 10 វិនាទីអាចធ្វើឱ្យ Job មិនចាប់ផ្តើមឡើយ ព្រោះ controller ពិនិត្យប្រហែលរៀងរាល់ 10 វិនាទី។",
  ],
  ["History limits", "ដែនកំណត់ប្រវត្តិ"],
  [
    "- Setting a limit to 0 deletes finished Jobs at once: you lose the logs, so ship logs elsewhere first.",
    "- កំណត់ limit ជា 0 លុប Job ដែលបានបញ្ចប់ភ្លាម៖ អ្នកបាត់ log ដូច្នេះបញ្ជូន log ទៅកន្លែងផ្សេងជាមុន។",
  ],
  [
    "- OnFailure restarts the failing container inside the same Pod (logs of earlier attempts are lost, fewer Pods).",
    "- OnFailure restart container ដែលបរាជ័យក្នុង Pod ដដែល (log ការសាកមុនបាត់ តែ Pod តិចជាង)។",
  ],
  ["- Always is not allowed for a Job and is rejected by the API server.", "- Always មិនអនុញ្ញាតសម្រាប់ Job ហើយ API server បដិសេធ។"],
  [
    "- Make the work idempotent: a retry can repeat a half-finished run.",
    "- ធ្វើឱ្យការងារ idempotent៖ ការសាកម្តងទៀតអាចធ្វើការដំណើរការដែលចប់ពាក់កណ្តាលម្តងទៀត។",
  ],
  ["Follow it", "តាមដានវា"],
  ["Clean up the manual Job (this deletes it and its Pods)", "សម្អាត Job ដោយដៃ (លុបវា និង Pod របស់វា)"],
  ["Quick checks with kubectl", "ការពិនិត្យរហ័សដោយ kubectl"],
  ["The CronJob has never been scheduled.", "CronJob មិនធ្លាប់ត្រូវបានកំណត់ពេលទេ។"],
  ["Check the schedule, the time zone, suspend and the controller.", "ពិនិត្យកាលវិភាគ ល្វែងម៉ោង suspend និង controller។"],
  ["The image cannot be pulled (name, tag, registry credentials).", "មិនអាចទាញ image (ឈ្មោះ tag ព័ត៌មានចូល registry)។"],
  [
    "The container was killed for exceeding its memory limit (or by a SIGKILL).",
    "container ត្រូវបានសម្លាប់ព្រោះលើស memory limit (ឬដោយ SIGKILL)។",
  ],
  ["Raise the memory limit or reduce memory use.", "បង្កើន memory limit ឬបន្ថយការប្រើ memory។"],
  ["host crontab: run a one-off container every night, never two at once", "crontab របស់ host៖ ដំណើរការ container ប្រើម្តងរាល់យប់ មិនឱ្យពីរព្រមគ្នា"],
  ["At {}, on day {} of the month", "នៅម៉ោង {1} ថ្ងៃទី {2} នៃខែ"],
  ["10:15 on the last Friday of every month", "10:15 នៅថ្ងៃសុក្រចុងក្រោយរាល់ខែ"],
  ["10:15 UTC on the last day of every month", "10:15 UTC នៅថ្ងៃចុងក្រោយរាល់ខែ"],
  ["02:30 exactly, lost if the machine is off", "02:30 ចំ បាត់បង់បើម៉ាស៊ីនបិទ"],
];

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EXACT = new Map<string, string>();
const PATTERNS: { re: RegExp; kh: string }[] = [];
for (const [en, kh] of TABLE) {
  if (!/\{\}/.test(en)) EXACT.set(en, kh);
  else PATTERNS.push({ re: new RegExp(`^${en.split("{}").map(esc).join("(.+?)")}$`), kh });
}

const DAYS: Record<string, string> = {
  Monday: "ច័ន្ទ",
  Tuesday: "អង្គារ",
  Wednesday: "ពុធ",
  Thursday: "ព្រហស្បតិ៍",
  Friday: "សុក្រ",
  Saturday: "សៅរ៍",
  Sunday: "អាទិត្យ",
};

function translate(body: string): string | null {
  const days = /^At ([\d:]+), on ((?:[A-Z][a-z]+day(?:, )?)+)$/.exec(body);
  if (days)
    return `នៅម៉ោង ${days[1]} រៀងរាល់ថ្ងៃ ${days[2]!
      .split(", ")
      .map((d) => DAYS[d] ?? d)
      .join(", ")}`;
  const hit = EXACT.get(body);
  if (hit !== undefined) return hit;
  for (const { re, kh } of PATTERNS) {
    const m = re.exec(body);
    if (m) return kh.replace(/\{(\d)\}/g, (_, n: string) => translate(m[Number(n)]!) ?? m[Number(n)]!);
  }
  return null;
}

/** One line: the whole line, the body after a comment marker, or a trailing comment. */
function khLine(line: string): string {
  const whole = translate(line);
  if (whole !== null) return whole;
  const lead = /^(\s*(?:(?:#|\/\/|--|\\echo|""")[ \t]?)?\s*)(.*?)((?:""")?)$/.exec(line)!;
  const comment = /^(\s*(?:#|\/\/|--|""") )(.*?)((?:""")?)$/.exec(line);
  // A comment marker followed by indented text keeps its indentation in the key.
  for (const m of [comment, lead]) {
    if (!m) continue;
    const t = translate(m[2]!);
    if (t !== null) return `${m[1]}${t}${m[3]}`;
  }
  const tail = /^(.*?\S)(\s+(?:#|\/\/)\s+)(.+)$/.exec(line) ?? /^(.*?\S)(\s{2,})([A-Za-z].+)$/.exec(line);
  if (tail) {
    const t = translate(tail[3]!);
    if (t !== null) return `${tail[1]}${tail[2]}${t}`;
  }
  return line;
}

export const khText = (text: string): string => text.split("\n").map(khLine).join("\n");

/** Translates every known sentence in a report value; object keys and unknown strings are left alone. */
export function khDeep<T>(v: T): T {
  if (typeof v === "string") return khText(v) as T;
  if (Array.isArray(v)) return v.map(khDeep) as T;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, khDeep(x)])) as T;
  return v;
}
