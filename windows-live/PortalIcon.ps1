Add-Type -AssemblyName System.Drawing
$portalSource = Join-Path $PSScriptRoot 'public\icon-192.png'
if (!(Test-Path -LiteralPath $portalSource -PathType Leaf)) {
    $portalSource = Join-Path (Split-Path -Parent $PSScriptRoot) 'public\icon-192.png'
}
$portalPng = [IO.File]::ReadAllBytes($portalSource)
function New-PortalIcon([string]$Path) {
    $source = [Drawing.Image]::FromFile($portalSource)
    $frames = [ordered]@{}
    try {
        if ($source.Width -ne 192 -or $source.Height -ne 192) { throw 'Expected the 192 pixel portal icon' }
        foreach ($side in 16,24,32,48,64,96,128) {
            $bitmap = [Drawing.Bitmap]::new($source,$side,$side)
            $bytes = [IO.MemoryStream]::new()
            try {
                $bitmap.Save($bytes,[Drawing.Imaging.ImageFormat]::Png)
                $frames[[string]$side] = $bytes.ToArray()
            } finally { $bytes.Dispose(); $bitmap.Dispose() }
        }
    } finally { $source.Dispose() }
    $frames['192'] = $portalPng
    $writer = [IO.BinaryWriter]::new([IO.File]::Create($Path))
    try {
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$frames.Count)
        $offset = 6 + 16 * $frames.Count
        foreach ($side in $frames.Keys) {
            $writer.Write([byte]$side)
            $writer.Write([byte]$side)
            $writer.Write([uint16]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$frames[$side].Length)
            $writer.Write([uint32]$offset)
            $offset += $frames[$side].Length
        }
        foreach ($data in $frames.Values) { $writer.Write([byte[]]$data) }
    } finally { $writer.Dispose() }
}
function Assert-PortalIcon([string]$Path) {
    $raw = [Text.Encoding]::GetEncoding(28591)
    $pe = $raw.GetString([IO.File]::ReadAllBytes($Path))
    if (!$pe.Contains($raw.GetString($portalPng))) { throw 'Portal icon resource missing from PE file' }
    $icon = [Drawing.Icon]::ExtractAssociatedIcon($Path)
    if (!$icon) { throw 'Windows could not extract the application icon' }
    try {
        $bitmap = $icon.ToBitmap()
        try { if ($bitmap.Width -lt 16 -or $bitmap.Height -lt 16) { throw 'Invalid application icon size' } }
        finally { $bitmap.Dispose() }
    } finally { $icon.Dispose() }
    Write-Output ('PASS compiled portal icon and Windows extraction ' + [IO.Path]::GetFileName($Path))
}
