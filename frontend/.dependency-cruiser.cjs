// Which layer of src/ may import which (pnpm boundaries, in pnpm check).
// data: the network, its rules and the reads; it shows nothing.
// components: parts that show things; they may use data's words and types.
// screens: what puts data and components together.
// lib: helpers that know nothing of the rest. test: helpers for tests only.
// Tests and stories may cross layers: checking that two layers agree is their job.
const TEST_CODE = ["\\.test\\.tsx?$", "\\.stories\\.tsx$", "^src/test/"]

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "data-is-below-screens",
      comment:
        "src/data imports no screen or component. Move what both need (a type, a rule) into src/data and import it from there.",
      severity: "error",
      from: { path: "^src/data/", pathNot: TEST_CODE },
      to: { path: "^src/(screens|components)/" },
    },
    {
      name: "components-are-below-screens",
      comment:
        "src/components imports no screen. Pass what the part needs as a prop, or move it into src/data.",
      severity: "error",
      from: { path: "^src/components/", pathNot: TEST_CODE },
      to: { path: "^src/screens/" },
    },
    {
      name: "lib-knows-nothing-of-ours",
      comment:
        "src/lib imports nothing else from src/. Keep a helper there only if it is that general.",
      severity: "error",
      from: { path: "^src/lib/", pathNot: TEST_CODE },
      to: { path: "^src/(data|components|screens|test)/" },
    },
    {
      name: "no-test-code-in-the-app",
      comment:
        "The app imports no test, story or src/test helper. Move what the app needs out of the test code.",
      severity: "error",
      from: { path: "^src/", pathNot: TEST_CODE },
      to: { path: TEST_CODE },
    },
    {
      name: "no-circular",
      comment:
        "Two modules import each other at run time, through others or directly. Move what both need into a third module they both import. (A cycle closed by an `import type` is erased and allowed.)",
      severity: "error",
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.app.json" },
    exclude: { path: "\\.d\\.ts$" },
  },
}
