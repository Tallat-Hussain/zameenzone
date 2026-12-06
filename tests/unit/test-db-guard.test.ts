import { describe, it, expect, afterEach } from "vitest";
import { assertSafeTestDatabaseUrl } from "../helpers/test-db";

describe("Test Database Safety Guard", () => {
  const origTestUrl = process.env.DATABASE_URL_TEST;
  const origDbUrl = process.env.DATABASE_URL;
  const origDirectUrl = process.env.DIRECT_URL;

  afterEach(() => {
    process.env.DATABASE_URL_TEST = origTestUrl;
    process.env.DATABASE_URL = origDbUrl;
    process.env.DIRECT_URL = origDirectUrl;
  });

  it("refuses to run when DATABASE_URL_TEST is missing or not a test database", () => {
    process.env.DATABASE_URL_TEST = "";
    expect(() => assertSafeTestDatabaseUrl()).toThrow(/REFUSED TO RUN TESTS/);

    process.env.DATABASE_URL_TEST = "postgresql://postgres@127.0.0.1:5433/zameenzone_prod";
    expect(() => assertSafeTestDatabaseUrl()).toThrow(/REFUSED TO RUN TESTS/);

    process.env.DATABASE_URL_TEST = "file:./dev.db";
    expect(() => assertSafeTestDatabaseUrl()).toThrow(/REFUSED TO RUN TESTS/);
  });

  it("accepts a valid PostgreSQL test database URL", () => {
    process.env.DATABASE_URL_TEST = "postgresql://postgres@127.0.0.1:5433/zameenzone_test?schema=public";
    expect(assertSafeTestDatabaseUrl()).toContain("zameenzone_test");
  });
});
