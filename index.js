const express = require("express");
const archiver = require("archiver");
const { exec } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const app = express();
app.use(express.json());
app.use(express.static(__dirname)); // serves main.html

// Extract package name from an npm link or plain package name
function extractPackageName(input) {
  input = input.trim();
  // e.g. https://www.npmjs.com/package/express -> express
  const match = input.match(/npmjs\.com\/package\/([^\/\s]+)/);
  if (match) return decodeURIComponent(match[1]);
  return input; // assume they typed the package name directly
}

app.post("/download", (req, res) => {
  const pkgName = extractPackageName(req.body.link || "");
  if (!pkgName) {
    return res.status(400).json({ error: "No package name/link given" });
  }

  // Make a fresh temp folder for this request
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "npmdl-"));

  exec(`npm init -y && npm install ${pkgName}`, { cwd: tmpDir }, (err) => {
    if (err) {
      console.error(err);
      fs.rmSync(tmpDir, { recursive: true, force: true });
      return res.status(500).json({ error: "npm install failed. Check the package name/link." });
    }

    const moduleFolder = path.join(tmpDir, "node_modules", pkgName);
    if (!fs.existsSync(moduleFolder)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      return res.status(500).json({ error: "Module folder not found after install." });
    }

    res.attachment(`${pkgName.replace("/", "-")}.zip`);
    const archive = archiver("zip", { zlib: { level: 9 } });

    archive.on("end", () => {
      fs.rmSync(tmpDir, { recursive: true, force: true }); // cleanup
    });

    archive.pipe(res);
    archive.directory(moduleFolder, pkgName);
    archive.finalize();
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
