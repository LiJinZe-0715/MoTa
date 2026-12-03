<#
  serve.ps1 —— 《魔塔2》本地静态服务器（只用 Windows 自带的 PowerShell，不需要 Node / Python）。

  用法：
    双击 serve.cmd
    或   powershell -ExecutionPolicy Bypass -File serve.ps1 [-Port 8124] [-NoBrowser]

  只监听本机（localhost），以本脚本所在目录为网站根目录；端口被占用时自动往后找空闲端口。
  按 Ctrl+C 停止。
#>
param(
  [int]$Port = 8124,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
if (-not $root.EndsWith([System.IO.Path]::DirectorySeparatorChar)) { $root += [System.IO.Path]::DirectorySeparatorChar }

$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
  '.txt'  = 'text/plain; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.gif'  = 'image/gif'
  '.ico'  = 'image/x-icon'
  '.webp' = 'image/webp'
  '.woff2'= 'font/woff2'
}

# 找一个能用的端口
$listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $Port = $p; break }
  catch { $l.Close() }
}
if (-not $listener) {
  Write-Host "端口 $Port 起往后 20 个端口都被占用，换个端口再试：serve.ps1 -Port 9000" -ForegroundColor Red
  exit 1
}

$url = "http://localhost:$Port/"
Write-Host ''
Write-Host "  魔塔2 已启动：$url" -ForegroundColor Green
Write-Host "  自检页面：    ${url}tests.html"
Write-Host "  网站根目录：  $root"
Write-Host '  按 Ctrl+C 停止。'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

function Send-File($ctx) {
  $req = $ctx.Request
  $res = $ctx.Response
  try {
    $res.Headers.Add('Cache-Control', 'no-store')
    if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { $res.StatusCode = 405; return }
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
    if ($path.EndsWith('/')) { $path += 'index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
    # 不许跳出根目录，也不提供以点开头的隐藏文件 / 目录（.git、.claude 等）
    $rel = $file.Substring([Math]::Min($file.Length, $root.Length))
    $hidden = $rel -split '[\\/]' | Where-Object { $_.StartsWith('.') }
    if (-not $file.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -or $hidden -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
      $res.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
      $res.ContentType = 'text/plain; charset=utf-8'
      $res.OutputStream.Write($msg, 0, $msg.Length)
      Write-Host ("404 {0}" -f $path) -ForegroundColor DarkYellow
      return
    }
    $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
    $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
    $bytes = [System.IO.File]::ReadAllBytes($file)
    $res.ContentLength64 = $bytes.Length
    if ($req.HttpMethod -eq 'GET') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
  } catch {
    try { $res.StatusCode = 500 } catch {}
    Write-Host ("500 {0}: {1}" -f $req.Url.AbsolutePath, $_.Exception.Message) -ForegroundColor Red
  } finally {
    try { $res.Close() } catch {}
  }
}

try {
  while ($listener.IsListening) {
    # 异步等待请求，每 0.5 秒醒一次，Ctrl+C 才能及时生效
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(500)) {}
    Send-File $task.GetAwaiter().GetResult()
  }
} finally {
  $listener.Stop()
  $listener.Close()
  Write-Host '服务器已停止。'
}
