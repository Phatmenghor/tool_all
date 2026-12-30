#!/usr/bin/env bash
# Fails if a tracked or staged file is a native executable or compiled class (PE/MZ, ELF, Mach-O, Java class),
# or a file name ends in .exe/.dll/.msi/.class/.jar/.scr. Antivirus on the bank PC flags these. Run before every push.
set -u
cd "$(git rev-parse --show-toplevel)"
bad=0
while IFS= read -r -d '' f; do
  [ -f "$f" ] || continue
  case "$f" in *.exe|*.dll|*.msi|*.class|*.jar|*.scr|*.so|*.dylib) echo "BLOCKED name: $f"; bad=1; continue;; esac
  m=$(head -c4 "$f" | xxd -p)
  case "$m" in
    4d5a*) echo "BLOCKED PE/MZ: $f"; bad=1;;
    7f454c46) echo "BLOCKED ELF: $f"; bad=1;;
    cafebabe|feedface|feedfacf|cffaedfe|cefaedfe) echo "BLOCKED Mach-O/class: $f"; bad=1;;
  esac
done < <(git ls-files -z; git ls-files -z --others --exclude-standard)
[ "$bad" = 0 ] && echo "OK: no executables or compiled classes tracked or untracked-unignored"
exit "$bad"
