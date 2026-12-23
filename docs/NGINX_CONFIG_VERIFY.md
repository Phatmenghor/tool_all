# Nginx generator verification (`nginx -t`)

Run: 2026-12-23T10:49:07.524Z - versions 1.18, 1.24, 1.26, 1.28 - 80 configs checked, 0 failed.

Each generator is run with its default options, an advanced variant (every switch on, except third-party modules), each example preset and (where offered) the full nginx.conf output; the result is tested with `nginx -t` in a throw-away `nginx:<version>` container with stub certificates, htpasswd file and host names.

All configurations passed.
