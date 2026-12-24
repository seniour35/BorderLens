import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, "..");
const repoRoot = join(appDir, "..", "..");

const tscCandidates = [
  join(appDir, "node_modules", "typescript", "bin", "tsc"),
  join(repoRoot, "node_modules", "typescript", "bin", "tsc"),
];

const tscEntry = tscCandidates.find((p) => existsSync(p));
const outDir = mkdtempSync(join(tmpdir(), "borderlens-worm-"));

const tscArgs = [
  "src/utils/wormSeq.test.ts",
  "--noEmit",
  "false",
  "--outDir",
  outDir,
  "--rootDir",
  "src",
  "--module",
  "NodeNext",
  "--moduleResolution",
  "NodeNext",
  "--target",
  "ES2022",
  "--skipLibCheck",
];

try {
  if (tscEntry) {
    execFileSync(process.execPath, [tscEntry, ...tscArgs], {
      cwd: appDir,
      stdio: "inherit",
    });
  } else if (process.platform === "win32") {
    execFileSync(
      process.env.ComSpec || "cmd.exe",
      ["/d", "/s", "/c", "npx", "tsc", ...tscArgs],
      { cwd: appDir, stdio: "inherit" }
    );
  } else {
    execFileSync("npx", ["tsc", ...tscArgs], {
      cwd: appDir,
      stdio: "inherit",
    });
  }

  const builtTest = join(outDir, "utils", "wormSeq.test.js");
  if (!existsSync(builtTest)) {
    throw new Error(`Derlenmiş test bulunamadı: ${builtTest}`);
  }

  execFileSync(process.execPath, [builtTest], {
    cwd: appDir,
    stdio: "inherit",
  });
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
