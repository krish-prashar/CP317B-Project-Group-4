// One command to test the whole project (backend + frontend).
//
//   cd frontend
//   npm run test:all              # both
//   npm run test:all -- backend   # only the backend (pytest)
//   npm run test:all -- frontend  # only the frontend (vitest + build check)
//
// Works on Windows, macOS and Linux. Exits with code 1 if anything fails.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(FRONTEND, "..");
const BACKEND = path.join(ROOT, "Backend");
const isWindows = process.platform === "win32";

const wanted = process.argv.slice(2).map(a => a.toLowerCase());
const runBackend = wanted.length === 0 || wanted.includes("backend");
const runFrontend = wanted.length === 0 || wanted.includes("frontend");

/** Python to use: a project virtual environment if there is one, otherwise python / py / python3. */
function findPython() {
  const exe = isWindows ? path.join("Scripts", "python.exe") : path.join("bin", "python");
  for (const dir of [path.join(BACKEND, "venv"), path.join(BACKEND, ".venv"), path.join(ROOT, "venv"), path.join(ROOT, ".venv")]) {
    const candidate = path.join(dir, exe);
    if (existsSync(candidate)) return { cmd: candidate, label: path.relative(ROOT, candidate) };
  }
  for (const cmd of isWindows ? ["python", "py", "python3"] : ["python3", "python"]) {
    const probe = spawnSync(cmd, ["--version"], { shell: isWindows, encoding: "utf8" });
    if (probe.status === 0) return { cmd, label: cmd };
  }
  return null;
}

function step(title, cmd, args, cwd) {
  console.log(`\n\x1b[1m▶ ${title}\x1b[0m  (${path.relative(ROOT, cwd) || "."})`);
  const started = Date.now();
  // A plain command name ("npm", "python") needs the shell on Windows to find .cmd/.exe files.
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWindows && !path.isAbsolute(cmd) });
  return { title, ok: result.status === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) };
}

const results = [];

if (runBackend) {
  const python = findPython();
  if (!python) {
    console.error("\n✗ Backend: Python was not found. Install Python, or create a venv in the Backend folder.");
    results.push({ title: "Backend tests (pytest)", ok: false, seconds: "0.0" });
  } else {
    // Check pytest is installed before running, to give a clear hint instead of a traceback.
    const hasPytest = spawnSync(python.cmd, ["-c", "import pytest"], { shell: isWindows && !path.isAbsolute(python.cmd) }).status === 0;
    if (!hasPytest) {
      console.error(`\n✗ Backend: pytest is not installed for ${python.label}.`);
      console.error("  Run this once in the Backend folder:  pip install -r requirements.txt -r requirements-dev.txt");
      results.push({ title: "Backend tests (pytest)", ok: false, seconds: "0.0" });
    } else {
      console.log(`\nUsing Python: ${python.label}`);
      results.push(step("Backend tests (pytest)", python.cmd, ["-m", "pytest"], BACKEND));
    }
  }
}

if (runFrontend) {
  if (!existsSync(path.join(FRONTEND, "node_modules"))) {
    console.error("\n✗ Frontend: packages are not installed. Run this once in the frontend folder:  npm install");
    results.push({ title: "Frontend tests (vitest)", ok: false, seconds: "0.0" });
  } else {
    results.push(step("Frontend tests (vitest)", "npm", ["test"], FRONTEND));
    results.push(step("Frontend build check (vite build)", "npm", ["run", "build"], FRONTEND));
  }
}

// summary
console.log("\n\x1b[1m──────── Test summary ────────\x1b[0m");
for (const r of results) {
  console.log(`${r.ok ? "\x1b[32m✔ PASS\x1b[0m" : "\x1b[31m✘ FAIL\x1b[0m"}  ${r.title}  (${r.seconds}s)`);
}
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `\n\x1b[31m${failed} part(s) failed. Scroll up for details.\x1b[0m` : "\n\x1b[32mEverything passed.\x1b[0m");
process.exit(failed ? 1 : 0);
