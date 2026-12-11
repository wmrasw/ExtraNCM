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
