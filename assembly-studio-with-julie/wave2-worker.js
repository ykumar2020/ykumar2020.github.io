
const CDN = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
let boot;
async function openPython() {
  try {
    const [library, response, bridge] = await Promise.all([
      import(CDN + "pyodide.mjs"),
      fetch("./wave2-runtime.json"),
      fetch("./wave2_runtime.py"),
    ]);
    if (!response.ok || !bridge.ok) {
      throw new Error(`Runtime files returned HTTP ${response.status} and ${bridge.status}.`);
    }
    const sources = await response.json();
    sources["wave2_runtime.py"] = await bridge.text();
    const python = await library.loadPyodide({ indexURL: CDN });
    python.FS.mkdirTree("/wave2");
    for (const [name, text] of Object.entries(sources)) {
      const path = "/wave2/" + name;
      python.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
      python.FS.writeFile(path, text);
    }
    python.runPython("import sys\nsys.path.insert(0, '/wave2')\nfrom wave2_runtime import dispatch");
    return python;
  } catch (error) {
    const detail = String(error?.message || error).trim().split("\n").pop();
    throw new Error("Could not load the browser emulator. Check the connection to jsDelivr and the site's runtime files, then try again. " + detail);
  }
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

