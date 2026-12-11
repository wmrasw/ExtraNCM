using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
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
                string runtimeFile = Path.Combine(appDir, "runtime", "runtime.json");

                if (args.Contains("--stop"))
                {
                    StopHost(runtimeFile);
                    return;
                }
                if (args.Contains("--takeover-shortcuts"))
                {
                    TakeoverShortcuts(baseDir);
                    return;
                }
                if (args.Contains("--restore-shortcuts"))
                {
                    RestoreShortcuts(baseDir);
                    return;
                }

                string nodeExe = Path.Combine(appDir, "node.exe");
                string mainJs = Path.Combine(appDir, "src", "main.mjs");
                if (!File.Exists(nodeExe)) throw new FileNotFoundException("找不到便携版 node.exe", nodeExe);
                if (!File.Exists(mainJs)) throw new FileNotFoundException("找不到框架入口", mainJs);

                bool managerMode = args.Contains("--manager");
                var hostArgs = args.Where(a => a != "--manager").ToList();
                if (managerMode && !hostArgs.Contains("--no-launch")) hostArgs.Insert(0, "--no-launch");
                string argumentLine = "\"src/main.mjs\"";
                if (hostArgs.Count > 0) argumentLine += " " + string.Join(" ", hostArgs.Select(Quote));
                var nodeInfo = new ProcessStartInfo(nodeExe, argumentLine)
                {
                    WorkingDirectory = appDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(nodeInfo);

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

                if (managerMode)
                {
                    OpenManager(appDir, port, token);
                }
                else
                {
                    // 如果 host 已经由管理器模式启动，这里补一次客户端启动。
                    try { PostJson(port, token, "/api/client/start", "{}"); } catch { }
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("ExtraNCM 启动失败：\n" + ex.Message, "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void OpenManager(string appDir, int port, string token)
        {
            string managerExe = Path.Combine(appDir, "build", "manager-host", "ExtraNCMManager.exe");
            if (!File.Exists(managerExe)) throw new FileNotFoundException("找不到管理器宿主", managerExe);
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
            try { PostJson(port, token, "/api/manager/presence", "{}"); } catch { }
        }

        private static void StopHost(string runtimeFile)
        {
            try
            {
                if (!File.Exists(runtimeFile)) return;
                string text = File.ReadAllText(runtimeFile);
                Match p = Regex.Match(text, "\"pid\"\\s*:\\s*(\\d+)");
                if (!p.Success) return;
                int pid = int.Parse(p.Groups[1].Value);
                using (var proc = Process.GetProcessById(pid))
                {
                    if (!proc.HasExited) proc.Kill();
                }
            }
            catch { }
        }

        private static string ShortcutBackupDir()
        {
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ExtraNCM", "shortcut-backup");
        }

        private static List<string> NetEaseShortcutPaths()
        {
            var paths = new List<string>();
            string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            paths.Add(Path.Combine(desktop, "网易云音乐.lnk"));
            paths.Add(Path.Combine(programs, "网易云音乐.lnk"));
            return paths;
        }

        private static object CreateShell()
        {
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            if (t == null) throw new InvalidOperationException("WScript.Shell 不可用");
            return Activator.CreateInstance(t);
        }

        private static object ShortcutObject(object shell, string path)
        {
            return shell.GetType().InvokeMember("CreateShortcut", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { path });
        }

        private static void SaveShortcut(string path, string target, string workingDir, string arguments)
        {
            object shell = CreateShell();
            object link = ShortcutObject(shell, path);
            Type t = link.GetType();
            t.InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { target });
            t.InvokeMember("WorkingDirectory", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { workingDir });
            t.InvokeMember("Arguments", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { arguments ?? "" });
            t.InvokeMember("Save", System.Reflection.BindingFlags.InvokeMethod, null, link, null);
        }

        private static string ShortcutTarget(string path)
        {
            try
            {
                object shell = CreateShell();
                object link = ShortcutObject(shell, path);
                object value = link.GetType().InvokeMember("TargetPath", System.Reflection.BindingFlags.GetProperty, null, link, null);
                return value == null ? null : value.ToString();
            }
            catch { return null; }
        }

        private static void TakeoverShortcuts(string baseDir)
        {
            string backup = ShortcutBackupDir();
            Directory.CreateDirectory(backup);
            string marker = Path.Combine(backup, "takeover.marker");
            string launcher = Path.Combine(baseDir, "ExtraNCM.exe");
            bool firstTakeover = !File.Exists(marker);
            if (firstTakeover)
            {
                var paths = NetEaseShortcutPaths();
                for (int i = 0; i < paths.Count; i++)
                {
                    if (!File.Exists(paths[i])) continue;
                    string backupName = i == 0 ? "desktop.lnk" : "startmenu.lnk";
                    try { File.Copy(paths[i], Path.Combine(backup, backupName), true); } catch { }
                }
                File.WriteAllText(marker, "1");
            }
            foreach (string path in NetEaseShortcutPaths())
            {
                try
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    SaveShortcut(path, launcher, baseDir, "");
                }
                catch { }
            }
        }

        private static void RestoreShortcuts(string baseDir)
        {
            string backup = ShortcutBackupDir();
            var paths = NetEaseShortcutPaths();
            for (int i = 0; i < paths.Count; i++)
            {
                string source = Path.Combine(backup, i == 0 ? "desktop.lnk" : "startmenu.lnk");
                try
                {
                    if (File.Exists(source))
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(paths[i]));
                        File.Copy(source, paths[i], true);
                    }
                    else if (File.Exists(paths[i]))
                    {
                        string target = ShortcutTarget(paths[i]);
                        string launcher = Path.Combine(baseDir, "ExtraNCM.exe");
                        if (!string.IsNullOrEmpty(target) && string.Equals(target, launcher, StringComparison.OrdinalIgnoreCase))
                            File.Delete(paths[i]);
                    }
                }
                catch { }
            }
            try { if (Directory.Exists(backup)) Directory.Delete(backup, true); } catch { }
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

        private static void PostJson(int port, string token, string path, string body)
        {
            var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + path);
            req.Method = "POST";
            req.ContentType = "application/json";
            req.Headers["x-extrancm-token"] = token;
            byte[] bytes = Encoding.UTF8.GetBytes(body ?? "{}");
            req.ContentLength = bytes.Length;
            using (var stream = req.GetRequestStream()) stream.Write(bytes, 0, bytes.Length);
            using (var res = (HttpWebResponse)req.GetResponse()) { }
        }

        private static string Quote(string value)
        {
            if (value == null) return "\"\"";
            return "\"" + value.Replace("\"", "\\\"") + "\"";
        }
    }
}
