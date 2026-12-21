-- One record per uploaded image lives in file_assets (all sizes in its variants JSON);
-- file_asset_data only holds the optional base64 text.
ALTER TABLE media_assets RENAME TO file_assets;
ALTER TABLE media_asset_data RENAME TO file_asset_data;

ALTER INDEX IF EXISTS media_assets_pkey RENAME TO file_assets_pkey;
ALTER INDEX IF EXISTS media_assets_path_key RENAME TO file_assets_path_key;
ALTER INDEX IF EXISTS media_asset_data_pkey RENAME TO file_asset_data_pkey;
