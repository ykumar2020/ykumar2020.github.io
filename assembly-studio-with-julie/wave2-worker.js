
const CDN = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
let boot;
async function openPython() {
  const [library, response] = await Promise.all([
    import(CDN + "pyodide.mjs"),
    fetch("./wave2-runtime.json"),
  ]);
  if (!response.ok) throw new Error("The emulator source failed to load.");
  const sources = await response.json();
  const python = await library.loadPyodide({ indexURL: CDN });
  python.FS.mkdirTree("/wave2");
  for (const [name, text] of Object.entries(sources)) {
    const path = "/wave2/" + name;
    python.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
    python.FS.writeFile(path, text);
  }
  python.runPython("import sys\nsys.path.insert(0, '/wave2')\nfrom wave2_runtime import dispatch");
  return python;
}
self.onmessage = async ({ data: request }) => {
  try {
    boot ??= openPython().catch((error) => { boot = undefined; throw error; });
    const python = await boot;
    python.globals.set("_wave2_request", JSON.stringify(request));
    const result = JSON.parse(python.runPython("dispatch(_wave2_request)"));
    self.postMessage({ id: request.id, ok: true, result });
  } catch (error) {
    const report = error?.message || String(error);
    const human = report.trim().split("\n").pop();
    self.postMessage({ id: request.id, ok: false, error: human });
  }
};

