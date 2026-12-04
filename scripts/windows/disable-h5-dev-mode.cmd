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
  echo [提示] 未找到搜狗输入法注册表项（%KEY%），无需修改。
  pause
  exit /b 0
)

reg query "%KEY%" /v "%VALUE%" /reg:32 >nul 2>&1
if errorlevel 1 (
  echo [完成] 搜狗输入法 H5 开发者模式已处于关闭状态（%VALUE% 不存在）。
  pause
  exit /b 0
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

reg delete "%KEY%" /v "%VALUE%" /f /reg:32 >nul
if errorlevel 1 (
  echo [错误] 删除注册表值失败。
  pause
  exit /b 1
)

echo [完成] 已关闭搜狗输入法 H5 开发者模式（已删除 %KEY%\%VALUE%）。
pause
exit /b 0
