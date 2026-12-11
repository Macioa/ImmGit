# Installs immstgit on Windows and adds it to the user PATH.
# Usage: irm https://raw.githubusercontent.com/Macioa/ImmStGit/go_port/install.ps1 | iex
#        .\install.ps1 [-InstallDir <dir>]     (default: %LOCALAPPDATA%\ImmStGit\bin)
param(
  [string]$InstallDir = $(if ($env:IMMSTGIT_INSTALL_DIR) { $env:IMMSTGIT_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "ImmStGit\bin" })
)
$ErrorActionPreference = "Stop"

$Repo = "Macioa/ImmStGit"
$Arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "amd64" }
$Url = "https://github.com/$Repo/releases/latest/download/immstgit_windows_$Arch.exe"
$Exe = Join-Path $InstallDir "immstgit.exe"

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

Write-Host "Installed immstgit to $Exe"
Write-Host "Run: immstgit version   (open a new terminal if this one does not find it)"
