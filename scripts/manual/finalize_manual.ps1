# Let Microsoft Word compute all fields (TOC, lists of figures/tables, SEQ, page numbers),
# force Arial 11 pt everywhere, and optionally export a PDF copy for review.
#   powershell -ExecutionPolicy Bypass -File scripts/manual/finalize_manual.ps1 [-Pdf <path>]
param([string]$Pdf = "")
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$docx = Join-Path $root "SurvAIve_PH_User_Manual.docx"
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($docx, $false, $false)
    # two passes: page numbers settle after the TOC and lists take their space
    for ($pass = 1; $pass -le 2; $pass++) {
        foreach ($story in $doc.StoryRanges) {
            $r = $story
            while ($r -ne $null) { [void]$r.Fields.Update(); $r = $r.NextStoryRange }
        }
        foreach ($sec in $doc.Sections) {
            foreach ($hf in @($sec.Headers.Item(1), $sec.Footers.Item(1))) { [void]$hf.Range.Fields.Update() }
        }
        foreach ($t in $doc.TablesOfContents) { $t.Update() }
        foreach ($t in $doc.TablesOfFigures) { $t.Update() }
    }
    $doc.Save()
    $doc.Close($false)
    & python (Join-Path $PSScriptRoot "normalize_fonts.py") $docx
    $doc = $word.Documents.Open($docx, $false, $true)
    "pages: " + $doc.ComputeStatistics(2)
    if ($Pdf -ne "") { $doc.ExportAsFixedFormat($Pdf, 17) }
    $doc.Close($false)
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
