-- The ticket price of a place as OpenStreetMap writes it (US-S11-01, #202): the text of the `charge` tag, for example
-- "5 EUR" or "3 EUR;1.5 EUR @ students". A new nullable column, nothing is deleted and no behaviour changes: no place
-- has a value until `npm run backfill:osm-charge` (places already in the database) or a new import sets it.
ALTER TABLE "Place" ADD COLUMN "osmCharge" TEXT;
