# Catalog seed history

The JSON files in `catalog/` are the data the old startup seeder (`CatalogSyncService`) read.
They are **history only**: nothing loads them any more and they are not packaged in the jar.

The catalog now reaches the database through Flyway migration
`src/main/resources/db/migration/V51__catalog_data.sql`, which adds each category, tool,
translation, guide section and FAQ only when its code / slug / locale / section key / question is
missing, so running it on a database that already holds the catalog changes nothing.

To add or change catalog data, write a new migration (V52, V53, ...) in the same style.

Check what the database holds:

```powershell
bash scripts/db/check-catalog.sh
```
