<#
.SYNOPSIS
    Deploy de um servico do Fhub no Railway, com trava de seguranca de projeto.

.DESCRIPTION
    - Recusa-se a rodar se o diretorio nao estiver vinculado ao projeto Railway "fhub"
      (a pasta pai C:\Projeto_Sysr e vinculada a producao de outro sistema).
    - fhub-api e fhub-worker compartilham o codigo de backend/, mas so o fhub-api
      tem healthcheck HTTP. Como o Railway le um unico railway.toml na raiz do
      upload, o deploy do fhub-api envia o conteudo de railway.api.toml no lugar
      do railway.toml e restaura o arquivo original em seguida.

.EXAMPLE
    .\scripts\deploy.ps1 -Servico fhub-api -Mensagem "Ajuste de settings"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('fhub-api', 'fhub-worker', 'fhub-web', 'fhub-beat', 'fhub-scheduler', 'fhub-pap', 'fhub-webhook')]
    [string]$Servico,

    [string]$Mensagem = '',

    [string]$Ambiente = 'production'
)

$ErrorActionPreference = 'Stop'

$ProjetoId = '4e5c2362-71dd-4498-8095-2e061b6a4df6'
$ProjetoNome = 'fhub'
$Raiz = Split-Path -Parent $PSScriptRoot

$Pastas = @{
    'fhub-api'       = 'backend'
    'fhub-worker'    = 'backend'
    'fhub-beat'      = 'backend'
    'fhub-scheduler' = 'backend'
    'fhub-pap'       = 'backend'
    'fhub-webhook'   = 'backend'
    'fhub-web'       = 'frontend'
}
# Servicos cujo railway.toml e substituido por outro arquivo durante o upload.
$ConfigPorServico = @{
    'fhub-api' = 'railway.api.toml'
}

Push-Location $Raiz
try {
    $status = railway status --json | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $status.name -ne $ProjetoNome -or $status.id -ne $ProjetoId) {
        throw "ABORTANDO: '$Raiz' esta vinculado ao projeto '$($status.name)' ($($status.id)) em vez de '$ProjetoNome'. Risco de afetar producao."
    }
    Write-Output "Trava de seguranca validada. Projeto: $($status.name)"

    $pasta = $Pastas[$Servico]
    $toml = Join-Path (Join-Path $Raiz $pasta) 'railway.toml'
    $original = $null

    if ($ConfigPorServico.ContainsKey($Servico)) {
        $especifico = Join-Path (Join-Path $Raiz $pasta) $ConfigPorServico[$Servico]
        if (-not (Test-Path -LiteralPath $especifico)) { throw "Arquivo de configuracao ausente: $especifico" }
        $original = [System.IO.File]::ReadAllBytes($toml)
        [System.IO.File]::WriteAllBytes($toml, [System.IO.File]::ReadAllBytes($especifico))
        Write-Output "Configuracao do upload: $($ConfigPorServico[$Servico])"
    }

    try {
        $argumentos = @('up', $pasta, '--path-as-root', '--service', $Servico, '--environment', $Ambiente, '--detach')
        if ($Mensagem) { $argumentos += @('--message', $Mensagem) }
        & railway @argumentos
        if ($LASTEXITCODE -ne 0) { throw "railway up falhou para $Servico (codigo $LASTEXITCODE)." }
    }
    finally {
        if ($null -ne $original) {
            [System.IO.File]::WriteAllBytes($toml, $original)
            Write-Output "railway.toml compartilhado restaurado."
        }
    }
}
finally {
    Pop-Location
}
