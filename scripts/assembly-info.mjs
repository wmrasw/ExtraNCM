// 为 csc 编译的三个原生 exe 生成程序集版本资源（Explorer 文件版本/产品版本）。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function assemblyVersionFrom(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(version || "").trim());
  if (!m) throw new Error("无法生成程序集版本（需要 x.y.z）: " + version);
  return m[1] + "." + m[2] + "." + m[3] + ".0";
}

function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"'); }

export function writeAssemblyInfo(filePath, options = {}) {
  const version = String(options.version || JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version || "").trim();
  const title = options.title || "ExtraNCM";
  const description = options.description || title;
  const lines = [
    "using System.Reflection;",
    "[assembly: AssemblyTitle(\"" + esc(title) + "\")]",
    "[assembly: AssemblyDescription(\"" + esc(description) + "\")]",
    "[assembly: AssemblyProduct(\"ExtraNCM\")]",
    "[assembly: AssemblyCompany(\"wmrasw\")]",
    "[assembly: AssemblyCopyright(\"Copyright (c) 2026 wmrasw\")]",
    "[assembly: AssemblyFileVersion(\"" + assemblyVersionFrom(version) + "\")]",
    "[assembly: AssemblyInformationalVersion(\"" + esc(version) + "\")]",
    "[assembly: AssemblyVersion(\"" + assemblyVersionFrom(version) + "\")]",
    ""
  ];
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, "\uFEFF" + lines.join("\n"), "utf8");
  return filePath;
}
