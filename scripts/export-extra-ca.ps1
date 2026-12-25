# Saves the public root certificate(s) that this PC already trusts for HTTPS inspection (antivirus or
# company proxy), so the Docker frontend build can trust them too. No private key is read or written.
#   powershell -ExecutionPolicy Bypass -File scripts/export-extra-ca.ps1
# Delete the output file to turn this off again.
param([string]$Name = "Kaspersky Endpoint Security Personal Certification Authority")

$certs = Get-ChildItem Cert:\LocalMachine\Root, Cert:\CurrentUser\Root |
  Where-Object { $_.Subject -like "*$Name*" } |
  Sort-Object Thumbprint -Unique
if (-not $certs) { Write-Error "No trusted root certificate matches '$Name'."; exit 1 }

$pem = ($certs | ForEach-Object {
    "-----BEGIN CERTIFICATE-----`n" +
    [Convert]::ToBase64String($_.RawData, "InsertLineBreaks").Replace("`r", "") +
    "`n-----END CERTIFICATE-----`n"
  }) -join ""
$out = Join-Path $HOME ".tool_all_extra_ca.pem"
[IO.File]::WriteAllText($out, $pem)
foreach ($c in $certs) { "saved $($c.Subject) (expires $($c.NotAfter.ToString('yyyy-MM-dd')))" }
"file: $out"
