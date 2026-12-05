import fs from "fs";
import path from "path";

const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
const lockPath = path.resolve("package-lock.json");
const lock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : { packages: {} };

const components = [];
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
for (const [name, version] of Object.entries(deps)) {
  const locked = lock.packages?.[`node_modules/${name}`]?.version || String(version).replace(/^[\^~]/, "");
  components.push({
    type: "library",
    name,
    version: locked,
    purl: `pkg:npm/${encodeURIComponent(name)}@${locked}`,
  });
}

const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  serialNumber: `urn:uuid:${crypto.randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: "application",
      name: pkg.name,
      version: pkg.version,
    },
  },
  components,
};

fs.mkdirSync(path.resolve("docs"), { recursive: true });
fs.writeFileSync(path.resolve("docs/sbom.cdx.json"), JSON.stringify(sbom, null, 2));
console.log(`Generated CycloneDX 1.5 SBOM with ${components.length} top-level components at docs/sbom.cdx.json`);
