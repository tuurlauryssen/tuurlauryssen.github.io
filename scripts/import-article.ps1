<#
  Turns articles written in Word (.docx) or Markdown (.md) into pages of the website.

  Put the file in writing/articles and double-click scripts/import-article.cmd. The script
    1. reads the title, subtitle, details, text and photos,
    2. writes the page from scripts/article.html into posts/, and smaller photos into assets/img/posts/,
    3. adds the article to assets/data/posts-data.js and sitemap.xml,
    4. opens the page, and asks before it sends anything to GitHub.

  A translation is a second file with the language in its name: "My article.docx" and "My article.nl.md".
  It takes over the section, date, author and photos: ![what you see](1) is the first photo of the original.

  -LocalOnly stops after step 3, without opening the page or asking anything.

  Runs on the PowerShell that comes with Windows, so this file only uses plain ASCII characters.
#>
param([switch]$LocalOnly)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$inbox = Join-Path $root 'writing/articles'
$archive = Join-Path $root 'writing/published'
$listFile = Join-Path $root 'assets/data/posts-data.js'
$sitemapFile = Join-Path $root 'sitemap.xml'
$site = 'https://tuurlauryssen.com'
$defaultAuthor = 'Tuur Lauryssen'
$utf8 = New-Object System.Text.UTF8Encoding $false
$invariant = [Globalization.CultureInfo]::InvariantCulture

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
try { Add-Type -AssemblyName System.Drawing } catch { Write-Verbose 'Photos cannot be made smaller here.' }

# ---------------------------------------------------------------- Small helpers

function Stop-Import([string]$message) { throw [InvalidOperationException]$message }

function Add-Note([string]$message) { Write-Host "  Note: $message" -ForegroundColor Yellow }

function ConvertTo-Safe([string]$text) {
  return $text.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;')
}

# Only normal web and email links; anything else could run code.
function Get-SafeLink([string]$link) {
  $link = $link.Trim()
  if ($link -match '^www\.') { $link = "https://$link" }
  if ($link -match '^(https?://|mailto:)[^\s"<>]+$') { return $link }
  if ($link) { Add-Note "the link '$link' was left out. A link starts with https:// or mailto:." }
  return ''
}

# One piece of an article: title, subtitle, h, p, quote, li, caption, line or photo.
function New-Block([string]$kind, [string]$text = '', [string]$html = '', [int]$level = 0, [bool]$numbered = $false, $photo = $null) {
  return [pscustomobject]@{ Kind = $kind; Text = $text.Trim(); Html = $html.Trim(); Level = $level; Numbered = $numbered; Photo = $photo }
}

# ---------------------------------------------------------------- Reading Word

function Read-WordFile([string]$path) {
  $zip = [IO.Compression.ZipFile]::OpenRead($path)
  try {
    $parts = @{}
    foreach ($entry in $zip.Entries) {
      $stream = $entry.Open()
      $memory = New-Object IO.MemoryStream
      $stream.CopyTo($memory)
      $stream.Dispose()
      $parts[$entry.FullName] = $memory.ToArray()
    }
  }
  finally { $zip.Dispose() }
  if (-not $parts.ContainsKey('word/document.xml')) { Stop-Import 'this is not a Word document. Save it again as .docx.' }

  $readXml = {
    param([string]$name)
    $xml = New-Object Xml.XmlDocument
    $xml.XmlResolver = $null
    $xml.PreserveWhitespace = $true
    if ($parts.ContainsKey($name)) { $xml.Load((New-Object IO.MemoryStream (, $parts[$name]))) }
    return , $xml
  }
  $word = @{ Parts = $parts; Links = @{}; Styles = @{}; Numbered = @{}; Blocks = New-Object Collections.ArrayList; Field = $null; FieldLink = ''; Told = @{} }

  foreach ($link in (& $readXml 'word/_rels/document.xml.rels').GetElementsByTagName('Relationship')) {
    $word.Links[$link.GetAttribute('Id')] = $link.GetAttribute('Target')
  }
  # Style names are English in every language of Word: "heading 1" is also "Kop 1".
  foreach ($style in (& $readXml 'word/styles.xml').GetElementsByTagName('w:style')) {
    $list = $style.GetElementsByTagName('w:numId')
    $word.Styles[$style.GetAttribute('w:styleId')] = @{
      Name = $style.GetElementsByTagName('w:name')[0].GetAttribute('w:val')
      List = $(if ($list.Count) { $list[0].GetAttribute('w:val') } else { '' })
    }
  }
  $numbering = & $readXml 'word/numbering.xml'
  $kinds = @{}
  foreach ($list in $numbering.GetElementsByTagName('w:abstractNum')) {
    foreach ($level in $list.GetElementsByTagName('w:lvl')) {
      $format = $level.GetElementsByTagName('w:numFmt')
      $kinds[$list.GetAttribute('w:abstractNumId') + ':' + $level.GetAttribute('w:ilvl')] = $format.Count -and $format[0].GetAttribute('w:val') -notin 'bullet', 'none'
    }
  }
  foreach ($number in $numbering.GetElementsByTagName('w:num')) {
    $abstract = $number.GetElementsByTagName('w:abstractNumId')[0].GetAttribute('w:val')
    foreach ($level in 0..8) { $word.Numbered[$number.GetAttribute('w:numId') + ":$level"] = [bool]$kinds["${abstract}:$level"] }
  }

  Read-WordBody (& $readXml 'word/document.xml').GetElementsByTagName('w:body')[0] $word
  return $word.Blocks.ToArray()
}

function Read-WordBody($node, $word) {
  foreach ($child in $node.ChildNodes) {
    if ($child.LocalName -eq 'p') { Read-WordParagraph $child $word }
    elseif ($child.LocalName -in 'tbl', 'tr', 'tc', 'sdt', 'sdtContent', 'ins', 'customXml') {
      if ($child.LocalName -eq 'tbl') { Add-Note 'the site has no tables, so the text of a table was placed below each other.' }
      Read-WordBody $child $word
    }
  }
}

function Get-WordChild($node, [string]$name) {
  if ($node) { foreach ($child in $node.ChildNodes) { if ($child.LocalName -eq $name) { return $child } } }
}

function Test-WordSwitch($properties, [string]$name) {
  $switch = Get-WordChild $properties $name
  return [bool]$switch -and $switch.GetAttribute('w:val') -notin '0', 'false', 'off'
}

function Read-WordParagraph($paragraph, $word) {
  $properties = Get-WordChild $paragraph 'pPr'
  $style = Get-WordChild $properties 'pStyle'
  $known = $(if ($style) { $word.Styles[$style.GetAttribute('w:val')] })
  $name = $(if ($known) { $known.Name } else { '' })
  if ($name -eq 'Tip') { return } # the explanations in the template

  $pieces = New-Object Collections.ArrayList
  $photos = New-Object Collections.ArrayList
  Read-WordText $paragraph $word $pieces $photos ''

  $text = -join ($pieces | ForEach-Object { $_.Text })
  $html = ''
  $i = 0
  while ($i -lt $pieces.Count) {
    # Word cuts a sentence into many pieces; pieces that look the same belong together.
    $first = $pieces[$i]
    $same = ''
    while ($i -lt $pieces.Count -and $pieces[$i].Look -eq $first.Look) { $same += $pieces[$i].Text; $i++ }
    $part = (ConvertTo-Safe $same).Replace("`n", '<br>')
    if ($part.Trim()) {
      if ($first.Italic) { $part = "<em>$part</em>" }
      if ($first.Bold) { $part = "<strong>$part</strong>" }
      if ($first.Link) { $part = '<a href="' + (ConvertTo-Safe $first.Link) + '">' + $part + '</a>' }
    }
    $html += $part
  }

  $kind = 'p'
  $level = 0
  $numbered = $false
  if ($name -eq 'Title') { $kind = 'title' }
  elseif ($name -eq 'Subtitle') { $kind = 'subtitle' }
  elseif ($name -match '^heading (\d)$') { $kind = 'h'; $level = [int]$Matches[1] }
  elseif ($name -in 'Quote', 'Intense Quote') { $kind = 'quote' }
  elseif ($name -eq 'caption') { $kind = 'caption' }
  else {
    $list = Get-WordChild $properties 'numPr'
    $id = $(if ($list) { (Get-WordChild $list 'numId') } )
    $id = $(if ($id) { $id.GetAttribute('w:val') } elseif ($known) { $known.List } else { '' })
    if ($id -and $id -ne '0') {
      $kind = 'li'
      $depth = $(if ($list) { Get-WordChild $list 'ilvl' })
      if ($depth) { $level = [int]$depth.GetAttribute('w:val') }
      $numbered = [bool]$word.Numbered["${id}:$level"]
    }
  }
  if ($text.Trim()) { [void]$word.Blocks.Add((New-Block $kind $text $html $level $numbered)) }
  foreach ($photo in $photos) { [void]$word.Blocks.Add((New-Block 'photo' -photo $photo)) }
}

function Read-WordText($node, $word, $pieces, $photos, [string]$link) {
  foreach ($child in $node.ChildNodes) {
    switch ($child.LocalName) {
      'hyperlink' {
        $target = $word.Links[$child.GetAttribute('r:id')]
        Read-WordText $child $word $pieces $photos $(if ($target) { Get-SafeLink $target } else { $link })
      }
      { $_ -in 'ins', 'moveTo', 'smartTag', 'sdt', 'sdtContent', 'fldSimple', 'customXml' } { Read-WordText $child $word $pieces $photos $link }
      'r' {
        $properties = Get-WordChild $child 'rPr'
        $style = Get-WordChild $properties 'rStyle'
        $look = $(if ($style -and $word.Styles[$style.GetAttribute('w:val')]) { $word.Styles[$style.GetAttribute('w:val')].Name })
        if (Test-WordSwitch $properties 'vanish') { continue }
        $bold = (Test-WordSwitch $properties 'b') -or $look -eq 'Strong'
        $italic = (Test-WordSwitch $properties 'i') -or $look -eq 'Emphasis'
        foreach ($item in $child.ChildNodes) {
          $text = ''
          switch ($item.LocalName) {
            't' { $text = $item.InnerText }
            'tab' { $text = ' ' }
            'br' { $text = $(if ($item.GetAttribute('w:type')) { ' ' } else { "`n" }) }
            'cr' { $text = "`n" }
            'noBreakHyphen' { $text = '-' }
            # Links can also be written as a "field": begin, the address, separate, the words, end.
            'instrText' { if ($null -ne $word.Field) { $word.Field += $item.InnerText } }
            'fldChar' {
              switch ($item.GetAttribute('w:fldCharType')) {
                'begin' { $word.Field = '' }
                'separate' { if ($word.Field -match 'HYPERLINK\s+"([^"]+)"') { $word.FieldLink = Get-SafeLink $Matches[1] }; $word.Field = $null }
                'end' { $word.Field = $null; $word.FieldLink = '' }
              }
            }
            { $_ -in 'footnoteReference', 'endnoteReference' } {
              if (-not $word.Told.Notes) { $word.Told.Notes = $true; Add-Note 'the site has no footnotes, so they were left out.' }
            }
            { $_ -in 'drawing', 'pict', 'AlternateContent' } { Read-WordPhoto $item $word $photos }
          }
          if ($text) {
            $href = $(if ($link) { $link } else { $word.FieldLink })
            [void]$pieces.Add([pscustomobject]@{ Text = $text; Bold = $bold; Italic = $italic; Link = $href; Look = "$bold$italic$href" })
          }
        }
      }
    }
  }
}

function Read-WordPhoto($node, $word, $photos) {
  # Word often saves the same thing twice: a new way, and an old way as "Fallback".
  if ($node.LocalName -eq 'AlternateContent') { $node = Get-WordChild $node 'Choice' }
  if (-not $node) { return }
  if ($node.GetElementsByTagName('w:txbxContent').Count) { Add-Note 'the text in a text box was left out. Write it as normal text.' }
  $about = $node.GetElementsByTagName('wp:docPr')
  $alt = $(if ($about.Count) { $about[0].GetAttribute('descr') } else { '' })
  $found = @($node.GetElementsByTagName('a:blip') | ForEach-Object { $_.GetAttribute('r:embed') }) + @($node.GetElementsByTagName('v:imagedata') | ForEach-Object { $_.GetAttribute('r:id') })
  foreach ($id in $found) {
    $target = $word.Links[$id]
    if ($target) {
      $bytes = $word.Parts[$(if ($target[0] -eq '/') { $target.TrimStart('/') } else { "word/$target" })]
      if ($bytes) { [void]$photos.Add(@{ Bytes = $bytes; Name = $target; Alt = $alt }) }
    }
  }
}

# ---------------------------------------------------------------- Reading Markdown

function Read-MarkdownFile([string]$path) {
  $bytes = [IO.File]::ReadAllBytes($path)
  try { $source = (New-Object Text.UTF8Encoding $false, $true).GetString($bytes) }
  catch { $source = [Text.Encoding]::GetEncoding(1252).GetString($bytes) } # an older Notepad
  $lines = $source.TrimStart([char]0xFEFF) -split "`r?`n"
  $blocks = New-Object Collections.ArrayList
  $paragraph = New-Object Collections.ArrayList

  $finish = {
    if ($paragraph.Count) {
      $html = -join ($paragraph | ForEach-Object { $(if ($_ -match '(  |\\)$') { (ConvertFrom-MarkdownText ($_ -replace '\\$', '').Trim()) + '<br>' } else { (ConvertFrom-MarkdownText $_.Trim()) + ' ' }) })
      [void]$blocks.Add((New-Block 'p' (($paragraph | ForEach-Object { $_.Trim() }) -join "`n") $html))
      $paragraph.Clear()
    }
  }
  $quote = $false # whether the previous line belonged to a quote
  foreach ($line in $lines) {
    $wasQuote = $quote
    $quote = $false
    if ($line -match '^\s*$') { & $finish; continue }
    if ($line -match '^\s{0,3}(#{1,6})\s+(.+?)\s*#*$') {
      & $finish
      $level, $words = $Matches[1].Length, $Matches[2]
      [void]$blocks.Add((New-Block 'h' $words (ConvertFrom-MarkdownText $words) $level))
    }
    elseif ($line -match '^\s{0,3}([-*_])(\s*\1){2,}\s*$') { & $finish; [void]$blocks.Add((New-Block 'line')) }
    elseif ($line -match '^\s*!\[(.*?)\]\((.+?)\)\s*$') {
      & $finish
      $alt, $name = $Matches[1], $Matches[2].Trim('<', '>')
      if ($name -match '^\d+$') {
        $photo = @{ Number = [int]$name; Alt = $alt } # a photo of the original
      }
      else {
        $file = Join-Path (Split-Path $path) ([Uri]::UnescapeDataString($name))
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { Stop-Import "the photo '$name' is not in the same folder as the article." }
        $photo = @{ Bytes = [IO.File]::ReadAllBytes($file); Name = $name; Alt = $alt; File = $file }
      }
      [void]$blocks.Add((New-Block 'photo' -photo $photo))
    }
    elseif ($line -match '^\s{0,3}>\s?(.*)$') {
      & $finish
      $words = $Matches[1]
      $quote = $words.Trim() -ne ''
      if ($quote -and $wasQuote) {
        $last = $blocks[$blocks.Count - 1]
        $last.Text += " $words"
        $last.Html += ' ' + (ConvertFrom-MarkdownText $words)
      }
      elseif ($quote) { [void]$blocks.Add((New-Block 'quote' $words (ConvertFrom-MarkdownText $words))) }
    }
    elseif ($line -match '^(\s*)([-*+]|\d{1,3}[.)])\s+(.+)$') {
      & $finish
      $words = $Matches[3]
      $level = [Math]::Min(2, [Math]::Floor($Matches[1].Replace("`t", '    ').Length / 2))
      [void]$blocks.Add((New-Block 'li' $words (ConvertFrom-MarkdownText $words) $level ($Matches[2] -match '\d')))
    }
    elseif ($line -match '^\s{2,}\S' -and -not $paragraph.Count -and $blocks.Count -and $blocks[$blocks.Count - 1].Kind -eq 'li') {
      $blocks[$blocks.Count - 1].Html += ' ' + (ConvertFrom-MarkdownText $line.Trim())
    }
    else { [void]$paragraph.Add($line) }
  }
  & $finish
  return $blocks.ToArray()
}

function ConvertFrom-MarkdownText([string]$text) {
  # Escaped signs and links step aside first, so that a _ or * in them is left alone.
  $aside = New-Object Collections.ArrayList
  $keep = { param($what) [void]$aside.Add($what); return [string][char](0xE000 + $aside.Count - 1) }
  $text = [regex]::Replace($text, '\\([\\`*_{}\[\]()#+\-.!>~|])', { param($m) & $keep (ConvertTo-Safe $m.Groups[1].Value) })
  $text = [regex]::Replace($text, '<(https?://[^\s>]+)>', { param($m) '[' + $m.Groups[1].Value + '](' + $m.Groups[1].Value + ')' })
  $text = ConvertTo-Safe $text
  $text = [regex]::Replace($text, '\[([^\]]+)\]\(((?:[^\s()]|\([^\s()]*\))+)(?:\s+&quot;.*?&quot;)?\)', {
      param($m)
      $link = Get-SafeLink $m.Groups[2].Value.Replace('&amp;', '&')
      if (-not $link) { return $m.Groups[1].Value }
      return (& $keep ('<a href="' + (ConvertTo-Safe $link) + '">')) + $m.Groups[1].Value + (& $keep '</a>')
    })
  $text = $text -replace '(\*\*|__)(?=\S)(.+?)(?<=\S)\1', '<strong>$2</strong>'
  $text = $text -replace '\*(?=\S)(.+?)(?<=\S)\*', '<em>$1</em>'
  $text = $text -replace '(?<!\w)_(?=\S)(.+?)(?<=\S)_(?!\w)', '<em>$1</em>'
  for ($i = $aside.Count - 1; $i -ge 0; $i--) { $text = $text.Replace([string][char](0xE000 + $i), $aside[$i]) }
  return $text
}

# ---------------------------------------------------------------- Understanding the article

# The details below the title, in English or Dutch.
$details = @{
  author = 'Author'; authors = 'Author'; auteur = 'Author'; auteurs = 'Author'
  section = 'Section'; rubriek = 'Section'; language = 'Language'; taal = 'Language'
  date = 'Date'; datum = 'Date'; subtitle = 'Subtitle'; ondertitel = 'Subtitle'
}

function Get-ArticleDate([string]$text) {
  if (-not $text -or $text -in 'today', 'vandaag') { return (Get-Date).Date }
  $date = [datetime]::MinValue
  $formats = [string[]]('yyyy-M-d', 'd-M-yyyy', 'd/M/yyyy', 'd.M.yyyy', 'd MMMM yyyy', 'd MMM yyyy', 'MMMM d, yyyy', 'MMM d, yyyy', 'MMMM d yyyy')
  foreach ($culture in 'en-US', 'nl-BE') {
    if ([datetime]::TryParseExact($text.Trim(), $formats, [Globalization.CultureInfo]$culture, 'None', [ref]$date)) { return $date }
  }
  Stop-Import "the date '$text' is not clear. Write it like 2027-01-15."
}

function Get-Slug([string]$title) {
  $plain = -join ($title.Normalize('FormD').ToCharArray() | Where-Object { [Globalization.CharUnicodeInfo]::GetUnicodeCategory($_) -ne 'NonSpacingMark' })
  $slug = (($plain.ToLowerInvariant() -replace "['$([char]0x2019)$([char]0x2018)]", '') -replace '[^a-z0-9]+', '-').Trim('-')
  if ($slug.Length -gt 80) { $slug = $slug.Substring(0, 81) -replace '-[^-]*$', '' }
  if (-not $slug) { Stop-Import 'the title needs at least one letter or number.' }
  return $slug
}

function Get-Shortened([string]$text, [int]$limit) {
  $text = ($text -replace '\s+', ' ').Trim()
  if ($text.Length -le $limit) { return $text }
  return ($text.Substring(0, $limit) -replace '\s+\S*$', '') + [char]0x2026
}

function Read-Article($file, $original) {
  $translation = $file.BaseName -match '\.(en|nl)$'
  if ($file.Extension -eq '.docx') { $blocks = @(Read-WordFile $file.FullName) }
  else { $blocks = @(Read-MarkdownFile $file.FullName) }
  if ($blocks.Count -lt 2) { Stop-Import 'the article is empty.' }

  $example = $blocks | Where-Object { $_.Text -match '^\[.*\]$' -or $_.Text -match ':\s*\[.*\]$' } | Select-Object -First 1
  if ($example) { Stop-Import "the example text '$($example.Text)' is still in the document. Replace it or delete it." }

  $article = @{
    File = $file; Values = @{}; Photos = @()
    Title = (($blocks[0].Text -replace '\s+', ' ') -replace '\*\*|__', '').Trim()
  }
  if ($blocks[0].Kind -notin 'title', 'h', 'p' -or $article.Title.Length -gt 150) { Stop-Import 'the document has to start with the title.' }

  # Below the title: the subtitle, and lines like "Author: ..."
  $at = 1
  while ($at -lt $blocks.Count) {
    $block = $blocks[$at]
    if ($block.Kind -eq 'subtitle') { $article.Values.Subtitle = $block.Text; $at++; continue }
    $lines = @($block.Text -split "`n" | Where-Object { $_.Trim() })
    $known = @($lines | Where-Object { $_ -match '^\W*(\w+)\W*?:\W*?\s*(.*)$' -and $details.ContainsKey($Matches[1].ToLowerInvariant()) })
    if ($block.Kind -ne 'p' -or -not $lines.Count -or $known.Count -ne $lines.Count) { break }
    foreach ($line in $lines) {
      [void]($line -match '^\W*(\w+)\W*?:\s*(.*)$')
      $article.Values[$details[$Matches[1].ToLowerInvariant()]] = $Matches[2].Trim('*', ' ')
    }
    $at++
  }
  $article.Body = @($blocks | Select-Object -Skip $at)

  $values = $article.Values
  if ($translation) { $values.Language = $file.BaseName.Substring($file.BaseName.Length - 2) }
  if ($original) {
    $article.Section, $article.Date, $article.Authors = $original.Section, $original.Date, $original.Authors
  }
  else {
    if ($values.Section -match '^(explained|uitgelegd)$') { $article.Section = 'explained' }
    elseif ($values.Section -match '^columns?$') { $article.Section = 'ideas' }
    else { Stop-Import 'the section is missing. Write "Section: Explained" or "Section: Column" below the title.' }
    $article.Date = Get-ArticleDate $values.Date
    $article.Authors = $(if ($values.Author) { $values.Author } else { $defaultAuthor })
  }
  if ($values.Language -match '^(en|english|engels)$') { $article.Language = 'en' }
  elseif ($values.Language -match '^(nl|dutch|nederlands)$') { $article.Language = 'nl' }
  else { Stop-Import 'the language is missing. Write "Language: English" or "Language: Dutch" below the title.' }

  $text = @($article.Body | Where-Object { $_.Kind -eq 'p' })
  if (-not $text.Count) { Stop-Import 'there is no text below the title and the details.' }
  $photos = @($article.Body | Where-Object { $_.Kind -eq 'photo' } | ForEach-Object { $_.Photo })
  $available = $(if ($original) { @($original.Body | Where-Object { $_.Kind -eq 'photo' }).Count } else { 0 })
  foreach ($photo in $photos) {
    if ($photo.ContainsKey('Number') -and ($photo.Number -lt 1 -or $photo.Number -gt $available)) { Stop-Import "photo $($photo.Number) does not exist in the original article." }
    if ($original -and $photo.Bytes) { Stop-Import 'a translation uses the photos of the original. Write them as ![what you see](1), ![what you see](2) and so on.' }
  }
  if ($article.Body[0].Kind -ne 'photo') { Stop-Import 'the photo at the top is missing. Every article starts with one, right before the text.' }
  $article.Subtitle = [string]$values.Subtitle
  $article.Description = $(if ($article.Subtitle) { $article.Subtitle } else { Get-Shortened $text[0].Text 160 })
  $words = ($article.Body | ForEach-Object { @($_.Text -split '\s+' | Where-Object { $_ }).Count } | Measure-Object -Sum).Sum
  $minutes = [Math]::Max(1, [Math]::Ceiling($words / 220))
  $article.ReadTime = "$minutes " + $(if ($article.Language -eq 'nl') { $(if ($minutes -eq 1) { 'minuut' } else { 'minuten' }) } else { $(if ($minutes -eq 1) { 'minute' } else { 'minutes' }) })

  $article.Slug = Get-Slug $article.Title
  $article.Path = "posts/$($article.Section)/$($article.Language)/$($article.Slug).html"
  # A corrected version of an article keeps the date on which it first appeared.
  if (-not $original -and $values.Date -in $null, '', 'today', 'vandaag') {
    $before = [IO.File]::ReadAllLines($listFile, $utf8) | Where-Object { $_.Contains("""$($article.Path)""") } | Select-Object -First 1
    if ($before -match '"pubDate":\s*"([\d-]+)"') { $article.Date = Get-ArticleDate $Matches[1] }
  }
  return $article
}

# ---------------------------------------------------------------- Photos

# Saves a photo in two sizes. Drawing it again also removes hidden data, such as where it was taken.
function Save-Photo($photo, [string]$folder, [string]$name, [switch]$Share) {
  $bytes = $photo.Bytes
  $signature = [BitConverter]::ToString($bytes, 0, [Math]::Min(12, $bytes.Length))
  $extension = switch -Regex ($signature) {
    '^89-50-4E-47' { 'png' }
    '^FF-D8' { 'jpg' }
    '^47-49-46-38' { 'gif' }
    '^52-49-46-46-.{12}57-45-42-50' { 'webp' }
    '^(42-4D|49-49-2A|4D-4D-00)' { 'jpg' }
    default { Stop-Import "the photo '$($photo.Name)' has a type that websites cannot show. Use a JPG or PNG." }
  }
  $directory = Join-Path $root $folder
  [void](New-Item $directory -ItemType Directory -Force)

  $image = $null
  if ($extension -in 'png', 'jpg') {
    try { $image = [Drawing.Image]::FromStream((New-Object IO.MemoryStream (, $bytes))) } catch { Add-Note "'$($photo.Name)' was kept in its original size." }
  }
  if (-not $image) {
    [IO.File]::WriteAllBytes((Join-Path $directory "$name.$extension"), $bytes)
    if ($Share) { return "$folder/$name.$extension" }
    return @{ Files = @(@{ Path = "$folder/$name.$extension"; Width = 0 }); Width = 0; Height = 0 }
  }
  try {
    # Phones store a turned photo as "on its side", with a note about how to hold it.
    if ($image.PropertyIdList -contains 274) {
      $note = $image.GetPropertyItem(274).Value # two bytes, one of them zero
      $turn = @{ 3 = 'Rotate180FlipNone'; 6 = 'Rotate90FlipNone'; 8 = 'Rotate270FlipNone' }[$note[0] + $note[1]]
      if ($turn) { $image.RotateFlip($turn) }
    }
    if ($Share) {
      # What people see when they share the link: always 1200 x 630, cut from the middle.
      $wide = [Math]::Min($image.Width, $image.Height * 1200 / 630)
      $high = $wide * 630 / 1200
      $cut = New-Object Drawing.RectangleF (($image.Width - $wide) / 2), (($image.Height - $high) / 2), $wide, $high
      Save-Drawing $image $cut 1200 630 (Join-Path $directory "$name.jpg")
      return "$folder/$name.jpg"
    }
    $whole = New-Object Drawing.RectangleF 0, 0, $image.Width, $image.Height
    $widths = @(@(800, 1600) | ForEach-Object { [Math]::Min($_, $image.Width) } | Select-Object -Unique)
    $files = foreach ($width in $widths) {
      $file = "$folder/$name-$width.$extension"
      Save-Drawing $image $whole $width ([Math]::Round($width * $image.Height / $image.Width)) (Join-Path $root $file)
      @{ Path = $file; Width = $width }
    }
    $largest = $widths[$widths.Count - 1]
    return @{ Files = @($files); Width = $largest; Height = [Math]::Round($largest * $image.Height / $image.Width) }
  }
  finally { $image.Dispose() }
}

function Save-Drawing($image, $part, [int]$width, [int]$height, [string]$path) {
  $canvas = New-Object Drawing.Bitmap $width, $height
  $pen = [Drawing.Graphics]::FromImage($canvas)
  try {
    if ($path -like '*.jpg') { $pen.Clear([Drawing.Color]::White) }
    $pen.InterpolationMode = 'HighQualityBicubic'
    $pen.PixelOffsetMode = 'HighQuality'
    $pen.DrawImage($image, (New-Object Drawing.RectangleF 0, 0, $width, $height), $part, 'Pixel')
    if ($path -like '*.png') { $canvas.Save($path, [Drawing.Imaging.ImageFormat]::Png); return }
    $quality = New-Object Drawing.Imaging.EncoderParameters 1
    $quality.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), ([long]84)
    $canvas.Save($path, ([Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }), $quality)
  }
  finally { $pen.Dispose(); $canvas.Dispose() }
}

function Get-PhotoHtml($saved, [string]$alt, [string]$sizes, [string]$more) {
  $html = '<img src="../../../' + $saved.Files[$saved.Files.Count - 1].Path + '"'
  if ($saved.Files.Count -gt 1) { $html += ' srcset="' + (($saved.Files | ForEach-Object { '../../../' + $_.Path + " $($_.Width)w" }) -join ', ') + '" sizes="' + $sizes + '"' }
  if ($saved.Width) { $html += " width=""$($saved.Width)"" height=""$($saved.Height)""" }
  return $html + ' alt="' + (ConvertTo-Safe $alt) + '"' + $more + '>'
}

# ---------------------------------------------------------------- Writing the page

function Get-BodyHtml($article) {
  $html = New-Object Collections.ArrayList
  $open = New-Object Collections.Stack # the lists that are still open
  # Whatever heading levels the writer used, the highest one becomes h2, because the title is h1.
  $top = ($article.Body | Where-Object { $_.Kind -eq 'h' } | Measure-Object Level -Minimum).Minimum
  $blocks = @($article.Body | Select-Object -Skip 1)
  $photo = 1

  for ($i = 0; $i -lt $blocks.Count; $i++) {
    $block = $blocks[$i]
    if ($block.Kind -eq 'li') {
      $tag = $(if ($block.Numbered) { 'ol' } else { 'ul' })
      while ($open.Count -gt $block.Level + 1 -or ($open.Count -eq $block.Level + 1 -and $open.Peek() -ne $tag)) { [void]$html.Add("</li></$($open.Pop())>") }
      if ($open.Count -eq $block.Level + 1) { [void]$html.Add('</li>') }
      while ($open.Count -lt $block.Level + 1) {
        [void]$html.Add("<$tag>")
        $open.Push($tag)
        if ($open.Count -lt $block.Level + 1) { [void]$html.Add('<li>') }
      }
      [void]$html.Add("<li>$($block.Html)")
      continue
    }
    while ($open.Count) { [void]$html.Add("</li></$($open.Pop())>") }

    switch ($block.Kind) {
      { $_ -in 'p', 'subtitle', 'title' } {
        # A last paragraph that is all italic is a note about the article, not part of the story.
        $note = $i -eq $blocks.Count - 1 -and $block.Html -match '^<em>((?!</em>).)*</em>$'
        [void]$html.Add($(if ($note) { '<p class="note">' } else { '<p>' }) + "$($block.Html)</p>")
      }
      'h' { $tag = 'h' + [Math]::Min(3, $block.Level - $top + 2); [void]$html.Add("<$tag>$($block.Html -replace '</?strong>', '')</$tag>") }
      'line' { [void]$html.Add('<hr>') }
      'quote' {
        $words = "<p>$($block.Html)</p>"
        while ($i + 1 -lt $blocks.Count -and $blocks[$i + 1].Kind -eq 'quote') { $i++; $words += "<p>$($blocks[$i].Html)</p>" }
        [void]$html.Add("<blockquote>$words</blockquote>")
      }
      'photo' {
        $saved = $article.Photos[$photo]
        $photo++
        $caption = ''
        if ($i + 1 -lt $blocks.Count -and $blocks[$i + 1].Kind -eq 'caption') { $i++; $caption = "<figcaption>$($blocks[$i].Html)</figcaption>" }
        [void]$html.Add('<figure>' + (Get-PhotoHtml $saved $block.Photo.Alt '(max-width: 760px) 100vw, 680px' ' loading="lazy"') + "$caption</figure>")
      }
      'caption' { if ($i) { [void]$html.Add("<p>$($block.Html)</p>") } } # the caption of the photo at the top is left out
    }
  }
  while ($open.Count) { [void]$html.Add("</li></$($open.Pop())>") }
  return (($html | ForEach-Object { "        $_" }) -join "`n") -replace "\n\s*</li>", '</li>'
}

# A translation uses the photos of the original.
function Save-Photos($article, $original) {
  $photos = @($article.Body | Where-Object { $_.Kind -eq 'photo' } | ForEach-Object { $_.Photo })
  foreach ($photo in $photos | Where-Object { -not $_.Alt }) { Add-Note 'a photo has no description (alt text) for people who cannot see it.' }
  if ($original) {
    $article.Photos = @($photos | ForEach-Object { $original.Photos[$_.Number - 1] })
    $article.Share = $original.Share
    return
  }
  $folder = "assets/img/posts/$($article.Slug)"
  if (Test-Path (Join-Path $root $folder)) { Remove-Item (Join-Path $root $folder) -Recurse }
  $article.Photos = @(for ($i = 0; $i -lt $photos.Count; $i++) { Save-Photo $photos[$i] $folder $(if ($i) { "photo-$i" } else { 'cover' }) })
  $article.Share = Save-Photo $photos[0] $folder 'share' -Share
}

function Write-Article($article, $other) {
  $culture = [Globalization.CultureInfo]$(if ($article.Language -eq 'nl') { 'nl-BE' } else { 'en-US' })
  $values = @{
    'title' = ConvertTo-Safe $article.Title
    'description' = ConvertTo-Safe $article.Description
    'url' = "$site/$($article.Path)"
    'share' = "$site/$($article.Share)"
    'subtitle' = $(if ($article.Subtitle) { '      <p class="subtitle">' + (ConvertTo-Safe $article.Subtitle) + "</p>`n" } else { '' })
    'authors' = ConvertTo-Safe $article.Authors
    'date' = $article.Date.ToString('yyyy-MM-dd', $invariant)
    'shown date' = $article.Date.ToString($(if ($article.Language -eq 'nl') { 'd MMM yyyy' } else { 'MMM d, yyyy' }), $culture)
    'reading time' = $article.ReadTime
    'cover' = Get-PhotoHtml $article.Photos[0] $article.Body[0].Photo.Alt '(max-width: 760px) 100vw, (max-width: 1500px) 90vw, 1240px' ' fetchpriority="high"'
    'body' = Get-BodyHtml $article
    'alternates' = ''
    'translation' = ''
  }
  if ($other) {
    foreach ($version in $article, $other) { $values['alternates'] += "  <link rel=""alternate"" hreflang=""$($version.Language)"" href=""$site/$($version.Path)"">`n" }
    $title = $(if ($other.Language -eq 'nl') { 'Lees dit verhaal in het Nederlands' } else { 'Read this story in English' })
    $values['translation'] = "      <a href=""../../../$($other.Path)"" hreflang=""$($other.Language)"" lang=""$($other.Language)"" title=""$title"">$($other.Language.ToUpperInvariant())</a>`n"
  }

  # In the template, {{Stories|Verhalen}} is English and Dutch, and {{title}} is one of the values above.
  $template = [IO.File]::ReadAllText((Join-Path $root 'scripts/article.html'), $utf8).Replace("`r", '')
  $page = [regex]::Replace($template, '\{\{(.*?)\}\}', {
      param($m)
      $what = $m.Groups[1].Value
      if ($what.Contains('|')) { return $what.Split('|')[[int]($article.Language -eq 'nl')] }
      return $values[$what]
    })
  $target = Join-Path $root $article.Path
  [void](New-Item (Split-Path $target) -ItemType Directory -Force)
  [IO.File]::WriteAllText($target, $page, $utf8)

  # The list of articles, newest first. An article with the same address is replaced.
  $entry = [ordered]@{
    title = $article.Title; slug = $article.Slug; language = $article.Language
    type = $(if ($article.Section -eq 'explained') { 'explained' } else { 'learned' }) # the backend calls columns "learned"
    pubDate = $values['date']; excerpt = $article.Description
    image = $article.Photos[0].Files[$article.Photos[0].Files.Count - 1].Path
    readTime = $article.ReadTime; path = $article.Path
  } | ConvertTo-Json -Compress
  $list = [IO.File]::ReadAllText($listFile, $utf8).Replace("`r", '') -split "`n" | Where-Object { -not $_.Contains("""$($article.Path)""") }
  $start = [array]::IndexOf($list, 'window.INSPIRE_LOCAL_POSTS = [')
  if ($start -lt 0) { Stop-Import "assets/data/posts-data.js does not look as expected." }
  $entries = @("  $entry") + @($list | Select-Object -Skip ($start + 1) | Where-Object { $_ -match '^\s*\{' } | ForEach-Object { $_.TrimEnd(',') })
  [IO.File]::WriteAllText($listFile, ((@($list | Select-Object -First ($start + 1)) -join "`n") + "`n" + ($entries -join ",`n") + "`n];`n"), $utf8)

  # The sitemap for search engines.
  $url = [regex]::Escape($values['url'])
  $map = [IO.File]::ReadAllText($sitemapFile, $utf8).Replace("`r", '') -replace "  <url>\n    <loc>$url</loc>\n(.*\n)*?  </url>\n", ''
  $map = $map.Replace('</urlset>', "  <url>`n    <loc>$($values['url'])</loc>`n    <lastmod>$(Get-Date -Format 'yyyy-MM-dd')</lastmod>`n  </url>`n</urlset>")
  [IO.File]::WriteAllText($sitemapFile, $map, $utf8)
  Write-Host "  Page: $($article.Path)" -ForegroundColor Green
}

# ---------------------------------------------------------------- GitHub

function Invoke-Git {
  $output = & git -C $root @args
  if ($LASTEXITCODE -ne 0) { Stop-Import "git $($args[0]) did not work. The message above says why." }
  return $output
}

function Publish-Articles($articles, [string]$branch) {
  $title = 'Add article: ' + $articles[0].Title.Replace('"', "'")
  Invoke-Git add --all posts assets/img/posts assets/data/posts-data.js sitemap.xml
  if (-not (Invoke-Git status --porcelain)) { Stop-Import 'this article is already on the site, exactly like this.' }
  Invoke-Git commit --quiet -m $title
  Invoke-Git push --quiet --force-with-lease -u origin $branch
  if (Get-Command gh -ErrorAction SilentlyContinue) {
    Push-Location $root
    try { & gh pr create --base main --head $branch --title $title --body (($articles | ForEach-Object { "- $site/$($_.Path)" }) -join "`n") } finally { Pop-Location }
    if ($LASTEXITCODE -eq 0) { return }
  }
  $repository = (Invoke-Git remote get-url origin) -replace '^.*github\.com[:/]', '' -replace '\.git$', ''
  Write-Host "Open this page to finish: https://github.com/$repository/compare/main...${branch}?expand=1"
}

# ---------------------------------------------------------------- The steps

[void](New-Item $inbox, $archive -ItemType Directory -Force)
$files = @(Get-ChildItem $inbox -File | Where-Object { $_.Name -notlike '~$*' -and $_.Name -notlike '.*' })
$written = @($files | Where-Object { $_.Extension -in '.docx', '.md' })
foreach ($file in $files) {
  if ($file.Extension -in '.doc', '.odt', '.rtf', '.pages', '.pdf', '.txt') { Add-Note "'$($file.Name)' was skipped. Open it in Word and save it as .docx." }
}
if (-not $written.Count) {
  Write-Host "There is no article in $inbox. Put a Word file there first."
  exit 0
}

function Undo-Changes {
  Invoke-Git checkout --quiet -- .
  Invoke-Git clean --quiet -fd posts assets/img/posts
  Invoke-Git checkout --quiet main
  Invoke-Git branch --quiet -D $branch
}

$branch = ''
$current = ''
try {
  # First read everything, so that a mistake in a document changes nothing on the site.
  $translations = @($written | Where-Object { $_.BaseName -match '\.(en|nl)$' })
  $articles = @(foreach ($file in $written | Where-Object { $_ -notin $translations }) {
      $current = $file.Name
      Write-Host "Reading '$current'"
      Read-Article $file $null
    })
  $versions = @{} # for every translated article: the other language
  foreach ($file in $translations) {
    $current = $file.Name
    Write-Host "Reading '$current'"
    $original = $articles | Where-Object { $_.File.BaseName -eq ($file.BaseName -replace '\.(en|nl)$', '') } | Select-Object -First 1
    if (-not $original) { Stop-Import 'this is a translation, but the original is not in the folder.' }
    $translation = Read-Article $file $original
    if ($translation.Language -eq $original.Language) { Stop-Import 'the translation has the same language as the original.' }
    $versions[$file.FullName] = $original
    $versions[$original.File.FullName] = $translation
    $articles += $translation
  }

  if (-not $LocalOnly) {
    $current = 'git'
    if (Invoke-Git status --porcelain) { Stop-Import 'the website folder has changes that are not saved in git yet. Save or undo those first.' }
    Invoke-Git fetch --quiet origin main
    $name = 'article/' + $articles[0].Slug
    Invoke-Git checkout --quiet -B $name origin/main
    $branch = $name
  }

  foreach ($article in $articles) {
    $current = $article.File.Name
    Save-Photos $article $(if ($article.File.BaseName -match '\.(en|nl)$') { $versions[$article.File.FullName] })
  }
  foreach ($article in $articles) {
    $current = $article.File.Name
    Write-Article $article $versions[$article.File.FullName]
  }
  if ($LocalOnly) { exit 0 }

  foreach ($article in $articles) { Invoke-Item (Join-Path $root $article.Path) }
  if ((Read-Host "`nThe page is open in your browser. Send it to GitHub? (y/n)") -notmatch '^[yj]') {
    Undo-Changes
    Write-Host 'Nothing was sent. Your document is still in writing/articles.'
    exit 0
  }
  Publish-Articles $articles $branch
  $branch = ''
  Invoke-Git checkout --quiet main
  $done = @($articles | ForEach-Object { $_.File.FullName }) + @($articles | ForEach-Object { $_.Body } | Where-Object { $_.Photo.File } | ForEach-Object { $_.Photo.File })
  foreach ($file in $done | Select-Object -Unique) { Move-Item -LiteralPath $file $archive -Force }
  Write-Host "`nDone. The article goes live when the pull request is merged." -ForegroundColor Green
}
catch {
  Write-Host "`nStopped at '$current': $($_.Exception.Message)" -ForegroundColor Red
  if ($_.Exception -isnot [InvalidOperationException]) { Write-Host $_.ScriptStackTrace }
  if ($branch) { Undo-Changes; Write-Host 'The website was put back as it was.' }
  exit 1
}
