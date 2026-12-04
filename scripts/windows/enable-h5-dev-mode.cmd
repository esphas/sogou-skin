@echo off
setlocal
if defined __SOGOU_UTF8 goto :main
chcp 65001 >nul
set "__SOGOU_UTF8=1"
set "__SELF=%~f0"
cmd /d /c ""%%__SELF%%""
exit /b %errorlevel%

:main
set "KEY=HKLM\SOFTWARE\SogouInput"
set "VALUE=H5DevEnable"

net session >nul 2>&1
if errorlevel 1 (
  echo [错误] 需要管理员权限。请右键本脚本，选择“以管理员身份运行”。
  pause
  exit /b 1
)

reg query "%KEY%" /reg:32 >nul 2>&1
if errorlevel 1 (
  echo [错误] 未找到搜狗输入法注册表项（%KEY%），未做任何修改。
  pause
  exit /b 1
)

for /f "tokens=1,2" %%A in ('reg query "%KEY%" /v "%VALUE%" /reg:32 2^>nul') do (
  if /i "%%A"=="%VALUE%" (
    if /i not "%%B"=="REG_DWORD" (
      echo [错误] 检测到 %VALUE% 的现有类型为 %%B，并非 REG_DWORD，已中止且未修改。
      pause
      exit /b 1
    )
  )
)

reg add "%KEY%" /v "%VALUE%" /t REG_DWORD /d 1 /f /reg:32 >nul
if errorlevel 1 (
  echo [错误] 写入注册表失败。
  pause
  exit /b 1
)

echo [完成] 已开启搜狗输入法 H5 开发者模式（%KEY%\%VALUE% = 1）。
echo        请重新应用皮肤或重启搜狗输入法以生效。
pause
exit /b 0
