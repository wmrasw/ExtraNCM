// Windows Application Loopback Audio Capture（进程树 loopback）。
// 参考 Microsoft ApplicationLoopback 示例：ActivateAudioInterfaceAsync + AUDIOCLIENT_ACTIVATION_PARAMS，
// 最低支持 Windows 10 build 20348（Windows 11 / Server 2022+）。
// 仅负责采集会话与进程树解析；FFT 计算仍由 ExtraNCMHelper.AudioFftCapture 完成。
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

namespace ExtraNCMHelper
{
    [ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IActivateAudioInterfaceCompletionHandler
    {
        [PreserveSig]
        int ActivateCompleted(IActivateAudioInterfaceAsyncOperation activateOperation);
    }

    // ActivateAudioInterfaceAsync 要求完成回调实现 IAgileObject，否则返回 E_ILLEGAL_METHOD_CALL (0x8000000E)。
    [ComImport, Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IAgileObject
    {
    }

    [ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IActivateAudioInterfaceAsyncOperation
    {
        [PreserveSig]
        int GetActivateResult(out int activateResult, [MarshalAs(UnmanagedType.IUnknown)] out object activatedInterface);
    }

    [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioClient
    {
        [PreserveSig]
        int Initialize(int ShareMode, uint StreamFlags, long hnsBufferDuration, long hnsPeriodicity, [In] ref WAVEFORMATEX pFormat, IntPtr AudioSessionGuid);
        [PreserveSig]
        int GetBufferSize(out uint pNumBufferFrames);
        [PreserveSig]
        int GetStreamLatency(out long phnsLatency);
        [PreserveSig]
        int GetCurrentPadding(out uint pNumPaddingFrames);
        [PreserveSig]
        int IsFormatSupported(int ShareMode, [In] ref WAVEFORMATEX pFormat, out IntPtr ppClosestMatch);
        [PreserveSig]
        int GetMixFormat(out IntPtr ppDeviceFormat);
        [PreserveSig]
        int GetDevicePeriod(out long phnsDefaultDevicePeriod, out long phnsMinimumDevicePeriod);
        [PreserveSig]
        int Start();
        [PreserveSig]
        int Stop();
        [PreserveSig]
        int Reset();
        [PreserveSig]
        int SetEventHandle(IntPtr eventHandle);
        [PreserveSig]
        int GetService(ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
    }

    [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioCaptureClient
    {
        [PreserveSig]
        int GetBuffer(out IntPtr ppData, out uint pNumFramesToRead, out uint pdwFlags, out ulong pu64DevicePosition, out ulong pu64QPCPosition);
        [PreserveSig]
        int ReleaseBuffer(uint NumFramesRead);
        [PreserveSig]
        int GetNextPacketSize(out uint pNumFramesInNextPacket);
    }

    [StructLayout(LayoutKind.Sequential, Pack = 1)]
    internal struct WAVEFORMATEX
    {
        public ushort wFormatTag;
        public ushort nChannels;
        public uint nSamplesPerSec;
        public uint nAvgBytesPerSec;
        public ushort nBlockAlign;
        public ushort wBitsPerSample;
        public ushort cbSize;
    }

    // AUDIOCLIENT_ACTIVATION_PARAMS（x64，12 字节）：ActivationType + union { ProcessLoopbackParams }。
    [StructLayout(LayoutKind.Sequential)]
    internal struct AUDIOCLIENT_ACTIVATION_PARAMS
    {
        public int ActivationType;
        public uint TargetProcessId;
        public int ProcessLoopbackMode;
    }

    // PROPVARIANT 在 x64 上为 24 字节：vt/reserved(8) + cbSize(4)+padding(4)+pBlobData(8)。
    [StructLayout(LayoutKind.Explicit, Size = 24)]
    internal struct PROPVARIANT
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public uint blobSize;
        [FieldOffset(16)] public IntPtr blobData;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    internal struct PROCESSENTRY32W
    {
        public uint dwSize;
        public uint cntUsage;
        public uint th32ProcessID;
        public IntPtr th32DefaultHeapID;
        public uint th32ModuleID;
        public uint cntThreads;
        public uint th32ParentProcessID;
        public int pcPriClassBase;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string szExeFile;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    internal struct RTL_OSVERSIONINFOW
    {
        public uint dwOSVersionInfoSize;
        public uint dwMajorVersion;
        public uint dwMinorVersion;
        public uint dwBuildNumber;
        public uint dwPlatformId;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
        public string szCSDVersion;
    }

    internal static class ProcessLoopbackNative
    {
        public const string VirtualAudioDeviceProcessLoopback = "VAD\\Process_Loopback";
        public const int MinBuild = 20348;
        public const ushort WaveFormatPcm = 1;
        public const ushort BitsPerSample = 16;
        public const ushort Channels = 2;
        public const uint SampleRate = 44100;
        public const uint AUDCLNT_STREAMFLAGS_LOOPBACK = 0x00020000;
        public const uint AUDCLNT_STREAMFLAGS_EVENTCALLBACK = 0x00040000;
        public const uint AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM = 0x80000000;
        public const uint AUDCLNT_BUFFERFLAGS_SILENT = 0x00000002;
        public const int AUDCLNT_SHAREMODE_SHARED = 0;
        public const ushort VT_BLOB = 65;
        public const int AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK = 1;
        public const int PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE = 0;
        public const uint WAIT_OBJECT_0 = 0;
        public const uint WAIT_TIMEOUT = 0x102;
        public const int COINIT_MULTITHREADED = 0x0;
        public const uint TH32CS_SNAPPROCESS = 0x00000002;

        public static readonly Guid IID_IAudioClient = new Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2");
        public static readonly Guid IID_IAudioCaptureClient = new Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317");

        [DllImport("Mmdevapi.dll", ExactSpelling = true, CharSet = CharSet.Unicode, PreserveSig = true)]
        public static extern int ActivateAudioInterfaceAsync(
            [MarshalAs(UnmanagedType.LPWStr)] string deviceInterfacePath,
            ref Guid riid,
            ref PROPVARIANT activationParams,
            IActivateAudioInterfaceCompletionHandler completionHandler,
            out IActivateAudioInterfaceAsyncOperation activationOperation);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern IntPtr CreateEvent(IntPtr lpEventAttributes, bool bManualReset, bool bInitialState, string lpName);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool SetEvent(IntPtr hEvent);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CloseHandle(IntPtr hObject);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern uint WaitForMultipleObjects(uint nCount, IntPtr[] lpHandles, bool bWaitAll, uint dwMilliseconds);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern IntPtr CreateToolhelp32Snapshot(uint dwFlags, uint th32ProcessID);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "Process32FirstW")]
        public static extern bool Process32First(IntPtr hSnapshot, ref PROCESSENTRY32W lppe);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "Process32NextW")]
        public static extern bool Process32Next(IntPtr hSnapshot, ref PROCESSENTRY32W lppe);

        [DllImport("ntdll.dll")]
        public static extern int RtlGetVersion(ref RTL_OSVERSIONINFOW lpVersionInformation);

        [DllImport("ole32.dll")]
        public static extern int CoInitializeEx(IntPtr pvReserved, uint dwCoInit);

        [DllImport("ole32.dll")]
        public static extern void CoUninitialize();
    }

    // 传给 ActivateAudioInterfaceAsync 的完成回调；类必须是 public + ComVisible 才能生成 COM CCW。
    [ComVisible(true)]
    [ClassInterface(ClassInterfaceType.None)]
    public sealed class ProcessLoopbackActivationHandler : IActivateAudioInterfaceCompletionHandler, IAgileObject
    {
        private readonly ManualResetEventSlim completed = new ManualResetEventSlim(false);
        private volatile object audioClientObject;
        private volatile string errorText;

        public int ActivateCompleted(IActivateAudioInterfaceAsyncOperation operation)
        {
            try
            {
                if (operation == null) { errorText = "activation operation is null"; return 0; }
                int activateHr = 0;
                object activated = null;
                int hr = operation.GetActivateResult(out activateHr, out activated);
                if (hr != 0) errorText = "GetActivateResult hr=0x" + hr.ToString("X8");
                else if (activateHr != 0) errorText = "activation hr=0x" + activateHr.ToString("X8");
                else if (activated == null) errorText = "activation returned null audio client";
                else audioClientObject = activated;
            }
            catch (Exception ex)
            {
                errorText = "activation callback exception: " + ex.Message;
            }
            finally
            {
                try { completed.Set(); } catch { }
            }
            return 0;
        }

        public bool Wait(int timeoutMs) { return completed.Wait(timeoutMs); }
        public object AudioClientObject { get { return audioClientObject; } }
        public string ErrorText { get { return errorText; } }
    }

    // 进程树 loopback 采集会话：独立 MTA 线程负责激活/初始化/事件循环，采集数据通过 PCM16 回调送出。
    internal sealed class ProcessLoopbackSession : IDisposable
    {
        public delegate void Pcm16Handler(IntPtr data, int frames, int flags);

        private readonly int processId;
        private readonly Pcm16Handler dataHandler;
        private readonly Action stoppedHandler;
        private readonly Thread thread;
        private readonly ManualResetEventSlim initDone = new ManualResetEventSlim(false);
        private readonly ManualResetEventSlim startSignal = new ManualResetEventSlim(false);
        private readonly ManualResetEventSlim startDone = new ManualResetEventSlim(false);
        private readonly object sync = new object();
        private volatile bool stopRequested;
        private volatile string initError;
        private volatile string startError;
        private volatile int initState;
        private volatile int startState;
        private int disposed;
        private IntPtr stopEventHandle = IntPtr.Zero;

        private ProcessLoopbackSession(int processId, Pcm16Handler dataHandler, Action stoppedHandler)
        {
            this.processId = processId;
            this.dataHandler = dataHandler;
            this.stoppedHandler = stoppedHandler;
            thread = new Thread(Run);
            thread.IsBackground = true;
            thread.Name = "ExtraNCMProcessLoopback";
            try { thread.SetApartmentState(ApartmentState.MTA); } catch { }
        }

        public static bool TryCreate(int processId, Pcm16Handler dataHandler, Action stoppedHandler, out ProcessLoopbackSession session, out string error)
        {
            session = null;
            error = null;
            if (processId <= 0) { error = "invalid process id"; return false; }
            ProcessLoopbackSession created = null;
            try
            {
                created = new ProcessLoopbackSession(processId, dataHandler, stoppedHandler);
                created.thread.Start();
            }
            catch (Exception ex)
            {
                error = "capture thread start failed: " + ex.Message;
                if (created != null) { try { created.Dispose(); } catch { } }
                return false;
            }
            if (!created.initDone.Wait(5000))
            {
                error = "activation timeout";
                try { created.Dispose(); } catch { }
                return false;
            }
            if (created.initState != 1)
            {
                error = String.IsNullOrEmpty(created.initError) ? "process loopback init failed" : created.initError;
                try { created.Dispose(); } catch { }
                return false;
            }
            session = created;
            return true;
        }

        public bool Start(out string error)
        {
            error = null;
            if (disposed != 0) { error = "capture session disposed"; return false; }
            startSignal.Set();
            if (!startDone.Wait(5000)) { error = "capture start timeout"; return false; }
            if (startState != 1)
            {
                error = String.IsNullOrEmpty(startError) ? "capture start failed" : startError;
                return false;
            }
            return true;
        }

        public void Dispose()
        {
            if (Interlocked.Exchange(ref disposed, 1) != 0) return;
            stopRequested = true;
            try { startSignal.Set(); } catch { }
            lock (sync)
            {
                if (stopEventHandle != IntPtr.Zero)
                {
                    try { ProcessLoopbackNative.SetEvent(stopEventHandle); } catch { }
                }
            }
            try { if (thread.IsAlive) thread.Join(2500); } catch { }
        }

        private void Run()
        {
            IAudioClient audioClient = null;
            IAudioCaptureClient captureClient = null;
            object audioClientObject = null;
            IntPtr sampleEvent = IntPtr.Zero;
            IntPtr stopEvent = IntPtr.Zero;
            bool started = false;
            int coInitHr = -1;
            bool comInitialized = false;
            try
            {
                try
                {
                    coInitHr = ProcessLoopbackNative.CoInitializeEx(IntPtr.Zero, ProcessLoopbackNative.COINIT_MULTITHREADED);
                    comInitialized = coInitHr == 0 || coInitHr == 1;
                }
                catch { }
                string err;
                if (!ActivateAndInitialize(out audioClientObject, out audioClient, out captureClient, out err))
                {
                    initError = err;
                    initState = 2;
                    return;
                }
                sampleEvent = ProcessLoopbackNative.CreateEvent(IntPtr.Zero, false, false, null);
                stopEvent = ProcessLoopbackNative.CreateEvent(IntPtr.Zero, false, false, null);
                if (sampleEvent == IntPtr.Zero || stopEvent == IntPtr.Zero)
                {
                    initError = "failed to create audio capture events";
                    initState = 2;
                    return;
                }
                lock (sync) { stopEventHandle = stopEvent; }
                int hr = audioClient.SetEventHandle(sampleEvent);
                if (hr != 0)
                {
                    initError = "SetEventHandle hr=0x" + hr.ToString("X8");
                    initState = 2;
                    return;
                }
                initState = 1;
                initDone.Set();

                if (stopRequested) { startError = "capture cancelled"; startState = 2; return; }
                if (!startSignal.Wait(10000)) { startError = "capture start signal timeout"; startState = 2; return; }
                if (stopRequested) { startError = "capture cancelled"; startState = 2; return; }
                hr = audioClient.Start();
                if (hr != 0) { startError = "IAudioClient.Start hr=0x" + hr.ToString("X8"); startState = 2; return; }
                started = true;
                startState = 1;
                startDone.Set();

                IntPtr[] handles = new IntPtr[] { sampleEvent, stopEvent };
                while (!stopRequested)
                {
                    uint wr = ProcessLoopbackNative.WaitForMultipleObjects(2, handles, false, 200);
                    if (wr == ProcessLoopbackNative.WAIT_OBJECT_0 + 1) break;
                    if (wr == ProcessLoopbackNative.WAIT_OBJECT_0 || wr == ProcessLoopbackNative.WAIT_TIMEOUT) Drain(captureClient);
                    else break;
                }
            }
            catch (Exception ex)
            {
                if (initState == 0) { initError = "process loopback exception: " + ex.Message; initState = 2; }
                else if (startState == 0) { startError = "capture exception: " + ex.Message; startState = 2; }
            }
            finally
            {
                if (initState == 0) { initState = 2; if (String.IsNullOrEmpty(initError)) initError = "process loopback init failed"; }
                if (startState == 0) { startState = 2; if (String.IsNullOrEmpty(startError)) startError = "process loopback start failed"; }
                try { initDone.Set(); } catch { }
                try { startDone.Set(); } catch { }
                if (started) { try { audioClient.Stop(); } catch { } }
                try { if (captureClient != null) Marshal.ReleaseComObject(captureClient); } catch { }
                try { if (audioClientObject != null) Marshal.ReleaseComObject(audioClientObject); } catch { }
                lock (sync)
                {
                    stopEventHandle = IntPtr.Zero;
                    if (sampleEvent != IntPtr.Zero) { try { ProcessLoopbackNative.CloseHandle(sampleEvent); } catch { } sampleEvent = IntPtr.Zero; }
                    if (stopEvent != IntPtr.Zero) { try { ProcessLoopbackNative.CloseHandle(stopEvent); } catch { } stopEvent = IntPtr.Zero; }
                }
                if (comInitialized) { try { ProcessLoopbackNative.CoUninitialize(); } catch { } }
                if (stoppedHandler != null) { try { stoppedHandler(); } catch { } }
            }
        }

        private bool ActivateAndInitialize(out object audioClientObject, out IAudioClient audioClient, out IAudioCaptureClient captureClient, out string error)
        {
            audioClientObject = null;
            audioClient = null;
            captureClient = null;
            error = null;
            IntPtr paramsPtr = IntPtr.Zero;
            IActivateAudioInterfaceAsyncOperation operation = null;
            try
            {
                paramsPtr = Marshal.AllocHGlobal(12);
                AUDIOCLIENT_ACTIVATION_PARAMS ap = new AUDIOCLIENT_ACTIVATION_PARAMS();
                ap.ActivationType = ProcessLoopbackNative.AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
                ap.TargetProcessId = (uint)processId;
                ap.ProcessLoopbackMode = ProcessLoopbackNative.PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
                Marshal.StructureToPtr(ap, paramsPtr, false);
                PROPVARIANT pv = new PROPVARIANT();
                pv.vt = ProcessLoopbackNative.VT_BLOB;
                pv.blobSize = 12;
                pv.blobData = paramsPtr;
                Guid iid = ProcessLoopbackNative.IID_IAudioClient;
                ProcessLoopbackActivationHandler handler = new ProcessLoopbackActivationHandler();
                int hr = ProcessLoopbackNative.ActivateAudioInterfaceAsync(
                    ProcessLoopbackNative.VirtualAudioDeviceProcessLoopback, ref iid, ref pv, handler, out operation);
                if (hr != 0)
                {
                    error = "ActivateAudioInterfaceAsync hr=0x" + hr.ToString("X8");
                    return false;
                }
                bool completed = handler.Wait(4000);
                if (!completed)
                {
                    error = "activation timeout";
                    // 回调可能迟到：保留 handler/operation/参数内存，避免释放后回调访问野指针。
                    lock (lateCallbackKeepAlive)
                    {
                        lateCallbackKeepAlive.Add(handler);
                        if (operation != null) lateCallbackKeepAlive.Add(operation);
                    }
                    operation = null;
                    paramsPtr = IntPtr.Zero;
                    return false;
                }
                GC.KeepAlive(handler);
                if (!String.IsNullOrEmpty(handler.ErrorText)) { error = handler.ErrorText; return false; }
                audioClientObject = handler.AudioClientObject;
                audioClient = audioClientObject as IAudioClient;
                if (audioClient == null) { error = "activation did not return IAudioClient"; return false; }
                WAVEFORMATEX fmt = new WAVEFORMATEX();
                fmt.wFormatTag = ProcessLoopbackNative.WaveFormatPcm;
                fmt.nChannels = ProcessLoopbackNative.Channels;
                fmt.nSamplesPerSec = ProcessLoopbackNative.SampleRate;
                fmt.wBitsPerSample = ProcessLoopbackNative.BitsPerSample;
                fmt.nBlockAlign = (ushort)(fmt.nChannels * fmt.wBitsPerSample / 8);
                fmt.nAvgBytesPerSec = fmt.nSamplesPerSec * fmt.nBlockAlign;
                fmt.cbSize = 0;
                hr = audioClient.Initialize(
                    ProcessLoopbackNative.AUDCLNT_SHAREMODE_SHARED,
                    ProcessLoopbackNative.AUDCLNT_STREAMFLAGS_LOOPBACK | ProcessLoopbackNative.AUDCLNT_STREAMFLAGS_EVENTCALLBACK | ProcessLoopbackNative.AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
                    0, 0, ref fmt, IntPtr.Zero);
                if (hr != 0) { error = "IAudioClient.Initialize hr=0x" + hr.ToString("X8"); return false; }
                Guid capIid = ProcessLoopbackNative.IID_IAudioCaptureClient;
                object capObj = null;
                hr = audioClient.GetService(ref capIid, out capObj);
                if (hr != 0 || capObj == null) { error = "IAudioClient.GetService hr=0x" + hr.ToString("X8"); return false; }
                captureClient = capObj as IAudioCaptureClient;
                if (captureClient == null) { error = "GetService did not return IAudioCaptureClient"; return false; }
                return true;
            }
            catch (Exception ex)
            {
                error = "process loopback exception: " + ex.Message;
                return false;
            }
            finally
            {
                try { if (operation != null) Marshal.ReleaseComObject(operation); } catch { }
                if (paramsPtr != IntPtr.Zero) { try { Marshal.FreeHGlobal(paramsPtr); } catch { } }
            }
        }

        private static readonly List<object> lateCallbackKeepAlive = new List<object>();

        private void Drain(IAudioCaptureClient captureClient)
        {
            if (captureClient == null) return;
            for (int guard = 0; guard < 512; guard++)
            {
                uint packetFrames = 0;
                int hr = captureClient.GetNextPacketSize(out packetFrames);
                if (hr != 0 || packetFrames == 0) break;
                IntPtr data = IntPtr.Zero;
                uint frames = 0;
                uint flags = 0;
                ulong devPos = 0;
                ulong qpcPos = 0;
                hr = captureClient.GetBuffer(out data, out frames, out flags, out devPos, out qpcPos);
                if (hr != 0) break;
                try
                {
                    if (frames > 0 && dataHandler != null)
                    {
                        try { dataHandler(data, (int)frames, (int)flags); } catch { }
                    }
                }
                finally
                {
                    try { captureClient.ReleaseBuffer(frames); } catch { }
                }
            }
        }
    }

    internal static class ProcessLoopbackCapture
    {
        public const int MinBuild = 20348;
        public const string SourceNetease = "netease";
        public const string SourceSystem = "system";

        // source 缺省/未知按 system 处理；仅显式 'netease' 尝试进程树 loopback。
        public static string RequestedSource(Dictionary<string, object> p)
        {
            string raw = "";
            if (p != null && p.ContainsKey("source") && p["source"] != null)
            {
                try { raw = Convert.ToString(p["source"]) ?? ""; } catch { raw = ""; }
            }
            raw = raw.Trim().ToLowerInvariant();
            return raw == SourceNetease ? SourceNetease : SourceSystem;
        }

        public static int GetWindowsBuild()
        {
            try
            {
                RTL_OSVERSIONINFOW v = new RTL_OSVERSIONINFOW();
                v.dwOSVersionInfoSize = (uint)Marshal.SizeOf(typeof(RTL_OSVERSIONINFOW));
                int status = ProcessLoopbackNative.RtlGetVersion(ref v);
                if (status == 0 && v.dwBuildNumber > 0) return (int)v.dwBuildNumber;
            }
            catch { }
            try
            {
                Version ov = Environment.OSVersion.Version;
                if (ov != null && ov.Major >= 10) return ov.Build;
            }
            catch { }
            return 0;
        }

        public static List<int> ReadPids(Dictionary<string, object> p)
        {
            List<int> list = new List<int>();
            if (p == null) return list;
            AddPidValues(list, p.ContainsKey("pids") ? p["pids"] : null);
            AddPidValues(list, p.ContainsKey("pid") ? p["pid"] : null);
            if (list.Count > 64) list = list.GetRange(0, 64);
            return list;
        }

        private static void AddPidValues(List<int> list, object raw)
        {
            if (raw == null) return;
            string s = raw as string;
            if (s != null)
            {
                string[] parts = s.Split(new char[] { ',', ';', ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                foreach (string part in parts) AddPid(list, part);
                return;
            }
            IEnumerable en = raw as IEnumerable;
            if (en != null)
            {
                foreach (object item in en) AddPid(list, item);
                return;
            }
            AddPid(list, raw);
        }

        private static void AddPid(List<int> list, object raw)
        {
            if (raw == null) return;
            int pid;
            try { pid = Convert.ToInt32(raw); } catch { return; }
            if (pid > 0 && !list.Contains(pid)) list.Add(pid);
        }

        // 通过 Toolhelp32 父进程快照从宿主传入的 cloudmusic PID 列表里选出进程树根。
        // 任何回退路径只接受可验证存活或完整快照命中的候选，避免把不存在或已退出的 PID 当作捕获目标。
        public static bool ResolveRootPid(List<int> pids, out int rootPid, out string error)
        {
            rootPid = 0;
            error = null;
            List<int> candidates = new List<int>();
            if (pids != null)
            {
                foreach (int pid in pids) { if (pid > 0 && !candidates.Contains(pid)) candidates.Add(pid); }
            }
            if (candidates.Count == 0) { error = "no client pids"; return false; }
            Dictionary<int, int> parents = ReadProcessParents();
            bool snapshotComplete = parents != null && parents.Count >= 32;
            List<int> liveCandidates = new List<int>();
            foreach (int pid in candidates)
            {
                DateTime ignoredStart;
                if (TryGetProcessStartTime(pid, out ignoredStart)) liveCandidates.Add(pid);
            }
            List<int> valid = new List<int>();
            if (snapshotComplete)
            {
                foreach (int pid in candidates)
                {
                    if (parents.ContainsKey(pid) && IsProcessRunning(pid)) valid.Add(pid);
                }
            }
            if (valid.Count == 0)
            {
                // 极少数受限上下文（沙箱/AppContainer）下 Toolhelp 只能看到少量进程，或完整快照未命中候选：
                // 只从已验证存活（GetProcessById + StartTime 可读）的候选里选启动时间最早者，不做未验证回退。
                if (liveCandidates.Count == 0) { error = "client pids not running"; return false; }
                rootPid = PickFallbackRoot(liveCandidates);
                if (rootPid <= 0) { error = "client pids not running"; return false; }
                return true;
            }
            int bestPid = valid[0];
            int bestDescendants = -1;
            int bestDepth = int.MaxValue;
            foreach (int candidate in valid)
            {
                int descendants = 0;
                foreach (int other in valid)
                {
                    if (other != candidate && IsAncestor(parents, candidate, other)) descendants++;
                }
                int depth = DepthOf(parents, candidate);
                if (descendants > bestDescendants || (descendants == bestDescendants && depth < bestDepth))
                {
                    bestPid = candidate;
                    bestDescendants = descendants;
                    bestDepth = depth;
                }
            }
            // 选择后再次确认仍存活，尽量缩小“校验后立即退出”的竞态窗口；失败则由上层回退系统 loopback。
            if (!IsProcessRunning(bestPid)) { error = "client pids not running"; return false; }
            rootPid = bestPid;
            return true;
        }

        // 可验证存活：进程存在、未退出且可读取启动时间（用于受限 Toolhelp 快照下的候选排序）。
        private static bool TryGetProcessStartTime(int pid, out DateTime startTime)
        {
            startTime = DateTime.MaxValue;
            if (pid <= 0) return false;
            try
            {
                using (Process p = Process.GetProcessById(pid))
                {
                    if (p.HasExited) return false;
                    startTime = p.StartTime;
                    return true;
                }
            }
            catch { return false; }
        }

        private static bool IsProcessRunning(int pid)
        {
            if (pid <= 0) return false;
            try
            {
                using (Process p = Process.GetProcessById(pid)) { return !p.HasExited; }
            }
            catch { return false; }
        }

        private static int PickFallbackRoot(List<int> candidates)
        {
            int best = 0;
            DateTime bestStart = DateTime.MaxValue;
            foreach (int pid in candidates)
            {
                DateTime st;
                if (!TryGetProcessStartTime(pid, out st)) continue;
                if (st < bestStart) { bestStart = st; best = pid; }
            }
            return best;
        }

        private static bool IsAncestor(Dictionary<int, int> parents, int ancestor, int pid)
        {
            int cur = pid;
            for (int i = 0; i < 256; i++)
            {
                int pp;
                if (!parents.TryGetValue(cur, out pp)) return false;
                if (pp == ancestor) return true;
                if (pp <= 0 || pp == cur) return false;
                cur = pp;
            }
            return false;
        }

        private static int DepthOf(Dictionary<int, int> parents, int pid)
        {
            int depth = 0;
            int cur = pid;
            HashSet<int> seen = new HashSet<int>();
            for (int i = 0; i < 256; i++)
            {
                int pp;
                if (!parents.TryGetValue(cur, out pp)) break;
                if (pp <= 0 || pp == cur || seen.Contains(pp)) break;
                seen.Add(pp);
                depth++;
                cur = pp;
            }
            return depth;
        }

        private static Dictionary<int, int> ReadProcessParents()
        {
            Dictionary<int, int> map = new Dictionary<int, int>();
            IntPtr snap = IntPtr.Zero;
            try
            {
                snap = ProcessLoopbackNative.CreateToolhelp32Snapshot(ProcessLoopbackNative.TH32CS_SNAPPROCESS, 0);
                if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return null;
                PROCESSENTRY32W pe = new PROCESSENTRY32W();
                pe.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W));
                if (!ProcessLoopbackNative.Process32First(snap, ref pe)) return null;
                do
                {
                    if (pe.th32ProcessID != 0) map[(int)pe.th32ProcessID] = (int)pe.th32ParentProcessID;
                    pe.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W));
                } while (ProcessLoopbackNative.Process32Next(snap, ref pe));
                return map;
            }
            catch { return null; }
            finally
            {
                if (snap != IntPtr.Zero && snap != new IntPtr(-1)) { try { ProcessLoopbackNative.CloseHandle(snap); } catch { } }
            }
        }

        public static bool TryStart(Dictionary<string, object> p, ProcessLoopbackSession.Pcm16Handler handler, Action stopped, out ProcessLoopbackSession session, out string fallbackReason)
        {
            session = null;
            fallbackReason = "";
            int build = GetWindowsBuild();
            if (build > 0 && build < MinBuild)
            {
                fallbackReason = "windows build " + build + " < " + MinBuild;
                return false;
            }
            List<int> pids = ReadPids(p);
            if (pids.Count == 0) { fallbackReason = "no client pids"; return false; }
            int rootPid;
            string err;
            if (!ResolveRootPid(pids, out rootPid, out err))
            {
                fallbackReason = String.IsNullOrEmpty(err) ? "no client pid" : err;
                return false;
            }
            ProcessLoopbackSession created;
            if (!ProcessLoopbackSession.TryCreate(rootPid, handler, stopped, out created, out err))
            {
                fallbackReason = String.IsNullOrEmpty(err) ? "process loopback init failed" : err;
                return false;
            }
            session = created;
            return true;
        }
    }
}
