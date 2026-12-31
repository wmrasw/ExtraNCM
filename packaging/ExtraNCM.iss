; ExtraNCM per-user installer.
; Build with: npm run build:installer
; AppVersion / SourceDir / OutputDir are passed by scripts/build-installer.mjs.

#ifndef AppName
#define AppName "ExtraNCM"
#endif
#ifndef AppVersion
#define AppVersion "1.1.45"
#endif
#ifndef VersionInfoVersion
#define VersionInfoVersion "1.1.45.0"
#endif
#ifndef AppPublisher
#define AppPublisher "ExtraNCM"
#endif
#ifndef AppURL
#define AppURL "https://github.com/wmrasw/ExtraNCM"
#endif
#ifndef SourceDir
#define SourceDir "..\dist\portable\ExtraNCM-" + AppVersion + "-win-x64"
#endif
#ifndef OutputDir
#define OutputDir "..\dist\installer"
#endif
#ifndef WebView2Bootstrapper
#define WebView2Bootstrapper "..\dist\webview2\MicrosoftEdgeWebview2Setup.exe"
#endif

[Setup]
AppId={{8D5B5C6E-9E49-4A4E-8A94-6D3C8E4A1F27}
UsePreviousTasks=yes
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
AppCopyright=Copyright (c) wmrasw. Apache-2.0.
DefaultDirName={autopf}\ExtraNCM
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
OutputDir={#OutputDir}
OutputBaseFilename=ExtraNCM-Setup-{#AppVersion}
WizardSmallImageFile=..\assets\extrancm-256.png
UninstallDisplayIcon={app}\ExtraNCM.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
CloseApplications=force
CloseApplicationsFilter=ExtraNCM.exe,ExtraNCMManager.exe,node.exe,extrancm-helper.exe
RestartApplications=no
SetupLogging=yes
LicenseFile=..\LICENSE
InfoBeforeFile=..\THIRD-PARTY-NOTICES.md
VersionInfoVersion={#VersionInfoVersion}
VersionInfoTextVersion={#AppVersion}
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppName} installer
VersionInfoProductName={#AppName}

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"

[CustomMessages]
english.DesktopTask=Create desktop shortcuts (ExtraNCM Manager; official client mode will also create the client entry)
chinesesimplified.DesktopTask=创建桌面快捷方式（ExtraNCM管理器；官方客户端模式还将创建客户端入口）
english.IconTask=Use the NetEase Cloud Music icon for the launch entry
chinesesimplified.IconTask=网易云启动入口使用网易云音乐图标
english.UninstallDeleteData=Delete ExtraNCM settings and plugin data?%n%nChoose No to keep them for a future reinstall.
chinesesimplified.UninstallDeleteData=是否删除 ExtraNCM 的配置和插件数据？%n%n选择“否”将保留，以便以后重新安装。

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopTask}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "ncmicon"; Description: "{cm:IconTask}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce; Check: IsOfficialHostSelected

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Excludes: "README-便携版.txt"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#WebView2Bootstrapper}"; DestDir: "{tmp}"; Flags: dontcopy

[InstallDelete]
; 旧版便携说明不再随包发行，升级时清理残留
Type: files; Name: "{app}\README-便携版.txt"

[Icons]
Name: "{group}\ExtraNCM 管理器"; Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; WorkingDir: "{app}"
Name: "{group}\网易云音乐（ExtraNCM）"; Filename: "{app}\ExtraNCM.exe"; WorkingDir: "{app}"; IconFilename: "{code:GetNcmIcon}"; Check: IsOfficialHostSelected
Name: "{autodesktop}\ExtraNCM 管理器"; Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\ExtraNCM.exe"; Parameters: "--set-host-mode {code:GetHostMode}"; Flags: runhidden waituntilterminated
Filename: "{app}\ExtraNCM.exe"; Parameters: "--takeover-shortcuts"; Tasks: desktopicon; Check: IsOfficialHostSelected; Flags: runhidden waituntilterminated
Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; Description: "{cm:LaunchProgram,ExtraNCM}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\ExtraNCM.exe"; Parameters: "--restore-shortcuts"; Flags: runhidden waituntilterminated
Filename: "{app}\ExtraNCM.exe"; Parameters: "--stop"; Flags: runhidden

[UninstallDelete]
Type: filesandordirs; Name: "{app}\app"
Type: files; Name: "{group}\ExtraNCM 管理器.lnk"
Type: files; Name: "{group}\网易云音乐（ExtraNCM）.lnk"
Type: dirifempty; Name: "{group}"
Type: files; Name: "{autodesktop}\ExtraNCM 管理器.lnk"
Type: files; Name: "{autodesktop}\网易云音乐（ExtraNCM）.lnk"
Type: dirifempty; Name: "{app}"

[Code]
var
  ClientPathPage: TInputFileWizardPage;
  HostModePage: TInputOptionWizardPage;
  DownloadPage: TDownloadWizardPage;

function IsWebView2Installed: Boolean;
var
  V: string;
begin
  Result := False;
  if RegQueryStringValue(HKLM, 'Software\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) then
    Result := (V <> '') and (V <> '0.0.0.0');
  if not Result then
    if RegQueryStringValue(HKLM, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) then
      Result := (V <> '') and (V <> '0.0.0.0');
  if not Result then
    if RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) then
      Result := (V <> '') and (V <> '0.0.0.0');
end;

function IsOfficialHostSelected: Boolean;
begin
  Result := (HostModePage = nil) or (HostModePage.SelectedValueIndex = 0);
end;

function GetHostMode(Param: String): String;
begin
  if HostModePage.SelectedValueIndex = 1 then Result := 'open-orpheus' else Result := 'extrancm';
end;

function ReadExistingHostMode: String;
var
  Value: AnsiString;
  Text: String;
begin
  Result := 'extrancm';
  if LoadStringFromFile(ExpandConstant('{localappdata}\ExtraNCM\config.json'), Value) then
  begin
    Text := String(Value);
    if Pos('"app.managerHostMode": "open-orpheus"', Text) > 0 then
      Result := 'open-orpheus'
    else if Pos('"app.managerHostMode": "extrancm"', Text) > 0 then
      Result := 'extrancm';
  end;
end;

function GetRequestedHostMode: String;
var
  Requested: String;
begin
  Requested := ExpandConstant('{param:HOSTMODE|}');
  if (Requested = 'open-orpheus') or (Requested = 'extrancm') then
    Result := Requested
  else
    Result := ReadExistingHostMode;
end;

function IsOpenOrpheusInstalled: Boolean;
var
  FindRec: TFindRec;
begin
  Result := False;
  if FileExists(ExpandConstant('{localappdata}\OpenOrpheus\open-orpheus.exe')) then
  begin
    Result := True;
    exit;
  end;
  if FindFirst(ExpandConstant('{localappdata}\OpenOrpheus\app-*\open-orpheus.exe'), FindRec) then
  begin
    Result := True;
    FindClose(FindRec);
  end;
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := False;
  if PageID = ClientPathPage.ID then
    Result := HostModePage.SelectedValueIndex = 1;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Bootstrapper: string;
  ResultCode: Integer;
  StopCode: Integer;
begin
  Result := '';
  // 先请求启动器优雅停止 host；再让 Restart Manager 关闭残留的管理器/助手。
  if FileExists(ExpandConstant('{app}\ExtraNCM.exe')) then
    Exec(ExpandConstant('{app}\ExtraNCM.exe'), '--stop', '', SW_HIDE, ewWaitUntilTerminated, StopCode);
  if IsWebView2Installed then exit;
  Bootstrapper := ExpandConstant('{tmp}\MicrosoftEdgeWebView2RuntimeInstallerX64.exe');
  if not FileExists(Bootstrapper) then
  begin
    ExtractTemporaryFile('MicrosoftEdgeWebview2Setup.exe');
    Bootstrapper := ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe');
  end;
  if not FileExists(Bootstrapper) then
  begin
    Result := '未检测到 Microsoft Edge WebView2 Runtime，且没有可用的下载文件。' + #13#10 +
              '请检查网络后重新运行安装器。';
    exit;
  end;
  WizardForm.StatusLabel.Caption := '正在安装 Microsoft Edge WebView2 Runtime，请耐心等待…';
  try
  begin
  if (not Exec(Bootstrapper, '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, ResultCode)) or (ResultCode <> 0) then
    Result := 'WebView2 Runtime 自动安装失败（退出码 ' + IntToStr(ResultCode) + '）。' + #13#10 +
              '请联网后重试，或手动安装 Microsoft Edge WebView2 Runtime。';
  if (Result = '') and (not IsWebView2Installed) then
    Result := 'WebView2 Runtime 安装后仍未检测到，请手动安装后重试。';
  end
  except
    Result := 'WebView2 Runtime 安装过程中发生异常，请稍后重试。';
  end;
end;

function ReadExistingClientPath: string;
var
  Value: AnsiString;
begin
  Result := '';
  if LoadStringFromFile(ExpandConstant('{localappdata}\ExtraNCM\client-path.txt'), Value) then
    Result := Trim(String(Value));
end;

function DetectClientPath: string;
var
  Dir: string;
begin
  Dir := '';
  if not RegQueryStringValue(HKLM, 'Software\WOW6432Node\Netease\cloudmusic', 'install_dir', Dir) then
    RegQueryStringValue(HKLM, 'Software\Netease\cloudmusic', 'install_dir', Dir);
  if (Dir = '') and (not RegQueryStringValue(HKCU, 'Software\Netease\cloudmusic', 'install_dir', Dir)) then
    Dir := '';
  if Dir <> '' then
  begin
    Result := AddBackslash(Dir) + 'cloudmusic.exe';
    if FileExists(Result) then exit;
  end;
  Result := 'C:\Program Files\Netease\CloudMusic\cloudmusic.exe';
  if FileExists(Result) then exit;
  Result := 'C:\Program Files (x86)\Netease\CloudMusic\cloudmusic.exe';
  if FileExists(Result) then exit;
  Result := '';
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpSelectTasks then
  begin
    if FileExists(ExpandConstant('{autodesktop}\ExtraNCM 管理器.lnk')) or
       FileExists(ExpandConstant('{autodesktop}\网易云音乐（ExtraNCM）.lnk')) then
      WizardSelectTasks('desktopicon');
    if FileExists(ExpandConstant('{localappdata}\ExtraNCM\use-netease-icon.txt')) then
      WizardSelectTasks('ncmicon');
  end;
end;

procedure InitializeWizard;
var
  Existing: string;
begin
  DownloadPage := CreateDownloadPage('下载 WebView2 Runtime', '管理器需要 Microsoft Edge WebView2 Runtime，正在从微软官方下载…', nil);
  DownloadPage.ShowBaseNameInsteadOfUrl := True;
  HostModePage := CreateInputOptionPage(wpSelectDir,
    '选择宿主',
    '选择 ExtraNCM 要接入的宿主',
    '官方客户端模式会创建「网易云音乐（ExtraNCM）」入口；Open Orpheus 模式不会创建该入口。之后可在管理器「设置 → 管理模式」中更改。',
    True, False);
  HostModePage.Add('官方客户端（网易云音乐）');
  HostModePage.Add('Open Orpheus');
  if GetRequestedHostMode = 'open-orpheus' then
    HostModePage.SelectedValueIndex := 1
  else
    HostModePage.SelectedValueIndex := 0;
  ClientPathPage := CreateInputFilePage(HostModePage.ID,
    '网易云音乐位置',
    '选择网易云音乐 cloudmusic.exe',
    '官方客户端模式需要知道网易云音乐客户端的位置。通常可以自动检测；如果尚未安装或找不到，可以留空继续，管理器启动时会再询问路径。');
  ClientPathPage.Add('cloudmusic.exe 路径:', '可执行文件|cloudmusic.exe|所有文件|*.*', '.exe');
  Existing := ReadExistingClientPath;
  if (Existing <> '') and FileExists(Existing) then
    ClientPathPage.Values[0] := Existing
  else
    ClientPathPage.Values[0] := DetectClientPath;
  // 升级时沿用用户已有的快捷方式/图标偏好。
  if FileExists(ExpandConstant('{autodesktop}\ExtraNCM 管理器.lnk')) or
     FileExists(ExpandConstant('{autodesktop}\网易云音乐（ExtraNCM）.lnk')) then
    WizardSelectTasks('desktopicon');
  if FileExists(ExpandConstant('{localappdata}\ExtraNCM\use-netease-icon.txt')) then
    WizardSelectTasks('ncmicon');
end;

function DownloadWebView2IfNeeded: Boolean;
var
  Error: string;
begin
  Result := True;
  if IsWebView2Installed then exit;
  DownloadPage.Clear;
  DownloadPage.Add('https://go.microsoft.com/fwlink/p/?LinkId=2124701', 'MicrosoftEdgeWebView2RuntimeInstallerX64.exe', '');
  DownloadPage.Show;
  try
    try
      DownloadPage.Download;
    except
      if DownloadPage.AbortedByUser then
        Result := False
      else
      begin
        Error := Format('%s: %s', [DownloadPage.LastBaseNameOrUrl, GetExceptionMessage]);
        MsgBox('WebView2 Runtime 下载失败。' + #13#10#13#10 + Error, mbCriticalError, MB_OK);
        Result := False;
      end;
    end;
  finally
    DownloadPage.Hide;
  end;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = wpReady then
  begin
    if not DownloadWebView2IfNeeded then Result := False;
    exit;
  end;
  if CurPageID = HostModePage.ID then
  begin
    if HostModePage.SelectedValueIndex = 1 then
    begin
      if not IsOpenOrpheusInstalled then
        MsgBox('未检测到 Open Orpheus 的安装（预期位置：%LOCALAPPDATA%\OpenOrpheus）。' + #13#10 + #13#10 +
               '仍可继续安装；管理器和 Open Orpheus 安装完成后可以再重试。',
               mbInformation, MB_OK);
    end;
    exit;
  end;
  if CurPageID = ClientPathPage.ID then
  begin
    if not FileExists(Trim(ClientPathPage.Values[0])) then
    begin
      MsgBox('未检测到有效的 cloudmusic.exe。' + #13#10 + #13#10 +
             '仍可继续安装；之后启动管理器时会再次询问网易云音乐客户端路径。',
             mbInformation, MB_OK);
      ClientPathPage.Values[0] := '';
    end;
  end;
end;

function GetNcmIcon(Param: String): String;
var
  DataDir: String;
begin
  DataDir := ExpandConstant('{localappdata}\ExtraNCM');
  if FileExists(DataDir + '\use-netease-icon.txt') and FileExists(Trim(ClientPathPage.Values[0])) then
    Result := Trim(ClientPathPage.Values[0])
  else if (not WizardSilent()) and WizardIsTaskSelected('ncmicon') and FileExists(Trim(ClientPathPage.Values[0])) then
    Result := Trim(ClientPathPage.Values[0])
  else
    Result := ExpandConstant('{app}\ExtraNCM.exe');
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  DataDir: string;
begin
  if (CurStep = ssInstall) or (CurStep = ssPostInstall) then
  begin
    DataDir := ExpandConstant('{localappdata}\ExtraNCM');
    ForceDirectories(DataDir);
    if WizardSilent() then
    begin
      if not FileExists(DataDir + '\client-path.txt') then
        SaveStringToFile(DataDir + '\client-path.txt', Trim(ClientPathPage.Values[0]), False);
      // 静默更新保留用户之前选择的图标；不要用未选择的默认任务覆盖。
    end
    else
    begin
      SaveStringToFile(DataDir + '\client-path.txt', Trim(ClientPathPage.Values[0]), False);
      if WizardIsTaskSelected('ncmicon') then
        SaveStringToFile(DataDir + '\use-netease-icon.txt', '1', False)
      else
        DeleteFile(DataDir + '\use-netease-icon.txt');
    end;
    if HostModePage.SelectedValueIndex = 1 then
    begin
      DeleteFile(ExpandConstant('{group}\网易云音乐（ExtraNCM）.lnk'));
      DeleteFile(ExpandConstant('{autodesktop}\网易云音乐（ExtraNCM）.lnk'));
    end;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: string;
begin
  if CurUninstallStep = usDone then
  begin
    if UninstallSilent() then exit;
    DataDir := ExpandConstant('{localappdata}\ExtraNCM');
    if DirExists(DataDir) then
    begin
      if MsgBox(ExpandConstant('{cm:UninstallDeleteData}'),
                mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(DataDir, True, True, True);
    end;
  end;
end;
