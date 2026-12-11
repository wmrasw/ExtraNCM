using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace ExtraNCMLauncher
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
                string version = ReadCurrentVersion(baseDir);
                string appDir = Path.Combine(baseDir, "app", version);
                string nodeExe = Path.Combine(appDir, "node.exe");
                string mainJs = Path.Combine(appDir, "src", "main.mjs");
                if (!File.Exists(nodeExe)) throw new FileNotFoundException("找不到便携版 node.exe", nodeExe);
                if (!File.Exists(mainJs)) throw new FileNotFoundException("找不到框架入口", mainJs);

                string argumentLine = "\"src/main.mjs\"";
                if (args != null && args.Length > 0) argumentLine += " " + string.Join(" ", args.Select(Quote));
                var nodeInfo = new ProcessStartInfo(nodeExe, argumentLine)
                {
                    WorkingDirectory = appDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(nodeInfo);

                string runtimeFile = Path.Combine(appDir, "runtime", "runtime.json");
                int port = 0;
                string token = null;
                for (int i = 0; i < 120; i++)
                {
                    if (TryReadRuntime(runtimeFile, out port, out token)) break;
                    Thread.Sleep(250);
                }
                if (port <= 0 || string.IsNullOrEmpty(token))
                {
                    MessageBox.Show("ExtraNCM 启动超时。\n\n请查看 " + runtimeFile + " 或运行 ExtraNCM.exe --no-launch 排查。", "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                string managerExe = Path.Combine(appDir, "build", "manager-host", "ExtraNCMManager.exe");
                if (!File.Exists(managerExe))
                {
                    MessageBox.Show("找不到管理器宿主：" + managerExe, "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }
                string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string managerData = Path.Combine(localData, "ExtraNCM", "webview2");
                Directory.CreateDirectory(managerData);
                string url = "http://127.0.0.1:" + port + "/ui/?token=" + Uri.EscapeDataString(token);
                var managerInfo = new ProcessStartInfo(managerExe, "--url " + Quote(url) + " --data " + Quote(managerData))
                {
                    WorkingDirectory = appDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(managerInfo);
            }
            catch (Exception ex)
            {
                MessageBox.Show("ExtraNCM 启动失败：\n" + ex.Message, "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static string ReadCurrentVersion(string baseDir)
        {
            string current = Path.Combine(baseDir, "current.txt");
            if (File.Exists(current))
            {
                string value = File.ReadAllText(current).Trim();
                if (value.Length > 0 && Directory.Exists(Path.Combine(baseDir, "app", value))) return value;
            }
            string appRoot = Path.Combine(baseDir, "app");
            if (!Directory.Exists(appRoot)) throw new DirectoryNotFoundException("找不到 app 目录：" + appRoot);
            string[] dirs = Directory.GetDirectories(appRoot);
            if (dirs.Length == 0) throw new DirectoryNotFoundException("app 目录为空：" + appRoot);
            return Path.GetFileName(dirs.OrderByDescending(d => d, StringComparer.OrdinalIgnoreCase).First());
        }

        private static bool TryReadRuntime(string file, out int port, out string token)
        {
            port = 0;
            token = null;
            if (!File.Exists(file)) return false;
            try
            {
                string text = File.ReadAllText(file);
                Match p = Regex.Match(text, "\"hostPort\"\\s*:\\s*(\\d+)");
                Match t = Regex.Match(text, "\"token\"\\s*:\\s*\"([^\"]+)\"");
                if (!p.Success || !t.Success) return false;
                port = int.Parse(p.Groups[1].Value);
                token = t.Groups[1].Value;
                return true;
            }
            catch { return false; }
        }

        private static string Quote(string value)
        {
            if (value == null) return "\"\"";
            return "\"" + value.Replace("\"", "\\\"") + "\"";
        }
    }
}
