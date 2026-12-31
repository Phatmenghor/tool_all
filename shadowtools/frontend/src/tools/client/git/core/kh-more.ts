/* Second Khmer pass for generated Git text: whole-line dictionaries (kh-data-*.ts) plus templates for lines with numbers,
 * names and paths. Only anchored matches are translated; commands, refs, data and unknown lines stay as written. */
import { KH_DATA_1 } from "./kh-data-1";
import { KH_DATA_2 } from "./kh-data-2";
import { KH_DATA_3 } from "./kh-data-3";
import { KH_DATA_4 } from "./kh-data-4";
import { KH_DATA_5 } from "./kh-data-5";
import { KH_DATA_6 } from "./kh-data-6";

/* {0}, {1}... capture any text; {0} in the Khmer side inserts it again. */
const TEMPLATES = String.raw`
Only in {0} ({1}): {2}¦មានតែក្នុង {0} ({1})៖ {2}
Only in {0} ({1}):¦មានតែក្នុង {0} ({1})៖
Only in {0} ({1})¦មានតែក្នុង {0} ({1})
In both ({0}, identical size {1}): {2}¦មានទាំងពីរ ({0}, ដូចគ្នា {1})៖ {2}
In both ({0}): {1}¦មានទាំងពីរ ({0})៖ {1}
In both ({0})¦មានទាំងពីរ ({0})
In both with the same change ({0})¦មានទាំងពីរ ការផ្លាស់ប្តូរដូចគ្នា ({0})
In both but changed differently ({0})¦មានទាំងពីរ តែផ្លាស់ប្តូរខុសគ្នា ({0})
Total in .git/objects: {0}¦សរុបក្នុង .git/objects៖ {0}
Packed objects: {0} in {1} pack(s) ({2})¦object ក្នុង pack៖ {0} ក្នុង {1} pack ({2})
Garbage       : {0}¦សំរាម      : {0}
Different content (hash differs): {0}¦មាតិកាខុសគ្នា (hash ខុស)៖ {0}
Backup of {0} (mirror). Run it yourself; nothing here is executed.¦បម្រុងទុក {0} (mirror)។ ដំណើរការដោយខ្លួនឯង។ គ្មានអ្វីត្រូវប្រតិបត្តិនៅទីនេះ។
Length  : at most {0} characters¦ប្រវែង  : យ៉ាងច្រើន {0} តួអក្សរ
Merged into {0}: {1}  safe to delete: {2}  protected, kept: {3}¦បាន merge ចូល {0}៖ {1}  លុបបានដោយសុវត្ថិភាព៖ {2}  ការពារ រក្សាទុក៖ {3}
Merged into {0}: {1}  safe to delete: {2}¦បាន merge ចូល {0}៖ {1}  លុបបានដោយសុវត្ថិភាព៖ {2}
Not merged into {0}: {1}¦មិនទាន់ merge ចូល {0}៖ {1}
subject is {0} characters (limit {1})¦ប្រធានបទមាន {0} តួអក្សរ (កម្រិត {1})
Subject ({0}): {1}¦ប្រធានបទ ({0})៖ {1}
Suggested type: {0}¦ប្រភេទដែលណែនាំ៖ {0}
Suggested scope: {0}¦scope ដែលណែនាំ៖ {0}
Version bump: {0}¦ការបង្កើនកំណែ៖ {0}
Suggested bump: {0}¦ការបង្កើនកំណែដែលណែនាំ៖ {0}
{0}   ({1} chars, over {2})¦{0}   ({1} តួ លើស {2})
{0}   ({1} chars)¦{0}   ({1} តួ)
{0}  abbreviation, {1} characters¦{0}  អក្សរកាត់ {1} តួ
{0}  too short (minimum {1})¦{0}  ខ្លីពេក (អប្បបរមា {1})
Files per commit : {0} average, {1} at the 90th percentile¦ឯកសារក្នុងមួយ commit : មធ្យម {0} ភាគរយទី 90 គឺ {1}
Commits per day  : {0}¦commit ក្នុងមួយថ្ងៃ : {0}
Lines added      : {0}¦បន្ទាត់បន្ថែម    : {0}
Lines added        : {0}¦បន្ទាត់បន្ថែម      : {0}
Lines deleted    : {0}¦បន្ទាត់លុប      : {0}
Lines deleted      : {0}¦បន្ទាត់លុប        : {0}
Binary files       : {0}¦ឯកសារ binary      : {0}
Size               : small ({0} changed lines)¦ទំហំ               : តូច ({0} បន្ទាត់បានកែ)
Period           : no dates in this format¦រយៈពេល           : ទម្រង់នេះគ្មានកាលបរិច្ឆេទ
Commits          : {0}  (merges {1})¦commit           : {0}  (merge {1})
Subject length   : {0} average, {1} longest¦ប្រវែងប្រធានបទ   : មធ្យម {0} វែងបំផុត {1}
Gap between commits: {0} average, {1} median¦ចន្លោះរវាង commit៖ មធ្យម {0} មេដ្យាន {1}
List 1: {0} commits, list 2: {1} commits¦បញ្ជី 1៖ {0} commit, បញ្ជី 2៖ {1} commit
Same hash: {0}   same subject but different hash (cherry-picked or rebased): {1}¦hash ដូចគ្នា៖ {0}   ប្រធានបទដូចគ្នា តែ hash ខុស (cherry-pick ឬ rebase)៖ {1}
Busiest hour: {0} ({1} commits)¦ម៉ោងមមាញឹកបំផុត៖ {0} ({1} commit)
Conventional Commits: {0} of {1}¦Conventional Commits៖ {0} ក្នុង {1}
Local changes that block the apply ({0}):¦ការកែក្នុងម៉ាស៊ីនដែលរារាំង apply ({0})៖
Untracked files in the way ({0}):¦ឯកសារមិនតាមដានដែលរារាំង ({0})៖
Kind    : {0}¦ប្រភេទ   : {0}
Latest stable      : {0}¦កំណែស្ថិរភាពចុងក្រោយ : {0}
Latest pre-release : {0}¦pre-release ចុងក្រោយ : {0}
Highest overall    : {0}¦ខ្ពស់បំផុតសរុប      : {0}
Duplicates (same version, different tag names): {0}¦ស្ទួន (កំណែដូចគ្នា ឈ្មោះ tag ខុស)៖ {0}
{0}  (needs exactly MAJOR.MINOR.PATCH)¦{0}  (ត្រូវការ MAJOR.MINOR.PATCH ច្បាស់លាស់)
{0}  (numeric parts must not have leading zeros)¦{0}  (ផ្នែកលេខមិនត្រូវមានសូន្យនាំមុខ)
{0}  (leading v is not part of the version (use it only in the tag name))¦{0}  (អក្សរ v ខាងមុខមិនមែនផ្នែកកំណែ (ប្រើតែក្នុងឈ្មោះ tag))
{0}  (invalid character or empty identifier)¦{0}  (តួអក្សរមិនត្រឹមត្រូវ ឬ identifier ទទេ)
{0}  (not two valid versions)¦{0}  (មិនមែនកំណែត្រឹមត្រូវពីរ)
Not valid versions ({0}): {1}¦កំណែមិនត្រឹមត្រូវ ({0})៖ {1}
Current : {0}¦បច្ចុប្បន្ន : {0}
Next    : {0}   (minor; {1} of {2} subjects follow Conventional Commits; highest impact minor)¦បន្ទាប់   : {0}   (minor; ប្រធានបទ {1} ក្នុង {2} គោរព Conventional Commits; ផលប៉ះពាល់ខ្ពស់បំផុត minor)
Next    : {0}   (prerelease; chosen bump)¦បន្ទាប់   : {0}   (prerelease; bump ដែលជ្រើស)
Not Conventional Commits ({0}):¦មិនមែន Conventional Commits ({0})៖
Release checklist {0}¦បញ្ជីពិនិត្យការចេញផ្សាយ {0}
Format detected: {0}¦ទម្រង់ដែលរកឃើញ៖ {0}
Days active: {0}¦ថ្ងៃសកម្ម៖ {0}
Favourite hour: {0} ({1} commits), weekday: {2}¦ម៉ោងញឹកបំផុត៖ {0} ({1} commit), ថ្ងៃ៖ {2}
Per day: {0}   per week: {1}¦ក្នុងមួយថ្ងៃ៖ {0}   ក្នុងមួយសប្តាហ៍៖ {1}
Longest streak: {0} day(s)   longest gap: {1} day(s)¦ថ្ងៃជាប់គ្នាវែងបំផុត៖ {0}   ចន្លោះវែងបំផុត៖ {1} ថ្ងៃ
Median time between commits: {0}¦ពេលមេដ្យានរវាង commit៖ {0}
Ages are counted from today; {0} lines in total.¦អាយុគិតពីថ្ងៃនេះ។ សរុប {0} បន្ទាត់។
Mean {0}   median {1}   90th percentile {2}   max {3}¦មធ្យម {0}   មេដ្យាន {1}   ភាគរយទី 90 {2}   អតិបរមា {3}
Time to merge: mean {0}, median {1}, 90th percentile {2}¦ពេល merge៖ មធ្យម {0}, មេដ្យាន {1}, ភាគរយទី 90 {2}
Reviews per item: {0}   without review: {1}¦ការពិនិត្យក្នុងមួយធាតុ៖ {0}   គ្មានការពិនិត្យ៖ {1}
{0}: {1} commits¦{0}៖ {1} commit
Things to look at ({0})¦ចំណុចត្រូវមើល ({0})
Top {0} files by changed lines¦ឯកសារ {0} កំពូលតាមបន្ទាត់បានកែ
Changed lines: {0}¦បន្ទាត់បានកែ៖ {0}
Added lines: {0}¦បន្ទាត់បន្ថែម៖ {0}
Deleted lines: {0}¦បន្ទាត់លុប៖ {0}
Test files touched : {0} of {1}¦ឯកសារ test បានកែ : {0} ក្នុង {1}
Whitespace-only changed lines : {0}¦បន្ទាត់កែតែចន្លោះ : {0}
Added lines with trailing space: {0}¦បន្ទាត់បន្ថែមមានចន្លោះចុង៖ {0}
Added lines indented with tabs  : {0}¦បន្ទាត់បន្ថែមចូលដោយ tab  : {0}
Added lines indented with spaces: {0}¦បន្ទាត់បន្ថែមចូលដោយ space៖ {0}
Added lines ending in CR (CRLF) : {0}¦បន្ទាត់បន្ថែមបញ្ចប់ដោយ CR (CRLF) : {0}
Added files/lines without final newline: {0}¦ឯកសារ/បន្ទាត់បន្ថែមគ្មាន newline ចុង៖ {0}
Recorded by git ({0})¦git បានកត់ត្រា ({0})
Added docs/{0}¦បានបន្ថែម docs/{0}
Updated src/{0}¦បានកែ src/{0}
Removed {0}.txt¦បានលុប {0}.txt
Patch {0} of {1}¦Patch {0} ក្នុង {1}
Verdict: {0}¦សេចក្តីសន្និដ្ឋាន៖ {0}
Subject B     : {0}¦ប្រធានបទ B    : {0}
Author B      : {0}¦អ្នកនិពន្ធ B    : {0}
WARNING f.txt: hunk at old line {0} overlaps the previous hunk¦ការព្រមាន f.txt៖ hunk នៅបន្ទាត់ចាស់ {0} ត្រួតលើ hunk មុន
Merge {0} into {1}¦Merge {0} ទៅ {1}
Merging {0} into {1}¦កំពុង merge {0} ទៅ {1}
Merge checklist: {0} into {1}¦បញ្ជីពិនិត្យ merge៖ {0} ទៅ {1}
Conflict {0} (lines {1}): real difference¦ជម្លោះ {0} (បន្ទាត់ {1})៖ ខុសគ្នាពិត
Conflict {0} (lines {1}): whitespace-only difference¦ជម្លោះ {0} (បន្ទាត់ {1})៖ ខុសគ្នាតែចន្លោះ
Conflict {0} (lines {1}): theirs extends ours (taking theirs keeps both)¦ជម្លោះ {0} (បន្ទាត់ {1})៖ theirs ពង្រីក ours (យក theirs រក្សាទាំងពីរ)
Pull / merge request merges: {0}¦ការ merge pull / merge request៖ {0}
Main merged into a feature branch: {0}¦Main បាន merge ចូលសាខា feature៖ {0}
Root commits: {0}¦root commit៖ {0}
Checked against Git {0} documentation ({1}).¦បានផ្ទៀងផ្ទាត់ជាមួយឯកសារ Git {0} ({1})។
Files changed by us: {0}, by them: {1}, by both: {2}¦ឯកសារកែដោយយើង៖ {0} ដោយគេ៖ {1} ទាំងពីរ៖ {2}
Rebase {0} onto {1}¦Rebase {0} លើ {1}
Interactive rebase of {0} from {1}¦Interactive rebase នៃ {0} ពី {1}
Squash the last {0} commits of {1} (interactive)¦Squash commit {0} ចុងក្រោយនៃ {1} (interactive)
Fold a change into {0}¦បញ្ចូលការកែទៅ {0}
Squash the fixup into {0}¦Squash fixup ទៅ {0}
Autosquash {0} onto {1}¦Autosquash {0} លើ {1}
Drop {0} from {1}¦ដក {0} ចេញពី {1}
Move the commits {0} onto {1}¦ផ្លាស់ commit {0} ទៅលើ {1}
Other changes in the status ({0}) are not conflicts and are kept.¦ការកែផ្សេងក្នុង status ({0}) មិនមែនជម្លោះ ហើយរក្សាទុក។
Subject: {0}¦ប្រធានបទ៖ {0}
Test a revert: git revert {0}¦សាកល្បង revert៖ git revert {0}
Marks so far: {0} good, {1} bad, {2} skipped¦សម្គាល់រហូតមក៖ ល្អ {0} អាក្រក់ {1} រំលង {2}
Visible to git ({0})¦git មើលឃើញ ({0})
Undo before committing: git restore --staged {0}¦ត្រឡប់មុន commit៖ git restore --staged {0}
Attention ({0}): {1}¦ត្រូវយកចិត្តទុកដាក់ ({0})៖ {1}
LF only: {0}¦LF ប៉ុណ្ណោះ៖ {0}
Token for {0}¦token សម្រាប់ {0}
Objects in this repository: {0} commits, {1} trees, {2} blobs, {3} tags.¦object ក្នុង repository នេះ៖ commit {0}, tree {1}, blob {2}, tag {3}។
Never commit directly to {0} or {1}.¦កុំ commit ផ្ទាល់ទៅ {0} ឬ {1}។
Release and hotfix branches are merged into both {0} and {1} with --no-ff, then tagged on {2}.¦សាខា release និង hotfix merge ចូលទាំង {0} និង {1} ដោយ --no-ff រួចដាក់ tag លើ {2}។
Merge only downstream: {0} to pre-production to production, never the other way.¦បញ្ចូលតែចុះក្រោម៖ {0} ទៅ pre-production ទៅ production មិនបញ្ច្រាសឡើយ។
Integrate into {0} at least once a day.¦បញ្ចូលទៅ {0} យ៉ាងតិចថ្ងៃម្តង។
Each feature or fix has its own branch from {0} and returns to {1} through a pull request.¦មុខងារ ឬការកែនីមួយៗមានសាខាផ្ទាល់ពី {0} ហើយត្រឡប់ទៅ {1} តាម pull request។
Branch from an up-to-date {0}.¦បង្កើតសាខាពី {0} ទាន់សម័យ។
Rebase or merge {0} into the branch before the pull request when it has moved.¦Rebase ឬ merge {0} ចូលសាខាមុន pull request ពេលវាផ្លាស់។
Keep the fork {0} in sync with upstream using fast-forward only.¦ធ្វើសមកាលកម្ម {0} របស់ fork ជាមួយ upstream ដោយ fast-forward ប៉ុណ្ណោះ។
Open pull requests from a topic branch, never from the fork {0}.¦បើក pull request ពីសាខា topic មិនមែនពី {0} របស់ fork។
Upstream {0}: only maintainers merge; require review from CODEOWNERS and passing checks.¦Upstream {0}៖ មានតែអ្នកថែទាំ merge។ តម្រូវការពិនិត្យពី CODEOWNERS និង check ជោគជ័យ។
Fix in {0} first, then cherry-pick to each supported release branch with git cherry-pick -x.¦កែក្នុង {0} ជាមុន រួច cherry-pick ទៅសាខា release ដែលគាំទ្រដោយ git cherry-pick -x។
Three long-lived stages: {0} for integration, uat for acceptance testing by the business, and {1} for production, each gated by approval.¦ដំណាក់អាយុវែងបី៖ {0} សម្រាប់បញ្ចូល uat សម្រាប់អាជីវកម្មសាកល្បងទទួល និង {1} សម្រាប់ production ដោយមានការអនុម័តនីមួយៗ។
Promotion order: {0}, then uat, then {1}. Each promotion is a pull request with a named approver.¦លំដាប់លើកកម្ពស់៖ {0} រួច uat រួច {1}។ ការលើកនីមួយៗជា pull request មានអ្នកអនុម័តកំណត់ឈ្មោះ។
Hotfixes are branched from {0}, merged to {1}, then back-merged to uat and {2}.¦hotfix បង្កើតសាខាពី {0} merge ទៅ {1} រួច merge ត្រឡប់ទៅ uat និង {2}។
Branch tree ({0})¦មែកធាងសាខា ({0})
Team size: {0}. Default branch: {1}.¦ទំហំក្រុម៖ {0}។ សាខាលំនាំដើម៖ {1}។
Releases are tagged on {0}; hotfixes follow the hotfix workflow and are merged back the same day.¦ការចេញផ្សាយដាក់ tag លើ {0}។ hotfix តាមលំហូរ hotfix ហើយ merge ត្រឡប់ថ្ងៃដដែល។
Hotfix {0}: review each step, then run it in your own terminal¦Hotfix {0}៖ ពិនិត្យជំហាននីមួយៗ រួចដំណើរការក្នុង terminal របស់អ្នក
Safe rollback: adds a new commit that undoes {0}; history is not rewritten, so it is safe on shared branches.¦Rollback សុវត្ថិភាព៖ បន្ថែម commit ថ្មីត្រឡប់ {0}។ ប្រវត្តិមិនសរសេរឡើងវិញ ដូច្នេះសុវត្ថិភាពលើសាខារួម។
What is lost: all commits after the target on this branch (they stay only in the reflog) and every uncommitted change in tracked files¦អ្វីដែលបាត់៖ commit ទាំងអស់ក្រោយគោលដៅលើសាខានេះ (នៅតែក្នុង reflog) និងការកែមិនទាន់ commit ក្នុងឯកសារតាមដាន
Contribute to {0}¦ចូលរួមចំណែកក្នុង {0}
Checked {0} branches¦បានពិនិត្យសាខា {0}
branch count is manageable ({0})¦ចំនួនសាខាគ្រប់គ្រងបាន ({0})
By kind: {0}¦តាមប្រភេទ៖ {0}
Size: {0}  ({1} changed lines in {2} files)¦ទំហំ៖ {0}  (បន្ទាត់បានកែ {1} ក្នុងឯកសារ {2})
Result: OK ({0} errors, {1} warnings, {2} notes)¦លទ្ធផល៖ OK (កំហុស {0} ការព្រមាន {1} ចំណាំ {2})
Result: NOT OK ({0} errors, {1} warnings, {2} notes)¦លទ្ធផល៖ មិន OK (កំហុស {0} ការព្រមាន {1} ចំណាំ {2})
Git commands: {0}¦ពាក្យបញ្ជា git៖ {0}
Per year of new versions: {0}¦ក្នុងមួយឆ្នាំនៃកំណែថ្មី៖ {0}
After {0} years: {1}¦ក្រោយ {0} ឆ្នាំ៖ {1}
Quota {0}: exceeded by {1}¦Quota {0}៖ លើស {1}
Tell the {0} contributor(s) to install Git LFS (git lfs install) before they pull.¦ប្រាប់អ្នកចូលរួម {0} នាក់ឱ្យដំឡើង Git LFS (git lfs install) មុន pull។
No secret patterns matched in {0} line(s) of text.¦មិនមានលំនាំអាថ៌កំបាំងត្រូវគ្នាក្នុងអត្ថបទ {0} បន្ទាត់។
No secret patterns matched in {0} file(s) of the diff (added and removed lines).¦មិនមានលំនាំអាថ៌កំបាំងត្រូវគ្នាក្នុងឯកសារ {0} នៃ diff (បន្ទាត់បន្ថែម និងលុប)។
Pipeline analysis: {0} error(s), {1} warning(s), {2} note(s)¦ការវិភាគ pipeline៖ កំហុស {0} ការព្រមាន {1} ចំណាំ {2}
Bitbucket Pipelines check: {0} error(s), {1} warning(s), {2} note(s)¦ការពិនិត្យ Bitbucket Pipelines៖ កំហុស {0} ការព្រមាន {1} ចំណាំ {2}
Jenkinsfile check: {0} error(s), {1} warning(s), {2} note(s)¦ការពិនិត្យ Jenkinsfile៖ កំហុស {0} ការព្រមាន {1} ចំណាំ {2}
{0} (GitHub Actions): save as {1}¦{0} (GitHub Actions)៖ រក្សាទុកជា {1}
{0} (GitLab CI/CD): save as {1}¦{0} (GitLab CI/CD)៖ រក្សាទុកជា {1}
{0} (Azure Pipelines): save as {1}¦{0} (Azure Pipelines)៖ រក្សាទុកជា {1}
{0} (Bitbucket Pipelines): save as {1}¦{0} (Bitbucket Pipelines)៖ រក្សាទុកជា {1}
Deploy with approval (Jenkins declarative pipeline): save as {0}¦ដាក់ឱ្យប្រើដោយមានការអនុម័ត (Jenkins declarative pipeline)៖ រក្សាទុកជា {0}
CI/CD checklist ({0})¦បញ្ជីពិនិត្យ CI/CD ({0})
Full path:  {0}¦ផ្លូវពេញ៖  {0}
Loose objects: {0}¦loose object៖ {0}
Ignored entries: {0}¦ធាតុមិនអើពើ៖ {0}
Untracked entries: {0}¦ធាតុមិនតាមដាន៖ {0}
Branches read: {0}; stale or gone candidates: {1} (older than {2} days or upstream gone)¦សាខាបានអាន៖ {0}។ បេក្ខជនហួសសម័យ ឬបាត់៖ {1} (ចាស់ជាង {2} ថ្ងៃ ឬ upstream បាត់)
Blobs read: {0}; at or above {1}: {2}¦blob បានអាន៖ {0}។ ស្មើ ឬលើស {1}៖ {2}
Tags read: {0}; older than {1} days and not release tags: {2}¦tag បានអាន៖ {0}។ ចាស់ជាង {1} ថ្ងៃ និងមិនមែន tag ចេញផ្សាយ៖ {2}
Tags read: {0}¦tag បានអាន៖ {0}
Commits read: {0}   lines skipped: {1}¦commit បានអាន៖ {0}   បន្ទាត់រំលង៖ {1}
Average packed object: {0}¦object ក្នុង pack មធ្យម៖ {0}
Largest {0} objects:¦object ធំបំផុត {0}៖
Pack size: {0}; loose: {1}; packs: {2}¦ទំហំ pack៖ {0}។ loose៖ {1}។ pack៖ {2}
Update later: git -C {0} remote update --prune¦ធ្វើបច្ចុប្បន្នភាពក្រោយ៖ git -C {0} remote update --prune
Detected Git {0}¦រកឃើញ Git {0}
The key is not added to your account on {0}, or it is added to a different account than the repository owner.¦សោមិនបានបន្ថែមទៅគណនីអ្នកលើ {0} ឬបន្ថែមទៅគណនីផ្សេងពីម្ចាស់ repository។
Add the PUBLIC key (the .pub file) to your account at {0}; never paste the private key anywhere.¦បន្ថែមសោសាធារណៈ (ឯកសារ .pub) ទៅគណនីនៅ {0}។ កុំបិទភ្ជាប់សោឯកជនកន្លែងណាឡើយ។
Code of conduct for {0}¦ក្រមសីលធម៌សម្រាប់ {0}
Use SSH remotes¦ប្រើ remote តាម SSH
Times are UTC. GitHub may delay or skip runs under load; do not rely on exact minutes.¦ម៉ោងគិតជា UTC។ GitHub អាចពន្យារ ឬរំលងការដំណើរការពេលមមាញឹក៖ កុំពឹងលើនាទីច្បាស់លាស់។
Host key fingerprint checked against the official page on first connect¦បានផ្ទៀងផ្ទាត់ fingerprint នៃ host key ជាមួយទំព័រផ្លូវការនៅពេលភ្ជាប់ដំបូង
Untracked files have the same path as files in the branch you switch to or pull.¦ឯកសារមិនតាមដានមានផ្លូវដូចឯកសារក្នុងសាខាដែលអ្នកប្តូរទៅ ឬ pull។
Suggested source file header:¦header ឯកសារកូដដែលណែនាំ៖
Host setting¦ការកំណត់លើ host
Host settings¦ការកំណត់លើ host
Different commit ({0}): {1}¦commit ខុសគ្នា ({0})៖ {1}
Only in A: {0}¦មានតែក្នុង A៖ {0}
Only in B: {0}¦មានតែក្នុង B៖ {0}
{0}(body not shown)¦{0}(មិនបង្ហាញខ្លឹមសារ)
Summary ({0} commits)¦សង្ខេប ({0} commit)
# WARNING {0}: hunk at old line {1} overlaps the previous hunk¦# ការព្រមាន {0}៖ hunk នៅបន្ទាត់ចាស់ {1} ត្រួតលើ hunk មុន
# Create with: {0}¦# បង្កើតដោយ៖ {0}
`;

const exact = new Map<string, string>();
for (const block of [KH_DATA_1, KH_DATA_2, KH_DATA_3, KH_DATA_4, KH_DATA_5, KH_DATA_6]) {
  for (const row of block.split("\n")) {
    const at = row.indexOf("¦");
    if (at > 0) exact.set(row.slice(0, at), row.slice(at + 1));
  }
}

const templates: [RegExp, string, number[]][] = TEMPLATES.split("\n")
  .filter((row) => row.includes("¦"))
  .map((row) => {
    const [en, kh] = row.split("¦");
    const order: number[] = [];
    const source = en
      .split(/(\{\d\})/)
      .map((part) => {
        const slot = /^\{(\d)\}$/.exec(part);
        if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        order.push(Number(slot[1]));
        return "(.+?)";
      })
      .join("");
    return [new RegExp(`^${source}$`), kh, order];
  });

/* List, heading, comment and status markers that stay in front of a translated sentence. */
const PREFIX_RE =
  /^\s*(?:(?:#{1,6}|\/\/|REM)\s+|[-*]\s+(?:\[[ x]\]\s+)?|\d+[a-z]?[.)]\s+|[A-Z]\.\s+|(?:OK|WARNING|WARN|ERROR|INVALID|PASS|DANGER|ISSUES)\s+)*/;

function translate(body: string): string | undefined {
  const hit = exact.get(body);
  if (hit !== undefined) return hit;
  for (const [re, kh, order] of templates) {
    const m = re.exec(body);
    if (m) return kh.replace(/\{(\d)\}/g, (_, n) => m[order.indexOf(Number(n)) + 1] ?? "");
  }
  return undefined;
}

/* "OK/MISSING  needs x.y  <command>   (instead: ...)" rows: the same replacement on every row keeps the columns. */
const OLD_WAYS = new Map<string, string>([
  ["use plain --force only on a private branch", "ប្រើ --force ធម្មតាតែលើសាខាផ្ទាល់ខ្លួន"],
  ["rename after init: git branch -M main", "ប្តូរឈ្មោះក្រោយ init៖ git branch -M main"],
  ["schedule git gc / git fetch yourself (cron)", "កំណត់ពេល git gc / git fetch ដោយខ្លួនឯង (cron)"],
  ["older versions merge silently (2.27+ warn)", "កំណែចាស់ merge ដោយស្ងាត់ (2.27+ ព្រមាន)"],
  ["recursive strategy", "យុទ្ធសាស្ត្រ recursive"],
  ["GPG signing", "ការចុះហត្ថលេខា GPG"],
  ["none (upgrade: the check protects you)", "គ្មាន (ធ្វើបច្ចុប្បន្នភាព៖ ការពិនិត្យនេះការពារអ្នក)"],
  ["Watchman hook", "hook របស់ Watchman"],
  ["rebase each stacked branch by hand", "rebase សាខាត្រួតគ្នានីមួយៗដោយដៃ"],
  ["none", "គ្មាន"],
  ["compare patches by eye", "ប្រៀបធៀប patch ដោយភ្នែក"],
  ["second clone", "clone ទីពីរ"],
]);
const NEEDS_RE = /^(OK|MISSING)(\s+)needs (.*?)(?:\(instead: (.*)\))?$/;

export function khMore(line: string): string {
  const need = NEEDS_RE.exec(line);
  if (need) {
    const [, state, gap, rest, old] = need;
    return `${state}${gap}ត្រូវការ ${rest}${old === undefined ? "" : `(ជំនួស៖ ${OLD_WAYS.get(old) ?? old})`}`;
  }
  if (line.length < 4 || line.length > 600) return line;
  const end = line.trimEnd();
  const tail = line.slice(end.length);
  const lead = PREFIX_RE.exec(end)![0];
  const inner = translate(end.slice(lead.length));
  if (inner !== undefined) return lead + inner + tail;
  const indent = /^\s*/.exec(end)![0];
  const whole = translate(end.slice(indent.length));
  return whole === undefined ? line : indent + whole + tail;
}
