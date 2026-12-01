$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Compose = @("-f", "$Root\docker-compose.yml", "-f", "$Root\docker-compose.windows.yml")

Write-Host "Generating SQL seed files from catalog/*.json..."
python "$Root\scripts\generate_seed_sql.py"

$SeedFiles = @(
    "$Root\database\seeds\001_seed_categories.sql",
    "$Root\database\seeds\002_seed_tools.sql",
    "$Root\database\seeds\003_seed_plans_settings.sql",
    "$Root\database\seeds\004_seed_faqs.sql"
)

foreach ($file in $SeedFiles) {
    if (Test-Path $file) {
        Write-Host "Applying $(Split-Path -Leaf $file)..."
        Get-Content -Raw -Encoding UTF8 $file | docker compose @Compose exec -T postgres psql -U shadowtools -d shadowtools -v ON_ERROR_STOP=1
    }
}

Write-Host "Database seed complete."
