<#
  File role: Scans posts/incoming for freshly dropped Beehiiv HTML exports and turns
  each one into a finished article page, with no interactive prompts.
  Project relation: Replaces import-beehiiv-post.ps1. Type and language come from
  which posts/incoming/<type>/<lang> folder a file was dropped into, rather than
  being typed in. Downloads cover/inline images into the repo instead of linking to
  Beehiiv's own URLs, strips Beehiiv's inline style/class bloat, and finishes by
  opening a pull request instead of pushing straight to the branch GitHub Pages
  serves.
#>

param(
  [switch]$SkipPullRequest
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$postsDataPath = Join-Path $repoRoot 'assets\data\posts.json'
$authorsDataPath = Join-Path $repoRoot 'assets\data\authors.json'
$incomingRoot = Join-Path $repoRoot 'posts\incoming'
$syncPostsManifestScriptPath = Join-Path $PSScriptRoot 'sync-posts-manifest.ps1'

$TypeDirectories = @('explained', 'ideas')
$LanguageDirectories = @('en', 'nl')

function Set-ContentUtf8NoBom {
  param(
    [string]$Path,
    [string]$Value
  )

  # Windows PowerShell 5.1's `Set-Content -Encoding UTF8` (what process-new-posts.cmd
  # actually invokes) always prepends a BOM, unlike pwsh Core's UTF8 default. That BOM
  # then leaks into posts.json/posts-data.js and breaks strict JSON parsers reading
  # them. Write via .NET directly so the file is BOM-free on either PowerShell edition.
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $Value, $utf8NoBom)
}

function Get-PostsManifestEntries {
  if (-not (Test-Path $postsDataPath)) {
    return @()
  }

  $raw = Get-Content -Path $postsDataPath -Raw
  if ([string]::IsNullOrWhiteSpace($raw)) {
    return @()
  }

  return @($raw | ConvertFrom-Json)
}

function Convert-ToSlug {
  param([string]$Value)

  $slug = $Value.ToLowerInvariant()
  $slug = $slug -replace '[^a-z0-9]+', '-'
  $slug = $slug.Trim('-')

  if ([string]::IsNullOrWhiteSpace($slug)) {
    throw 'Unable to generate a slug from the title.'
  }

  return $slug
}

function Resolve-PostSlug {
  param(
    [string]$Title,
    [string]$Language,
    [string]$Type
  )

  $baseSlug = Convert-ToSlug $Title
  $posts = Get-PostsManifestEntries

  $candidateSlug = $baseSlug
  $suffix = 2

  while ($true) {
    $postPath = Join-Path $repoRoot "posts\$Type\$Language\$candidateSlug.html"
    $rawPostPath = Join-Path $repoRoot "posts\raw\$Type\$Language\$candidateSlug-raw.html"
    $existingBySlug = $posts | Where-Object {
      $_.language -eq $Language -and $_.slug -eq $candidateSlug
    } | Select-Object -First 1

    $slugIsAvailable = (-not $existingBySlug) -and (-not (Test-Path $postPath)) -and (-not (Test-Path $rawPostPath))
    if ($slugIsAvailable) {
      return $candidateSlug
    }

    $candidateSlug = "$baseSlug-$suffix"
    $suffix += 1
  }
}

function Format-DisplayDate {
  param(
    [string]$Value,
    [string]$Language = 'en'
  )

  if ([string]::IsNullOrWhiteSpace($Value)) {
    return ''
  }

  try {
    $date = [datetime]$Value
    if ($Language -eq 'nl') {
      return $date.ToString('d MMM yyyy', [System.Globalization.CultureInfo]::GetCultureInfo('nl-BE'))
    }

    return $date.ToString('MMM d, yyyy', [System.Globalization.CultureInfo]::InvariantCulture)
  }
  catch {
    return $Value
  }
}

function Get-LocalizedArticleCopy {
  param(
    [string]$Language,
    [string]$Type
  )

  if ($Language -eq 'nl') {
    return @{
      Archive = 'Verhalen'
      MoreStories = 'Meer verhalen'
      Subscribe = 'Schrijf je in'
      JoinTitle = 'Mis de volgende niet.'
      EmailPlaceholder = 'Je e-mailadres'
      TypeLabel = if ($Type -eq 'explained') { 'Uitgelegd' } else { 'Columns' }
      SourceLabel = 'Originele bron'
      PlaceholderBody = '<p>Plaats hier de opgeschoonde artikeltekst.</p>'
    }
  }

  return @{
    Archive = 'Stories'
    MoreStories = 'More stories'
    Subscribe = 'Subscribe'
    JoinTitle = 'Don&rsquo;t miss the next one.'
    EmailPlaceholder = 'Your email address'
    TypeLabel = if ($Type -eq 'explained') { 'Explained' } else { 'Columns' }
    SourceLabel = 'Original source'
    PlaceholderBody = '<p>Paste the cleaned article body here.</p>'
  }
}

function Decode-Html {
  param([string]$Value)

  if ($null -eq $Value) {
    return ''
  }

  return [System.Net.WebUtility]::HtmlDecode($Value.Trim())
}

function Get-RegexValue {
  param(
    [string]$InputText,
    [string]$Pattern
  )

  $match = [regex]::Match($InputText, $Pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Singleline)
  if ($match.Success) {
    return Decode-Html $match.Groups[1].Value
  }

  return ''
}

function Get-RegexValues {
  param(
    [string]$InputText,
    [string]$Pattern
  )

  $matches = [regex]::Matches($InputText, $Pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Singleline)
  $values = @()

  foreach ($match in $matches) {
    if ($match.Success) {
      $values += $match.Groups[1].Value
    }
  }

  return $values
}

function Remove-HtmlNodes {
  param(
    [string]$Html,
    [string[]]$Tags
  )

  $cleaned = $Html
  foreach ($tag in $Tags) {
    $pattern = "<$tag\b[^>]*>.*?</$tag>"
    $cleaned = [regex]::Replace(
      $cleaned,
      $pattern,
      '',
      [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Singleline
    )
  }

  return $cleaned
}

function Remove-Attributes {
  param([string]$Html)

  # Strip Beehiiv/Typedream's inline style + class soup (the '--wt-*' custom
  # property clutter that bloated every imported post) along with data-*/aria-*/
  # on*/translations attributes. The site's own .article-body CSS already styles
  # imported articles, so none of this is needed.
  $attributePattern = '(style|class|data-[\w-]+|aria-[\w-]+|on\w+|translations)'
  $withoutDouble = [regex]::Replace($Html, "\s$attributePattern=`"[^`"]*`"", '', 'IgnoreCase')
  $withoutSingle = [regex]::Replace($withoutDouble, "\s$attributePattern='[^']*'", '', 'IgnoreCase')
  return $withoutSingle
}

function Test-UnsafeUrl {
  param([string]$Value)

  # Decode entities and drop whitespace/control characters first: browsers
  # ignore them inside a URL scheme, so "jav&#x61;script:" or "java<TAB>script:"
  # would otherwise slip past the check. Inline raster data: images are fine.
  $decoded = [System.Net.WebUtility]::HtmlDecode([string]$Value)
  $compact = [regex]::Replace($decoded, '[\x00-\x20]', '').ToLowerInvariant()
  if ($compact -match '^data:image/(png|jpe?g|gif|webp|avif)[;,]') {
    return $false
  }

  return $compact -match '^(javascript|vbscript|data):'
}

function Remove-UnsafeMarkup {
  param([string]$Html)

  # Security pass over the imported body, separate from the cosmetic
  # Remove-Attributes cleanup. Runs per tag, and each pattern consumes quoted
  # attribute values as a unit first (group 1, returned untouched), so text
  # inside an alt or a URL is never mistaken for an attribute.
  $quoted = '"[^"]*"|''[^'']*'''
  $attrValue = '(?:"[^"]*"|''[^'']*''|[^\s"''=<>`]+)'
  $tagPattern = '<[a-zA-Z][^\s/>]*(?:"[^"]*"|''[^'']*''|[^''">])*>'

  # Any leftover opening/closing tag of an element that can run script, load
  # other documents, or restyle/redirect the page - including unclosed ones the
  # paired Remove-HtmlNodes pass can't match.
  $cleaned = [regex]::Replace($Html, '(?i)</?(script|noscript|iframe|object|embed|style|template|svg|math|frameset|frame|applet|link|meta|base|form|input|button|textarea|select)\b(?:"[^"]*"|''[^'']*''|[^''">])*>', '')

  return [regex]::Replace($cleaned, $tagPattern, {
    param($tagMatch)

    # Event handlers in every form: quoted, unquoted, spaced around "=", or
    # separated from the tag name by "/" instead of whitespace.
    $tag = [regex]::Replace($tagMatch.Value, '(?i)(' + $quoted + ')|[\s/]+on\w+(?:\s*=\s*' + $attrValue + ')?', {
      param($match)
      if ($match.Groups[1].Success) { return $match.Value }
      return ' '
    })

    # javascript:/vbscript:/data: URLs in anything that navigates or loads.
    return [regex]::Replace($tag, '(?i)(' + $quoted + ')|[\s/]+(?:href|src|srcset|action|formaction|xlink:href|poster|background)\s*=\s*(' + $attrValue + ')', {
      param($match)
      if ($match.Groups[1].Success) { return $match.Value }
      if (Test-UnsafeUrl ($match.Groups[2].Value.Trim('"', "'"))) { return ' ' }
      return $match.Value
    })
  })
}

function Convert-PullQuotes {
  param([string]$Html)

  # Typedream/Beehiiv renders a pull-quote as a "❝" glyph div followed by a
  # sibling div wrapping the quote's own <p>, nested inside two
  # 'dream-post-content-blockquoteFigure' wrappers and one
  # 'dream-post-content-quote' wrapper. None of that survives Remove-Attributes,
  # so without this the quote becomes a plain, unstyled paragraph with a stray
  # ❝ character sitting next to it instead of a styled .article-body blockquote.
  # Must run before Remove-Attributes strips the classes this pattern matches on.
  $pattern = '(?is)<div\b[^>]*class="[^"]*dream-post-content-blockquoteFigure[^"]*"[^>]*>\s*' +
             '<div\b[^>]*class="[^"]*dream-post-content-blockquoteFigure[^"]*"[^>]*>\s*' +
             '<div\b[^>]*class="[^"]*dream-post-content-quote[^"]*"[^>]*>\s*' +
             '<div\b[^>]*>\s*❝\s*</div>\s*' +
             '<div\b[^>]*>(?<inner>.*?)</div>\s*' +
             '</div>\s*</div>\s*</div>'

  return [regex]::Replace($Html, $pattern, { param($match) '<blockquote>' + $match.Groups['inner'].Value + '</blockquote>' })
}

function Simplify-PictureElements {
  param([string]$Html)

  # Beehiiv/Typedream wraps inline photos in <picture><source srcset="...">...<img src="...">
  # </picture> so their own CDN can serve resized variants per breakpoint. Import-ArticleImages
  # only downloads and rewrites plain <img src>, so those <source srcset> variants were being
  # left pointed at Beehiiv's CDN even after the "local copy" of the image was downloaded - the
  # browser would still fetch the hotlinked one on a matching media query. We don't run our own
  # resizing CDN, so just drop the <source> variants and keep the single fallback <img>, which
  # Import-ArticleImages then downloads and rewrites like any other body image.
  return [regex]::Replace($Html, '(?is)<picture\b[^>]*>.*?(<img\b[^>]*/?>).*?</picture>', '$1')
}

function Collapse-EmptyDivs {
  param([string]$Html)

  # Typedream divider/spacer widgets (e.g. <div class="_7pt7ks0"><div class="_7pt7ks1"></div></div>)
  # carry no content of their own - all their visual effect comes from the style/class
  # attributes Remove-Attributes strips - so once stripped they're just dead empty
  # <div></div> wrappers left behind in the article body. Collapse them out, repeating
  # since removing an inner empty div can leave its now-empty parent behind too.
  $previous = $null
  $current = $Html
  while ($current -ne $previous) {
    $previous = $current
    $current = [regex]::Replace($current, '<div>\s*</div>', '', 'IgnoreCase')
  }

  return $current
}

function Normalize-ArticleHtml {
  param([string]$Html)

  if ([string]::IsNullOrWhiteSpace($Html)) {
    return ''
  }

  $cleaned = Remove-HtmlNodes -Html $Html -Tags @('script', 'noscript', 'form', 'button', 'header', 'footer', 'nav', 'iframe', 'object', 'style', 'template', 'svg', 'math', 'frameset', 'applet')
  $cleaned = [regex]::Replace($cleaned, '<!--.*?-->', '', 'Singleline')
  $cleaned = Convert-PullQuotes -Html $cleaned
  $cleaned = Simplify-PictureElements -Html $cleaned
  $cleaned = Remove-Attributes -Html $cleaned
  $cleaned = Remove-UnsafeMarkup -Html $cleaned
  $cleaned = Collapse-EmptyDivs -Html $cleaned
  $cleaned = $cleaned -replace '&nbsp;', ' '
  $cleaned = [regex]::Replace($cleaned, '(?is)<(section|div)\b[^>]*>\s*<h[2-4][^>]*>\s*Keep Reading\s*</h[2-4]>\s*.*?</\1>', '')
  $cleaned = [regex]::Replace($cleaned, '(?is)<(section|div)\b[^>]*(recommendedPosts|postComments|comments?)[^>]*>.*?</\1>', '')
  $cleaned = [regex]::Replace($cleaned, '(?is)<(section|div)\b[^>]*>\s*.*?(Add your comment|Load more|View more)\s*.*?</\1>', '')
  foreach ($marker in @('>Keep Reading<', 'Keep Reading', 'Add your comment', 'Load more', 'View more')) {
    $markerIndex = $cleaned.IndexOf($marker, [System.StringComparison]::OrdinalIgnoreCase)
    if ($markerIndex -gt 0) {
      $cutIndex = $cleaned.LastIndexOf('<div', $markerIndex, [System.StringComparison]::OrdinalIgnoreCase)
      if ($cutIndex -lt 0) {
        $cutIndex = $cleaned.LastIndexOf('<section', $markerIndex, [System.StringComparison]::OrdinalIgnoreCase)
      }
      if ($cutIndex -gt 0) {
        $cleaned = $cleaned.Substring(0, $cutIndex)
      }
      else {
        $cleaned = $cleaned.Substring(0, $markerIndex)
      }
    }
  }
  $genericRecommendedIndex = $cleaned.IndexOf('<div class="relative flex flex-col"', [System.StringComparison]::OrdinalIgnoreCase)
  if ($genericRecommendedIndex -gt 0) {
    $cleaned = $cleaned.Substring(0, $genericRecommendedIndex)
  }
  $cleaned = [regex]::Replace($cleaned, '\n\s*\n+', "`n", 'Singleline')
  $cleaned = $cleaned.Trim()

  return $cleaned
}

function Get-LongestMatchValue {
  param(
    [string]$Html,
    [string[]]$Patterns
  )

  $bestValue = ''

  foreach ($pattern in $Patterns) {
    $match = [regex]::Match($Html, $pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Singleline)
    if ($match.Success) {
      $value = $match.Groups[1].Value.Trim()
      if ($value.Length -gt $bestValue.Length) {
        $bestValue = $value
      }
    }
  }

  return $bestValue
}

function Extract-ArticleBody {
  param([string]$Html)

  $htmlWithoutScripts = Remove-HtmlNodes -Html $Html -Tags @('script', 'noscript')
  $bodyStart = $htmlWithoutScripts.IndexOf('<body', [System.StringComparison]::OrdinalIgnoreCase)
  if ($bodyStart -ge 0) {
    $htmlWithoutScripts = $htmlWithoutScripts.Substring($bodyStart)
  }

  $beehiivStartMarker = 'id="content-blocks"'
  $beehiivStartIndex = $htmlWithoutScripts.IndexOf($beehiivStartMarker, [System.StringComparison]::OrdinalIgnoreCase)
  if ($beehiivStartIndex -ge 0) {
    $tagStart = $htmlWithoutScripts.LastIndexOf('<', $beehiivStartIndex)
    if ($tagStart -ge 0) {
      $endCandidates = @()
      # Deliberately excludes '>Keep Reading<' here: that text sits deep inside
      # nested spans of its own heading, so cutting the coarse fragment there
      # truncates mid-tag. Normalize-ArticleHtml removes the Keep Reading widget
      # afterwards by searching backward for its enclosing <div>, which needs the
      # fragment to still include that whole block.
      foreach ($marker in @('id="bh-comments"', 'recommendedPosts', '<footer', '</main>')) {
        $markerIndex = $htmlWithoutScripts.IndexOf($marker, $beehiivStartIndex, [System.StringComparison]::OrdinalIgnoreCase)
        if ($markerIndex -gt $beehiivStartIndex) {
          $endCandidates += $markerIndex
        }
      }

      if ($endCandidates.Count -gt 0) {
        $fragmentEnd = ($endCandidates | Measure-Object -Minimum).Minimum
        $body = $htmlWithoutScripts.Substring($tagStart, $fragmentEnd - $tagStart)
        $body = Normalize-ArticleHtml -Html $body
        if (-not [string]::IsNullOrWhiteSpace($body)) {
          return $body
        }
      }
    }
  }

  $candidatePatterns = @(
    '<article\b[^>]*>(.*?)</article>',
    '<main\b[^>]*>(.*?)</main>',
    '<div\b[^>]*class="[^"]*(?:entry-content|post-content|article-content|newsletter-body|content-body|content|markup|prose)[^"]*"[^>]*>(.*?)</div>',
    '<section\b[^>]*class="[^"]*(?:entry-content|post-content|article-content|newsletter-body|content-body|content|markup|prose)[^"]*"[^>]*>(.*?)</section>',
    '<body\b[^>]*>(.*?)</body>'
  )

  $body = Get-LongestMatchValue -Html $Html -Patterns $candidatePatterns
  $body = Normalize-ArticleHtml -Html $body

  if ([string]::IsNullOrWhiteSpace($body)) {
    return ''
  }

  $blockTagMatch = [regex]::Match($body, '<(p|h2|h3|ul|ol|blockquote|figure|img)\b', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
  if (-not $blockTagMatch.Success) {
    $textOnly = Decode-Html ([regex]::Replace($body, '<[^>]+>', ' '))
    $textOnly = [regex]::Replace($textOnly, '\s+', ' ').Trim()
    if ($textOnly) {
      return "<p>$([System.Security.SecurityElement]::Escape($textOnly))</p>"
    }
  }

  return $body
}

function Get-UniqueNonEmptyValues {
  param([string[]]$Values)

  $seen = @{}
  $result = @()

  foreach ($value in $Values) {
    $clean = Decode-Html $value
    if ([string]::IsNullOrWhiteSpace($clean)) {
      continue
    }

    $key = $clean.Trim().ToLowerInvariant()
    if (-not $seen.ContainsKey($key)) {
      $seen[$key] = $true
      $result += $clean.Trim()
    }
  }

  return @($result)
}

function Extract-SecondAuthorName {
  param([string]$Html)

  foreach ($pattern in @(
    'Inspired by[^A-Za-z]+([^"<\r\n]+)',
    '"text":"Inspired by[^A-Za-z]+([^"]+)"'
  )) {
    $name = Get-RegexValue -InputText $Html -Pattern $pattern
    if (-not [string]::IsNullOrWhiteSpace($name)) {
      $name = $name.Trim()
      if ($name -match '^[A-Z][a-z]+$') {
        $expandedName = Get-RegexValue -InputText $Html -Pattern ($name + '\s+([A-Z][a-z]+)\s+was\b')
        if ($expandedName) {
          return "$name $expandedName"
        }
      }
      return $name
    }
  }

  return ''
}

function Extract-HtmlMetadata {
  param(
    [string]$Html,
    [string]$Type
  )

  $metaTitle = Get-RegexValue -InputText $Html -Pattern '<meta[^>]+property="og:title"[^>]+content="([^"]+)"'
  if (-not $metaTitle) {
    $metaTitle = Get-RegexValue -InputText $Html -Pattern '<title>(.*?)</title>'
  }
  $metaTitle = $metaTitle -replace '\s+\|\s+beehiiv.*$', ''
  $metaTitle = $metaTitle -replace '\s+\|\s+INSPIRE.*$', ''

  $metaDescription = Get-RegexValue -InputText $Html -Pattern '<meta[^>]+(?:name|property)="(?:description|og:description)"[^>]+content="([^"]+)"'
  $metaImage = Get-RegexValue -InputText $Html -Pattern '<meta[^>]+property="og:image"[^>]+content="([^"]+)"'
  $metaCanonical = Get-RegexValue -InputText $Html -Pattern '<link[^>]+rel="canonical"[^>]+href="([^"]+)"'
  $metaDate = Get-RegexValue -InputText $Html -Pattern '<meta[^>]+property="article:published_time"[^>]+content="([^"]+)"'
  if (-not $metaDate) {
    $metaDate = Get-RegexValue -InputText $Html -Pattern '"datePublished":"([^"]+)"'
  }
  $schemaAuthor = Get-RegexValue -InputText $Html -Pattern '"author":\{"@type":"Person","name":"([^"]+)"'
  $metaAuthor = Get-RegexValue -InputText $Html -Pattern '<meta[^>]+name="author"[^>]+content="([^"]+)"'
  if (-not $metaAuthor) {
    $metaAuthor = $schemaAuthor
  }
  $metaAuthors = @($metaAuthor)
  if ($Type -eq 'explained') {
    $secondAuthorName = Extract-SecondAuthorName -Html $Html
    if ($secondAuthorName) {
      $metaAuthors += $secondAuthorName
    }
  }
  $metaAuthors = Get-UniqueNonEmptyValues -Values $metaAuthors
  $metaReadTime = Get-RegexValue -InputText $Html -Pattern '"estimated_reading_time_display":"([^"]+)"'

  if ($metaDate.Length -ge 10) {
    $metaDate = $metaDate.Substring(0, 10)
  }

  return @{
    Title = $metaTitle
    Excerpt = $metaDescription
    Image = $metaImage
    SourceUrl = $metaCanonical
    Date = $metaDate
    Author = if ($metaAuthors.Count) { $metaAuthors[0] } else { '' }
    Authors = @($metaAuthors)
    ReadTime = $metaReadTime
  }
}

function Load-AuthorProfiles {
  if (-not (Test-Path $authorsDataPath)) {
    return @()
  }

  $raw = Get-Content -Path $authorsDataPath -Raw
  if ([string]::IsNullOrWhiteSpace($raw)) {
    return @()
  }

  return @($raw | ConvertFrom-Json)
}

function Save-AuthorProfiles {
  param([array]$Profiles)

  Set-ContentUtf8NoBom -Path $authorsDataPath -Value (ConvertTo-Json -InputObject @($Profiles) -Depth 6)
}

function Ensure-AuthorProfiles {
  param([string[]]$Authors)

  $profiles = Load-AuthorProfiles
  $updated = $false

  foreach ($authorName in $Authors) {
    if ([string]::IsNullOrWhiteSpace($authorName)) {
      continue
    }

    $existing = $profiles | Where-Object { $_.name -eq $authorName } | Select-Object -First 1
    if (-not $existing) {
      $profiles += [PSCustomObject]@{
        name = $authorName
        slug = Convert-ToSlug $authorName
        avatarUrl = ''
        profileUrl = ''
        email = ''
        linkedin = ''
        instagram = ''
        x = ''
        website = ''
        note = ''
      }
      $updated = $true
    }
  }

  if ($updated -or -not (Test-Path $authorsDataPath)) {
    Save-AuthorProfiles -Profiles $profiles
  }

  return @($profiles)
}

function Get-PrimaryAuthorLink {
  param($Profile)

  foreach ($key in @('profileUrl', 'website', 'linkedin', 'instagram', 'x', 'email')) {
    $value = $Profile.$key
    if (-not [string]::IsNullOrWhiteSpace($value)) {
      if ($key -eq 'email' -and $value -notmatch '^mailto:') {
        return "mailto:$value"
      }
      return $value
    }
  }

  return ''
}

function Get-AuthorSocialLinksHtml {
  param($Profile)

  if ($null -eq $Profile) {
    return ''
  }

  $links = @()
  $socialMap = @(
    @{ Key = 'linkedin'; Label = 'LinkedIn' },
    @{ Key = 'instagram'; Label = 'Instagram' },
    @{ Key = 'x'; Label = 'X' },
    @{ Key = 'website'; Label = 'Website' },
    @{ Key = 'email'; Label = 'Email' }
  )

  foreach ($item in $socialMap) {
    $value = $Profile.($item.Key)
    if ([string]::IsNullOrWhiteSpace($value)) {
      continue
    }

    if ($item.Key -eq 'email' -and $value -notmatch '^mailto:') {
      $value = "mailto:$value"
    }

    $escapedUrl = [System.Security.SecurityElement]::Escape($value)
    $links += '<a href="' + $escapedUrl + '" target="_blank" rel="noopener noreferrer">' + $item.Label + '</a>'
  }

  if (-not $links.Count) {
    return ''
  }

  return '<span class="article-social-links">' + ($links -join '') + '</span>'
}

function Get-AuthorsMarkup {
  param(
    [string[]]$Authors,
    [array]$Profiles
  )

  $authorItems = @()
  $allSocials = @()
  $avatarItems = @()

  foreach ($authorName in $Authors) {
    $profile = $Profiles | Where-Object { $_.name -eq $authorName } | Select-Object -First 1
    $primaryLink = if ($profile) { Get-PrimaryAuthorLink -Profile $profile } else { '' }
    $escapedName = [System.Security.SecurityElement]::Escape($authorName)
    $avatarUrl = ''
    if ($profile -and $profile.PSObject.Properties.Name -contains 'avatarUrl') {
      $avatarUrl = $profile.avatarUrl
    }

    if ($primaryLink) {
      $escapedLink = [System.Security.SecurityElement]::Escape($primaryLink)
      $authorItems += '<a class="article-author-link" href="' + $escapedLink + '" target="_blank" rel="noopener noreferrer">' + $escapedName + '</a>'
    }
    else {
      $authorItems += '<span class="article-author-name">' + $escapedName + '</span>'
    }

    $socialHtml = Get-AuthorSocialLinksHtml -Profile $profile
    if ($socialHtml) {
      $allSocials += '<span class="article-author-social-group"><span class="article-author-social-name">' + $escapedName + '</span>' + $socialHtml + '</span>'
    }

    if (-not [string]::IsNullOrWhiteSpace($avatarUrl)) {
      $escapedAvatarUrl = [System.Security.SecurityElement]::Escape($avatarUrl)
      $avatarItems += '<span class="article-author-avatar"><img src="' + $escapedAvatarUrl + '" alt="' + $escapedName + '" loading="lazy"></span>'
    }
    else {
      $initials = (($authorName -split '\s+') | Where-Object { $_ } | ForEach-Object { $_.Substring(0, 1).ToUpperInvariant() })
      $initialsText = [System.Security.SecurityElement]::Escape((($initials | Select-Object -First 2) -join ''))
      $avatarItems += '<span class="article-author-avatar article-author-avatar-fallback">' + $initialsText + '</span>'
    }
  }

  return @{
    AvatarsHtml = ($avatarItems -join '')
    NamesHtml = ($authorItems -join '<span class="article-meta-separator">, </span>')
    SocialsHtml = ($allSocials -join '')
  }
}

function Get-ImageExtension {
  param([string]$Url)

  $withoutQuery = $Url -replace '\?.*$', ''
  $lastSegment = ($withoutQuery -split '/')[-1]
  # Allowlist: whatever extension lands here is what GitHub Pages serves the
  # file as, so an ".html" or ".svg" "image" would become a script-capable page
  # on this domain.
  if ($lastSegment -match '\.(jpe?g|png|gif|webp|avif)$') {
    return ".$($matches[1].ToLowerInvariant())"
  }

  return '.jpg'
}

function Save-RemoteImage {
  param(
    [string]$Url,
    [string]$DestinationPath
  )

  # Only fetch from the web. Windows PowerShell's Invoke-WebRequest also accepts
  # file:// URIs, which would copy a local file into the published repo.
  if ($Url -notmatch '^https?://') {
    Write-Warning "Skipping non-http(s) image URL, leaving it in place: $Url"
    return $false
  }

  try {
    $destinationDirectory = Split-Path -Parent $DestinationPath
    if (-not (Test-Path $destinationDirectory)) {
      New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
    }

    Invoke-WebRequest -Uri $Url -OutFile $DestinationPath -UseBasicParsing -TimeoutSec 30
    return $true
  }
  catch {
    Write-Warning "Could not download image, leaving the original URL in place: $Url ($($_.Exception.Message))"
    return $false
  }
}

function Import-ArticleImages {
  param(
    [string]$BodyHtml,
    [string]$CoverUrl,
    [string]$Slug
  )

  # Downloads the cover + any inline images into assets/img/posts/<slug>/ so the
  # article no longer depends on Beehiiv's own hosted URLs, and rewrites the body
  # to point at the local copies. Falls back to the original URL per-image if a
  # download fails, rather than breaking the import.
  $imageDirectoryName = "assets/img/posts/$Slug"
  $imageDirectory = Join-Path $repoRoot $imageDirectoryName
  $localCoverUrl = $CoverUrl

  if (-not [string]::IsNullOrWhiteSpace($CoverUrl)) {
    $coverExtension = Get-ImageExtension -Url $CoverUrl
    $coverDestination = Join-Path $imageDirectory "cover$coverExtension"
    if (Save-RemoteImage -Url $CoverUrl -DestinationPath $coverDestination) {
      $localCoverUrl = "../../../$imageDirectoryName/cover$coverExtension"
    }
  }

  $updatedBody = $BodyHtml
  $inlineImageMatches = [regex]::Matches($BodyHtml, '<img\b[^>]*\ssrc="([^"]+)"', 'IgnoreCase')
  $seenUrls = @{}
  $imageIndex = 0

  foreach ($match in $inlineImageMatches) {
    $imageUrl = $match.Groups[1].Value
    if ([string]::IsNullOrWhiteSpace($imageUrl) -or $seenUrls.ContainsKey($imageUrl) -or $imageUrl -eq $CoverUrl) {
      continue
    }
    $seenUrls[$imageUrl] = $true
    $imageIndex += 1

    $imageExtension = Get-ImageExtension -Url $imageUrl
    $imageDestination = Join-Path $imageDirectory "img-$imageIndex$imageExtension"
    if (Save-RemoteImage -Url $imageUrl -DestinationPath $imageDestination) {
      $localImageUrl = "../../../$imageDirectoryName/img-$imageIndex$imageExtension"
      $updatedBody = $updatedBody.Replace("src=`"$imageUrl`"", "src=`"$localImageUrl`"")
    }
  }

  return @{
    BodyHtml = $updatedBody
    CoverUrl = $localCoverUrl
  }
}

function Write-PostFile {
  param(
    [string]$Path,
    [string]$Language,
    [string]$Type,
    [string]$Date,
    [string]$Title,
    [string]$Excerpt,
    [string]$Image,
    [string]$SourceUrl,
    [string]$BodyHtml,
    [string[]]$Authors,
    [string]$ReadTime,
    [array]$AuthorProfiles,
    [string]$Visibility
  )

  $escapedTitle = [System.Security.SecurityElement]::Escape($Title)
  $escapedExcerpt = [System.Security.SecurityElement]::Escape($Excerpt)
  $canonicalUrl = "https://tuurlauryssen.com/posts/$Type/$Language/$([System.IO.Path]::GetFileName($Path))"
  $relativeStylesheet = '../../../assets/css/style.css'
  $relativeNlPageConfigJs = '../../../assets/js/page-config-nl.js'
  $relativeSiteConfigJs = '../../../assets/js/site-config.js'
  $relativeMainJs = '../../../assets/js/main.js'
  $displayDate = Format-DisplayDate -Value $Date -Language $Language
  $escapedDisplayDate = [System.Security.SecurityElement]::Escape($displayDate)
  $escapedReadTime = [System.Security.SecurityElement]::Escape($ReadTime)
  $authorsMarkup = Get-AuthorsMarkup -Authors $Authors -Profiles $AuthorProfiles
  $copy = Get-LocalizedArticleCopy -Language $Language -Type $Type

  # Link-preview image (WhatsApp, LinkedIn, ...): crawlers need an absolute URL,
  # so turn the local cover path back into one on the live domain.
  $ogImageHtml = ''
  if (-not [string]::IsNullOrWhiteSpace($Image)) {
    $absoluteImage = $Image
    if ($absoluteImage.StartsWith('../../../')) {
      $absoluteImage = 'https://tuurlauryssen.com/' + $absoluteImage.Substring('../../../'.Length)
    }
    $escapedAbsoluteImage = [System.Security.SecurityElement]::Escape($absoluteImage)
    $ogImageHtml = "`n  <meta property=`"og:image`" content=`"$escapedAbsoluteImage`">`n  <meta name=`"twitter:card`" content=`"summary_large_image`">"
  }

  $coverHtml = ''
  if (-not [string]::IsNullOrWhiteSpace($Image)) {
    $escapedImage = [System.Security.SecurityElement]::Escape($Image)
    $coverHtml = @"
    <div class="article-cover">
      <img src="$escapedImage" alt="$escapedTitle" loading="eager">
    </div>
"@
  }

  if ([string]::IsNullOrWhiteSpace($BodyHtml)) {
    $BodyHtml = $copy.PlaceholderBody
  }

  $pageConfigScriptHtml = ''
  if ($Language -eq 'nl') {
    $pageConfigScriptHtml = '  <script src="' + $relativeNlPageConfigJs + '"></script>'
  }

  $bylineParts = @()
  if ($authorsMarkup.NamesHtml) {
    $bylineParts += '<span class="article-authors-line"><span class="article-author-visuals">' + $authorsMarkup.AvatarsHtml + '</span><span class="article-author-names">' + $authorsMarkup.NamesHtml + '</span></span>'
  }
  if ($displayDate) {
    $bylineParts += '<time class="article-date-line" datetime="' + $Date + '">' + $escapedDisplayDate + '</time>'
  }
  if (-not [string]::IsNullOrWhiteSpace($ReadTime)) {
    $bylineParts += '<span class="article-readtime-line">' + $escapedReadTime + '</span>'
  }
  $bylineHtml = if ($bylineParts.Count) { ($bylineParts -join '<span class="article-meta-separator">&middot;</span>') } else { '' }
  $homeLink = if ($Language -eq 'nl') { '../../../nl/index.html' } else { '../../../index.html' }
  $archiveLink = if ($Language -eq 'nl') { '../../../nl/blog.html' } else { '../../../blog.html' }
  $typeLabel = $copy.TypeLabel
  # No "Original source" link: articles keep readers on this site instead of
  # sending them to the Beehiiv copy, so $SourceUrl is accepted but not used.

  $html = @"
<!DOCTYPE html>
<html lang="$Language">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://jnhygvustbwwzfqrpklr.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">
  <title>$escapedTitle | INSPIRE</title>
  <meta name="description" content="$escapedExcerpt">
  <link rel="canonical" href="$canonicalUrl">
  <meta property="og:type" content="article">
  <meta property="og:title" content="$escapedTitle">
  <meta property="og:description" content="$escapedExcerpt">
  <meta property="og:url" content="$canonicalUrl">$ogImageHtml
  <meta name="inspire:visibility" content="$Visibility">
  <link rel="icon" type="image/svg+xml" href="../../../assets/img/favicon.svg">
  <link rel="apple-touch-icon" href="../../../assets/img/apple-touch-icon.png">
  <link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="$relativeStylesheet">
</head>
<body>
  <div class="progress-bar" id="progressBar"></div>

  <nav>
    <a class="brand" href="$homeLink" aria-label="Inspire"><svg class="logo" viewBox="15.75 4.25 32.5 55.25" aria-hidden="true"><circle cx="32" cy="20.5" r="13" fill="none" stroke="currentColor" stroke-width="6.5"/><circle class="logo-pupil" cx="32" cy="20.5" r="5.4"/><path d="M28.5 40.5h7q1.8 0 2 1.8l2 14.5q.3 2.7-2.3 2.7H26.8q-2.6 0-2.3-2.7l2-14.5q.2-1.8 2-1.8Z"/></svg>nspire</a>
    <div>
      <a href="$archiveLink">$($copy.Archive)</a>
      <a href="#subscribe">$($copy.Subscribe)</a>
    </div>
  </nav>

  <header class="article-header">
    <div class="article-type-label">$typeLabel</div>
    <h1 class="article-page-title">$escapedTitle</h1>
    <p class="article-page-excerpt">$escapedExcerpt</p>
    <div class="article-byline">
      $bylineHtml
    </div>
  </header>

  <main id="main" class="article-shell beehiiv-article-shell">
$coverHtml
    <article class="article-body">
      <div class="beehiiv-import typedream content">
$BodyHtml
      </div>
    </article>
    <div class="article-endcap">
      <a href="$archiveLink">$($copy.MoreStories)</a>
      <span class="article-updated" data-last-updated></span>
    </div>
  </main>

  <div class="end">
    <section class="join" id="subscribe">
      <h2>$($copy.JoinTitle)</h2>
      <form class="subscribe" action="#" method="post" data-subscribe-form>
        <div class="subscribe-row">
          <input type="email" name="email" placeholder="$($copy.EmailPlaceholder)" aria-label="$($copy.EmailPlaceholder)" autocomplete="email" maxlength="200" required>
          <button class="button" type="submit">$($copy.Subscribe)</button>
        </div>
        <p class="feedback" data-subscribe-feedback aria-live="polite"></p>
      </form>
    </section>
    <footer>
      <div>
        <a href="$homeLink">Inspire</a>
        <a href="$archiveLink">$($copy.Archive)</a>
        <a href="$homeLink#contact">Contact</a>
      </div>
      <div><span>&copy; 2026 Tuur Lauryssen</span></div>
    </footer>
  </div>

${pageConfigScriptHtml}
  <script src="$relativeSiteConfigJs"></script>
  <script src="$relativeMainJs"></script>
</body>
</html>
"@

  Set-ContentUtf8NoBom -Path $Path -Value $html
}

function Write-RawPostFile {
  param(
    [string]$Path,
    [string]$RawHtml
  )

  if ([string]::IsNullOrWhiteSpace($RawHtml)) {
    throw 'Raw HTML is empty, so the raw reference file could not be written.'
  }

  Set-ContentUtf8NoBom -Path $Path -Value $RawHtml
}

function Sync-PostsManifest {
  if (Test-Path $syncPostsManifestScriptPath) {
    & $syncPostsManifestScriptPath
  }
}

function Assert-NotDraftPreview {
  param(
    [string]$Html,
    [string]$FileName
  )

  # POST_WORKFLOW.md step 1 explicitly warns against exporting the draft preview
  # (its "Draft Preview" banner and different page structure end up duplicating the
  # post's own title/excerpt/byline as a stray block inside the article body). That
  # warning was already missed once and shipped a corrupted post, so enforce it here
  # instead of relying purely on the human remembering to re-check before pasting.
  if ($Html -match 'private preview of your draft site' -or $Html -match '>\s*Draft Preview\s*<') {
    throw "$FileName looks like a Beehiiv DRAFT PREVIEW export (it contains the 'Draft Preview' banner), not the live published page. Publish the post in Beehiiv first, then copy the raw HTML of the live page - see POST_WORKFLOW.md step 1."
  }
}

function Get-NewIncomingFiles {
  $files = @()
  foreach ($type in $TypeDirectories) {
    foreach ($language in $LanguageDirectories) {
      $folder = Join-Path $incomingRoot "$type\$language"
      if (Test-Path $folder) {
        $files += Get-ChildItem -Path $folder -File -Filter *.html
      }
    }
  }
  return @($files)
}

function Get-TypeAndLanguageFromIncomingPath {
  param([System.IO.FileInfo]$File)

  # See the matching note in sync-posts-manifest.ps1: normalize to forward slashes
  # before trimming, so this also works under pwsh Core on non-Windows.
  $relativePath = $File.FullName.Substring($incomingRoot.Length).Replace('\', '/').TrimStart('/')
  $parts = $relativePath -split '/'
  if ($parts.Length -lt 3) {
    throw "Could not determine type/language for $($File.FullName). Expected posts/incoming/<type>/<lang>/file.html."
  }
  return @{ Type = $parts[0]; Language = $parts[1] }
}

function Test-GitWorkingTreeClean {
  # The export that was just dropped in posts/incoming is what this script is for,
  # so it does not count as an uncommitted change.
  $status = git -C $repoRoot status --porcelain -- . ':(exclude)posts/incoming'
  return [string]::IsNullOrWhiteSpace(($status -join ''))
}

function Get-RepoSlug {
  $remoteUrl = git -C $repoRoot remote get-url origin
  $remoteUrl = $remoteUrl.Trim()
  $remoteUrl = $remoteUrl -replace '\.git$', ''
  if ($remoteUrl -match '[:/]([^/:]+/[^/:]+)$') {
    return $matches[1]
  }
  return $null
}

function Publish-ProcessedPosts {
  param([array]$ProcessedPosts)

  $branchSuffix = if ($ProcessedPosts.Count -eq 1) {
    "$($ProcessedPosts[0].Language)-$($ProcessedPosts[0].Slug)"
  }
  else {
    Get-Date -Format 'yyyyMMdd-HHmmss'
  }
  $branchName = "post/$branchSuffix"

  Write-Host "`nCreating branch $branchName from origin/main..."
  git -C $repoRoot fetch origin main | Out-Null
  git -C $repoRoot checkout -b $branchName origin/main | Out-Null

  $pathsToStage = @('posts', 'assets/data/posts.json', 'assets/data/posts-data.js', 'assets/data/authors.json', 'assets/img/posts')
  git -C $repoRoot add -- $pathsToStage

  $commitTitle = if ($ProcessedPosts.Count -eq 1) {
    "Add post: $($ProcessedPosts[0].Title)"
  }
  else {
    "Add $($ProcessedPosts.Count) new posts"
  }
  $commitBody = ($ProcessedPosts | ForEach-Object { "- [$($_.Type)/$($_.Language)] $($_.Title)" }) -join "`n"
  git -C $repoRoot commit -m $commitTitle -m $commitBody | Out-Null

  Write-Host "Pushing $branchName..."
  git -C $repoRoot push -u origin $branchName

  $prTitle = $commitTitle
  $prBody = "$commitBody`n`nGenerated by scripts/process-new-posts.ps1."
  $ghAvailable = Get-Command gh -ErrorAction SilentlyContinue

  if ($ghAvailable -and -not $SkipPullRequest) {
    Write-Host 'Opening pull request via gh...'
    & gh pr create --base main --head $branchName --title $prTitle --body $prBody
  }
  else {
    $repoSlug = Get-RepoSlug
    if ($repoSlug) {
      $compareUrl = "https://github.com/$repoSlug/compare/main...$branchName?expand=1"
      Write-Host "`ngh CLI not found. Open a pull request here:"
      Write-Host $compareUrl
    }
    else {
      Write-Host "`nCould not determine the GitHub repo URL to build a compare link. Push succeeded; open a pull request manually for branch $branchName."
    }
  }

  git -C $repoRoot checkout main | Out-Null
  git -C $repoRoot pull origin main | Out-Null
}

# =========================================
# MAIN
# =========================================

if (-not (Test-GitWorkingTreeClean)) {
  throw "Your git working tree has uncommitted changes. Commit or stash them first, then run this script again."
}

$incomingFiles = Get-NewIncomingFiles

if ($incomingFiles.Count -eq 0) {
  Write-Host "No new posts found in posts/incoming/**."
  Write-Host "Drop a raw Beehiiv HTML export into posts/incoming/explained/en (or /nl) or posts/incoming/ideas/en (or /nl), then run this again."
  exit 0
}

$processedPosts = @()

foreach ($incomingFile in $incomingFiles) {
  $location = Get-TypeAndLanguageFromIncomingPath -File $incomingFile
  $type = $location.Type
  $language = $location.Language

  Write-Host "`nProcessing $($incomingFile.Name) as [$type/$language]..."

  $rawHtml = Get-Content -Path $incomingFile.FullName -Raw
  Assert-NotDraftPreview -Html $rawHtml -FileName $incomingFile.Name
  $metadata = Extract-HtmlMetadata -Html $rawHtml -Type $type
  $bodyHtml = Extract-ArticleBody -Html $rawHtml
  $authorProfiles = Ensure-AuthorProfiles -Authors $metadata.Authors

  if ([string]::IsNullOrWhiteSpace($metadata.Title)) {
    throw "Could not extract a title from $($incomingFile.Name)."
  }
  if ([string]::IsNullOrWhiteSpace($metadata.Date)) {
    throw "Could not extract a publish date from $($incomingFile.Name)."
  }
  if ([string]::IsNullOrWhiteSpace($metadata.Excerpt)) {
    throw "Could not extract an excerpt/description from $($incomingFile.Name)."
  }
  if ([string]::IsNullOrWhiteSpace($bodyHtml)) {
    throw "Could not extract the article body from $($incomingFile.Name)."
  }

  $slug = Resolve-PostSlug -Title $metadata.Title -Language $language -Type $type

  $localizedImages = Import-ArticleImages -BodyHtml $bodyHtml -CoverUrl $metadata.Image -Slug $slug
  $bodyHtml = $localizedImages.BodyHtml
  $coverUrl = $localizedImages.CoverUrl

  $postDirectory = Join-Path $repoRoot "posts\$type\$language"
  $postPath = Join-Path $postDirectory "$slug.html"
  $rawPostDirectory = Join-Path $repoRoot "posts\raw\$type\$language"
  $rawPostPath = Join-Path $rawPostDirectory "$slug-raw.html"

  if (-not (Test-Path $postDirectory)) {
    New-Item -ItemType Directory -Path $postDirectory -Force | Out-Null
  }
  if (-not (Test-Path $rawPostDirectory)) {
    New-Item -ItemType Directory -Path $rawPostDirectory -Force | Out-Null
  }

  Write-PostFile -Path $postPath -Language $language -Type $type -Date $metadata.Date -Title $metadata.Title `
    -Excerpt $metadata.Excerpt -Image $coverUrl -SourceUrl $metadata.SourceUrl -BodyHtml $bodyHtml `
    -Authors $metadata.Authors -ReadTime $metadata.ReadTime -AuthorProfiles $authorProfiles -Visibility 'public'
  Write-RawPostFile -Path $rawPostPath -RawHtml $rawHtml
  Remove-Item -Path $incomingFile.FullName -Force

  Write-Host "  -> posts/$type/$language/$slug.html"

  $processedPosts += [PSCustomObject]@{
    Title = $metadata.Title
    Slug = $slug
    Type = $type
    Language = $language
  }
}

Sync-PostsManifest

if ($SkipPullRequest) {
  Write-Host "`nDone. Skipped branch/PR creation (-SkipPullRequest). Review and commit manually."
  exit 0
}

Publish-ProcessedPosts -ProcessedPosts $processedPosts

Write-Host "`nDone. $($processedPosts.Count) post(s) processed and sent up for review."
