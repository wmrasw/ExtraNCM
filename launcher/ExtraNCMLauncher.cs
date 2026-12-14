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
using Microsoft.Win32;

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
                bool isUpdateSetup = args.Contains("--update-setup");
                string updateBaseArg = null;
                for (int i = 0; i < args.Length - 1; i++) if (args[i] == "--update-base") updateBaseArg = args[i + 1];
                if (!string.IsNullOrEmpty(updateBaseArg)) baseDir = updateBaseArg.TrimEnd(Path.DirectorySeparatorChar);
                if (isUpdateSetup && string.IsNullOrEmpty(updateBaseArg))
                {
                    string setupArg = null;
                    for (int i = 0; i < args.Length - 1; i++) if (args[i] == "--update-setup") setupArg = args[i + 1];
                    if (!string.IsNullOrEmpty(setupArg) && File.Exists(setupArg))
                    {
                        try
                        {
                            string self = Process.GetCurrentProcess().MainModule.FileName;
                            string tempUpdater = Path.Combine(Path.GetTempPath(), "ExtraNCM-updater-" + Guid.NewGuid().ToString("N") + ".exe");
                            File.Copy(self, tempUpdater, true);
                            var updaterInfo = new ProcessStartInfo(tempUpdater, "--update-setup \"" + setupArg + "\" --update-base \"" + baseDir + "\"")
                            {
                                UseShellExecute = false,
                                CreateNoWindow = true,
                                WorkingDirectory = baseDir
                            };
                            Process.Start(updaterInfo);
                            return;
                        }
                        catch { }
                    }
                }
                bool restartManager = args.Contains("--restart-manager");
                string version = ReadCurrentVersion(baseDir);
                string appDir = Path.Combine(baseDir, "app", version);
                string runtimeFile = Path.Combine(appDir, "runtime", "runtime.json");

                if (args.Contains("--stop"))
                {
                    StopHost(runtimeFile);
                    return;
                }
                if (args.Contains("--update-setup"))
                {
                    string setup = null;
                    for (int i = 0; i < args.Length - 1; i++) if (args[i] == "--update-setup") setup = args[i + 1];
                    if (string.IsNullOrEmpty(setup) || !File.Exists(setup))
                    {
                        MessageBox.Show("找不到更新安装包：\n" + (setup ?? ""), "ExtraNCM 更新失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                        return;
                    }
                    string previousVersion = version;
                    StopHost(runtimeFile);
                    StopProcessesUnder(baseDir);
                    Thread.Sleep(2000);
                    string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    string updateLog = Path.Combine(localData, "ExtraNCM", "update-setup.log");
                    try { Directory.CreateDirectory(Path.GetDirectoryName(updateLog)); } catch { }
                    var setupInfo = new ProcessStartInfo(setup, "/SILENT /SUPPRESSMSGBOXES /NORESTART /FORCECLOSEAPPLICATIONS /NOCANCEL /LOG=\"" + updateLog + "\"")
                    {
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        WorkingDirectory = Path.GetDirectoryName(setup) ?? baseDir
                    };
                    int setupExit = -1;
                    using (var proc = Process.Start(setupInfo))
                    {
                        proc.WaitForExit();
                        setupExit = proc.ExitCode;
                    }
                    string nextVersion = ReadCurrentVersion(baseDir);
                    string nextMain = Path.Combine(baseDir, "app", nextVersion, "src", "main.mjs");
                    if (setupExit != 0 || !File.Exists(nextMain))
                    {
                        try { File.WriteAllText(Path.Combine(baseDir, "current.txt"), previousVersion + "\r\n"); } catch { }
                        WriteUpdateError("更新安装器失败（退出码 " + setupExit + "）。\n日志：" + updateLog);
                        MessageBox.Show("更新安装器失败（退出码 " + setupExit + "）。\n\n已尝试恢复旧版本；如仍无法启动，请重新运行 ExtraNCM 安装器。\n\n日志：" + updateLog, "ExtraNCM 更新失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                        try { Process.Start(new ProcessStartInfo(Path.Combine(baseDir, "ExtraNCM.exe"), "--manager --restart-manager") { UseShellExecute = true, WorkingDirectory = baseDir }); } catch { }
                        return;
                    }
                    try { File.Delete(Path.Combine(localData, "ExtraNCM", "update-error.txt")); } catch { }
                    try { Process.Start(new ProcessStartInfo(Path.Combine(baseDir, "ExtraNCM.exe"), "--manager --restart-manager") { UseShellExecute = true, WorkingDirectory = baseDir }); } catch { }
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

                bool firstRunSetup = !File.Exists(ClientPathConfigFile());
                bool managerMode = args.Contains("--manager") || firstRunSetup;
                var hostArgs = args.Where(a => a != "--manager" && a != "--restart-manager").ToList();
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
                int port = 0;
                string token = null;
                bool reuseExistingHost = RuntimeUsable(runtimeFile, out port, out token);
                if (!reuseExistingHost)
                {
                    port = 0;
                    token = null;
                    // 安装/升级会停掉 host，但 runtime.json 可能残留旧端口。
                    // 先清掉死实例的 runtime 文件，避免管理器打开已失效的 URL。
                    try { File.Delete(runtimeFile); } catch { }
                    Process.Start(nodeInfo);
                    for (int i = 0; i < 120; i++)
                    {
                        if (RuntimeUsable(runtimeFile, out port, out token)) break;
                        port = 0;
                        token = null;
                        Thread.Sleep(250);
                    }
                }
                if (port <= 0 || string.IsNullOrEmpty(token))
                {
                    MessageBox.Show("ExtraNCM 启动超时。\n\n请查看 " + runtimeFile + " 或运行 ExtraNCM.exe --no-launch 排查。", "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                if (managerMode)
                {
                    OpenManager(appDir, port, token, restartManager);
                }
                else
                {
                    // 官方快捷方式语义：已运行则恢复/置顶，不重启；未运行才启动并注入。
                    try { PostJson(port, token, "/api/client/activate", "{}"); } catch { }
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("ExtraNCM 启动失败：\n" + ex.Message, "ExtraNCM", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static bool IsWebView2Installed()
        {
            string[] keys = new string[] {
                @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
                @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
            };
            foreach (string key in keys)
            {
                try
                {
                    using (RegistryKey k = Registry.LocalMachine.OpenSubKey(key))
                    {
                        string pv = k == null ? null : k.GetValue("pv") as string;
                        if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                    }
                }
                catch { }
            }
            try
            {
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"))
                {
                    string pv = k == null ? null : k.GetValue("pv") as string;
                    if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                }
            }
            catch { }
            return false;
        }

        private static void OpenManager(string appDir, int port, string token, bool restartManager)
        {
            if (!IsWebView2Installed())
            {
                DialogResult answer = MessageBox.Show(
                    "未检测到 Microsoft Edge WebView2 Runtime。\n\nExtraNCM 管理器需要它才能打开。现在是否打开微软官方下载页面？",
                    "缺少 WebView2 Runtime",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Warning);
                if (answer == DialogResult.Yes)
                {
                    try { Process.Start(new ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703") { UseShellExecute = true }); } catch { }
                }
                return;
            }

            string managerExe = Path.Combine(appDir, "build", "manager-host", "ExtraNCMManager.exe");
            if (!File.Exists(managerExe)) throw new FileNotFoundException("找不到管理器宿主", managerExe);
            string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string managerData = Path.Combine(localData, "ExtraNCM", "webview2");
            Directory.CreateDirectory(managerData);
            string url = "http://127.0.0.1:" + port + "/ui/?token=" + Uri.EscapeDataString(token);
            if (restartManager) StopManagerProcesses(Path.GetDirectoryName(Path.GetDirectoryName(appDir)));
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

        private static void StopManagerProcesses(string appDir)
        {
            foreach (var proc in Process.GetProcessesByName("ExtraNCMManager"))
            {
                try
                {
                    proc.Kill();
                    proc.WaitForExit(3000);
                }
                catch { }
            }
            // WebView2 子进程释放同一个 userDataFolder 需要一点时间。
            Thread.Sleep(2000);
        }

        private static void StopProcessesUnder(string baseDir)
        {
            int self = Process.GetCurrentProcess().Id;
            foreach (var proc in Process.GetProcesses())
            {
                try
                {
                    if (proc.Id == self) continue;
                    string file = proc.MainModule.FileName;
                    if (string.IsNullOrEmpty(file)) continue;
                    if (IsUnderDirectory(file, baseDir))
                    {
                        proc.Kill();
                        proc.WaitForExit(3000);
                    }
                }
                catch { }
            }
        }

        private static bool IsUnderDirectory(string file, string dir)
        {
            try
            {
                if (String.IsNullOrEmpty(file) || String.IsNullOrEmpty(dir)) return false;
                string root = Path.GetFullPath(dir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
                return Path.GetFullPath(file).StartsWith(root, StringComparison.OrdinalIgnoreCase);
            }
            catch { return false; }
        }

        private static void WriteUpdateError(string message)
        {
            try
            {
                string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ExtraNCM");
                Directory.CreateDirectory(dir);
                File.WriteAllText(Path.Combine(dir, "update-error.txt"), message + "\r\n" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
            }
            catch { }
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
                    if (proc.HasExited) return;
                    // runtime.json 的 pid 可能被系统复用；只结束 app/<version>/node.exe。
                    string appRoot = Path.GetDirectoryName(Path.GetDirectoryName(runtimeFile));
                    if (!String.Equals(proc.ProcessName, "node", StringComparison.OrdinalIgnoreCase)) return;
                    if (!IsUnderDirectory(proc.MainModule.FileName, appRoot)) return;
                    proc.Kill();
                }
            }
            catch { }
        }

        private static string LauncherShortcutPath()
        {
            string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            return Path.Combine(desktop, "网易云音乐（ExtraNCM）.lnk");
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

        private static void SaveShortcut(string path, string target, string workingDir, string iconPath)
        {
            object shell = CreateShell();
            object link = ShortcutObject(shell, path);
            Type t = link.GetType();
            t.InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { target });
            t.InvokeMember("WorkingDirectory", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { workingDir });
            t.InvokeMember("Arguments", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { "" });
            if (!string.IsNullOrEmpty(iconPath)) t.InvokeMember("IconLocation", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { iconPath + ",0" });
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

        private static string LocalDataDir()
        {
            string fromEnv = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (!string.IsNullOrEmpty(fromEnv)) return fromEnv;
            return Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        }

        private static string ClientPathConfigFile()
        {
            return Path.Combine(LocalDataDir(), "ExtraNCM", "client-path.txt");
        }

        private static string ReadClientPath()
        {
            try
            {
                string file = ClientPathConfigFile();
                if (File.Exists(file))
                {
                    string value = File.ReadAllText(file).Trim();
                    if (value.Length > 0) return value;
                }
            }
            catch { }
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Netease", "CloudMusic", "cloudmusic.exe");
        }

        private static string ShortcutIcon(string baseDir)
        {
            try
            {
                string client = ReadClientPath();
                if (File.Exists(client)) return client;
            }
            catch { }
            return Path.Combine(baseDir, "ExtraNCM.exe");
        }

        private static void TakeoverShortcuts(string baseDir)
        {
            try
            {
                string path = LauncherShortcutPath();
                string launcher = Path.Combine(baseDir, "ExtraNCM.exe");
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                SaveShortcut(path, launcher, baseDir, ShortcutIcon(baseDir));
            }
            catch { }
        }

        private static void RestoreShortcuts(string baseDir)
        {
            try
            {
                string path = LauncherShortcutPath();
                if (!File.Exists(path)) return;
                string target = ShortcutTarget(path);
                string launcher = Path.Combine(baseDir, "ExtraNCM.exe");
                if (!string.IsNullOrEmpty(target) && string.Equals(target, launcher, StringComparison.OrdinalIgnoreCase))
                    File.Delete(path);
            }
            catch { }
        }

        private static int CompareVersionDirs(string a, string b)
        {
            string[] pa = String.IsNullOrEmpty(a) ? new string[0] : a.TrimStart('v').Split('.');
            string[] pb = String.IsNullOrEmpty(b) ? new string[0] : b.TrimStart('v').Split('.');
            int n = Math.Max(pa.Length, pb.Length);
            for (int i = 0; i < n; i++)
            {
                int x, y;
                if (!int.TryParse(i < pa.Length ? pa[i] : "0", out x)) x = 0;
                if (!int.TryParse(i < pb.Length ? pb[i] : "0", out y)) y = 0;
                if (x != y) return x < y ? -1 : 1;
            }
            return StringComparer.OrdinalIgnoreCase.Compare(a, b);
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
            var candidates = Directory.GetDirectories(appRoot)
                .Select(Path.GetFileName)
                .Where(name =>
                    !string.IsNullOrEmpty(name) &&
                    name[0] >= '0' && name[0] <= '9' &&
                    File.Exists(Path.Combine(appRoot, name, "node.exe")) &&
                    File.Exists(Path.Combine(appRoot, name, "src", "main.mjs")))
                .ToList();
            if (candidates.Count == 0) throw new DirectoryNotFoundException("app 目录为空：" + appRoot);
            candidates.Sort((a, b) => CompareVersionDirs(b, a));
            return candidates[0];
        }

        private static bool HostResponds(int port, string token)
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
                req.Method = "GET";
                req.Timeout = 2000;
                req.ReadWriteTimeout = 2000;
                req.Headers["x-extrancm-token"] = token;
                using (var res = (HttpWebResponse)req.GetResponse())
                {
                    return (int)res.StatusCode == 200;
                }
            }
            catch { return false; }
        }

        private static bool RuntimeUsable(string file, out int port, out string token)
        {
            if (!TryReadRuntime(file, out port, out token)) return false;
            if (!RuntimeProcessAlive(file)) return false;
            return HostResponds(port, token);
        }

        private static bool RuntimeProcessAlive(string file)
        {
            try
            {
                string text = File.ReadAllText(file);
                Match p = Regex.Match(text, "\"pid\"\\s*:\\s*(\\d+)");
                if (!p.Success) return false;
                int pid = int.Parse(p.Groups[1].Value);
                using (Process proc = Process.GetProcessById(pid))
                {
                    return !proc.HasExited;
                }
            }
            catch { return false; }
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
