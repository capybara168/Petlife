# PetLife+ 本機測試伺服器（不需安裝 Python 或 Node.js）
# 使用方式：在此檔案按右鍵 →「用 PowerShell 執行」，再用瀏覽器開啟 http://localhost:8080
# 關閉此視窗即停止伺服器。只接受本機連線。
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8080
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.png'='image/png'; '.svg'='image/svg+xml'; '.ico'='image/x-icon' }
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
try { $listener.Start() } catch { Write-Host "無法啟動（連接埠 $port 可能已被使用）：$($_.Exception.Message)"; Read-Host '按 Enter 關閉'; exit 1 }
Write-Host "PetLife+ 本機伺服器已啟動：http://localhost:$port  （關閉此視窗即停止）"
Start-Process "http://localhost:$port/"
$rootFull = [IO.Path]::GetFullPath($root)
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ($rel -eq '') { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $rootFull $rel))
    if ($file.StartsWith($rootFull) -and (Test-Path $file -PathType Leaf) -and ($rel -notmatch '(^|/)\.git')) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $ctx.Response.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
  } catch { $ctx.Response.StatusCode = 500 }
  $ctx.Response.Close()
}
