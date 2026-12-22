Option Explicit
Dim shell, fso, appDir, cmd
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
If shell.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "Node.js 18 or newer is required to run GitNegar." & vbCrLf & "Install it from https://nodejs.org and run start.vbs again.", vbCritical, "GitNegar"
  WScript.Quit 1
End If
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = appDir
cmd = "cmd /c node server.js --desktop >> """ & appDir & "\gitnegar.log"" 2>&1"
shell.Run cmd, 0, False
