# Installs immgit on Windows and adds it to the user PATH.
# Usage: irm https://raw.githubusercontent.com/Macioa/ImmGit/go_port/install.ps1 | iex
#        .\install.ps1 [-InstallDir <dir>]     (default: %LOCALAPPDATA%\ImmGit\bin)
param(
  [string]$InstallDir = $(if ($env:IMMGIT_INSTALL_DIR) { $env:IMMGIT_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "ImmGit\bin" })
)
$ErrorActionPreference = "Stop"

$Repo = "Macioa/ImmGit"
$Arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "amd64" }
$Url = "https://github.com/$Repo/releases/latest/download/immgit_windows_$Arch.exe"
$Exe = Join-Path $InstallDir "immgit.exe"

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Write-Host "Downloading $Url"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -Uri $Url -OutFile $Exe -UseBasicParsing

# PATH: add the install dir to the user PATH (new terminals) and this session
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
$Parts = if ($UserPath) { $UserPath -split ";" | Where-Object { $_ } } else { @() }
if ($Parts -notcontains $InstallDir) {
  [Environment]::SetEnvironmentVariable("Path", (($Parts + $InstallDir) -join ";"), "User")
}
if (($env:Path -split ";") -notcontains $InstallDir) { $env:Path = "$env:Path;$InstallDir" }

Write-Host "Installed immgit to $Exe"
Write-Host "Run: immgit version   (open a new terminal if this one does not find it)"
