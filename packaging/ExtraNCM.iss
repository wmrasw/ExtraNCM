; ExtraNCM per-user installer.
; Build with: npm run build:installer
; AppVersion / SourceDir / OutputDir are passed by scripts/build-installer.mjs.

#ifndef AppName
#define AppName "ExtraNCM"
#endif
#ifndef AppVersion
#define AppVersion "0.5.0"
#endif
#ifndef AppPublisher
#define AppPublisher "ExtraNCM"
#endif
#ifndef AppURL
#define AppURL "https://github.com/wmrasw/ExtraNCM"
#endif
#ifndef SourceDir
#define SourceDir "..\dist\portable\ExtraNCM-0.5.0-win-x64"
#endif
#ifndef OutputDir
#define OutputDir "..\dist\installer"
#endif

[Setup]
AppId={{8D5B5C6E-9E49-4A4E-8A94-6D3C8E4A1F27}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
AppCopyright=Copyright (c) ExtraNCM contributors. Apache-2.0.
DefaultDirName={autopf}\ExtraNCM
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
OutputDir={#OutputDir}
OutputBaseFilename=ExtraNCM-Setup-{#AppVersion}
SetupIconFile=..\assets\extrancm.ico
UninstallDisplayIcon={app}\ExtraNCM.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
CloseApplications=yes
CloseApplicationsFilter=ExtraNCM.exe,ExtraNCMManager.exe
RestartApplications=no
SetupLogging=yes
LicenseFile=..\LICENSE
InfoBeforeFile=..\THIRD-PARTY-NOTICES.md
VersionInfoVersion={#AppVersion}.0
VersionInfoTextVersion={#AppVersion}
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppName} installer
VersionInfoProductName={#AppName}

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"

[CustomMessages]
english.TakeoverTask=Create a desktop NetEase Cloud Music (ExtraNCM) shortcut
chinesesimplified.TakeoverTask=创建桌面“网易云音乐（ExtraNCM）”快捷方式
english.TakeoverDesc=Creates a separate desktop shortcut that starts NetEase through ExtraNCM. The original Public Desktop shortcut is left untouched.
chinesesimplified.TakeoverDesc=创建一个独立的桌面入口，通过 ExtraNCM 启动网易云；不会修改公共桌面的原快捷方式。
english.UninstallDeleteData=Delete ExtraNCM settings and plugin data?%n%nChoose No to keep them for a future reinstall.
chinesesimplified.UninstallDeleteData=是否删除 ExtraNCM 的配置和插件数据？%n%n选择“否”将保留，以便以后重新安装。

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "takeover"; Description: "{cm:TakeoverTask}"; GroupDescription: "{cm:TakeoverDesc}"; Flags: checkedonce

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\ExtraNCM 管理器"; Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; WorkingDir: "{app}"
Name: "{group}\网易云音乐（ExtraNCM）"; Filename: "{app}\ExtraNCM.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\ExtraNCM 管理器"; Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\ExtraNCM.exe"; Parameters: "--takeover-shortcuts"; Tasks: takeover; Flags: runhidden waituntilterminated
Filename: "{app}\ExtraNCM.exe"; Parameters: "--manager"; Description: "{cm:LaunchProgram,ExtraNCM}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\ExtraNCM.exe"; Parameters: "--restore-shortcuts"; Flags: runhidden waituntilterminated
Filename: "{app}\ExtraNCM.exe"; Parameters: "--stop"; Flags: runhidden

[UninstallDelete]
Type: filesandordirs; Name: "{app}\app"
Type: dirifempty; Name: "{app}"

[Code]
var
  ClientPathPage: TInputFileWizardPage;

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

procedure InitializeWizard;
var
  Existing: string;
begin
  ClientPathPage := CreateInputFilePage(wpSelectDir,
    '网易云音乐位置',
    '选择网易云音乐 cloudmusic.exe',
    'ExtraNCM 需要知道网易云音乐客户端的位置。通常可以自动检测；如果不是默认安装目录，请手动选择 cloudmusic.exe。');
  ClientPathPage.Add('cloudmusic.exe 路径:', '可执行文件|cloudmusic.exe|所有文件|*.*', '.exe');
  Existing := ReadExistingClientPath;
  if (Existing <> '') and FileExists(Existing) then
    ClientPathPage.Values[0] := Existing
  else
    ClientPathPage.Values[0] := DetectClientPath;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = ClientPathPage.ID then
  begin
    if not FileExists(Trim(ClientPathPage.Values[0])) then
    begin
      MsgBox('请选择有效的 cloudmusic.exe。' + #13#10 + #13#10 +
             '如果还没安装网易云音乐，请先安装客户端，再运行 ExtraNCM 安装器。',
             mbError, MB_OK);
      Result := False;
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  DataDir: string;
begin
  if CurStep = ssPostInstall then
  begin
    DataDir := ExpandConstant('{localappdata}\ExtraNCM');
    ForceDirectories(DataDir);
    SaveStringToFile(DataDir + '\client-path.txt', Trim(ClientPathPage.Values[0]), False);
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
