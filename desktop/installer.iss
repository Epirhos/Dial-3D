; Installateur Windows de Dial 3D. Par utilisateur : aucun droit administrateur demandé.
[Setup]
AppId={{6F0B8B52-7C0E-4E56-9C0B-3D1A15D1A311}
AppName=Dial 3D
AppVersion=2.1.0
DefaultDirName={autopf}\Dial 3D
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
SetupIconFile=dial3d.ico
UninstallDisplayIcon={app}\Dial3D.exe
CloseApplications=yes
OutputDir=..\dist
OutputBaseFilename=Dial3D-installation

[Languages]
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"

[Files]
Source: "..\build\app\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Dial 3D"; Filename: "{app}\Dial3D.exe"
Name: "{autodesktop}\Dial 3D"; Filename: "{app}\Dial3D.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Dial3D.exe"; Description: "{cm:LaunchProgram,Dial 3D}"; Flags: nowait postinstall skipifsilent

; Les programmes de l'étudiant (Documents\Dial 3D) ne sont jamais supprimés.
[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\Dial 3D"
Type: filesandordirs; Name: "{commonappdata}\Dial3D-*"
