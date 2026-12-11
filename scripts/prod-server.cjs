/**
 * Production build and server for offline/PWA testing. The service worker only registers in production.
 *   npm run prod:test              build into .next-prod, then serve on http://localhost:3001
 *   npm run prod:test -- --no-build  serve the existing build
 * It uses its own build folder and port, so a running dev server (.next, port 3000) is untouched.
 */
const { spawn, spawnSync } = require("node:child_process");

const env = { ...process.env, NEXT_DIST_DIR: ".next-prod" };
const port = process.env.PORT || "3001";
const shell = process.platform === "win32";

if (!process.argv.includes("--no-build")) {
  const build = spawnSync("npx", ["next", "build"], { stdio: "inherit", env, shell });
  if (build.status !== 0) process.exit(build.status || 1);
}
const server = spawn("npx", ["next", "start", "-p", port], { stdio: "inherit", env, shell });
server.on("exit", (code) => process.exit(code ?? 0));
