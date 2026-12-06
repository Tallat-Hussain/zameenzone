-- Enable pg_trgm for fuzzy matching across English, Roman Urdu, and Urdu tokens
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Partial unique indexes that Prisma schema syntax cannot express
CREATE UNIQUE INDEX "UnitReservation_one_active_per_unit"
  ON "UnitReservation" ("unitId")
  WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "UserRole_unique_global_role"
  ON "UserRole" ("userId", "role")
  WHERE "organizationId" IS NULL;

-- Domain check constraints
ALTER TABLE "Refund"
  ADD CONSTRAINT "Refund_amountPaisa_positive" CHECK ("amountPaisa" > 0);

ALTER TABLE "Review"
  ADD CONSTRAINT "Review_rating_range" CHECK ("rating" >= 1 AND "rating" <= 5);

-- Full-text search vector on Listing combining Listing + Property text
ALTER TABLE "Listing"
  ADD COLUMN IF NOT EXISTS "searchVector" tsvector;

CREATE OR REPLACE FUNCTION zameenzone_compute_listing_tsvector(p_listing_id TEXT)
RETURNS tsvector AS $$
DECLARE
  v_vec tsvector;
BEGIN
  SELECT
    setweight(to_tsvector('simple', coalesce(l."title", '') || ' ' || coalesce(l."titleUr", '') || ' ' || coalesce(l."listingCode", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(p."city", '') || ' ' || coalesce(p."locality", '') || ' ' || coalesce(p."phaseName", '') || ' ' || coalesce(p."blockName", '') || ' ' || coalesce(p."province", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(p."subType", '') || ' ' || coalesce(l."purpose", '') || ' ' || coalesce(p."amenitiesJson", '')), 'B') ||
    setweight(to_tsvector('english', coalesce(l."description", '') || ' ' || coalesce(l."descriptionUr", '')), 'C')
  INTO v_vec
  FROM "Listing" l
  JOIN "Property" p ON p."id" = l."propertyId"
  WHERE l."id" = p_listing_id;

  RETURN coalesce(v_vec, ''::tsvector);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION zameenzone_listing_fts_trigger()
RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := zameenzone_compute_listing_tsvector(NEW."id");
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- After insert/update on Listing, compute searchVector cleanly from joined Property
CREATE OR REPLACE FUNCTION zameenzone_listing_after_trigger()
RETURNS trigger AS $$
BEGIN
  UPDATE "Listing"
  SET "searchVector" = zameenzone_compute_listing_tsvector(NEW."id")
  WHERE "id" = NEW."id";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_listing_fts_sync ON "Listing";
CREATE TRIGGER trg_listing_fts_sync
  AFTER INSERT OR UPDATE OF "title", "titleUr", "description", "descriptionUr", "purpose", "propertyId", "listingCode"
  ON "Listing"
  FOR EACH ROW
  EXECUTE FUNCTION zameenzone_listing_after_trigger();

CREATE OR REPLACE FUNCTION zameenzone_property_after_trigger()
RETURNS trigger AS $$
BEGIN
  UPDATE "Listing"
  SET "searchVector" = zameenzone_compute_listing_tsvector("id")
  WHERE "propertyId" = NEW."id";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_property_fts_sync ON "Property";
CREATE TRIGGER trg_property_fts_sync
  AFTER UPDATE OF "city", "locality", "phaseName", "blockName", "province", "subType", "amenitiesJson"
  ON "Property"
  FOR EACH ROW
  EXECUTE FUNCTION zameenzone_property_after_trigger();

-- GIN indexes for full-text search and trigram fuzzy matching
CREATE INDEX "Listing_searchVector_gin" ON "Listing" USING GIN ("searchVector");
CREATE INDEX "Listing_title_trgm_idx" ON "Listing" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Listing_description_trgm_idx" ON "Listing" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "Property_city_trgm_idx" ON "Property" USING GIN ("city" gin_trgm_ops);
CREATE INDEX "Property_locality_trgm_idx" ON "Property" USING GIN ("locality" gin_trgm_ops);
