# Category seed history

The JSON files in `category/` are the data the old startup seeder (`CategorySyncService`) read.
They are **history only**: nothing loads them any more and they are not packaged in the jar.

The category now reaches the database through Flyway migration
`src/main/resources/db/migration/V51__category_data.sql`, which adds each category, tool,
translation, guide section and FAQ only when its code / slug / locale / section key / question is
missing, so running it on a database that already holds the category changes nothing.

To add or change category data, write a new migration (V52, V53, ...) in the same style.

Check what the database holds:

```powershell
bash scripts/db/check-category.sh
```
