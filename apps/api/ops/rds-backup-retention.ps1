[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[a-zA-Z][a-zA-Z0-9-]{0,62}$')]
    [string]$Instance,
    [switch]$Apply
)

$ErrorActionPreference = 'Stop'

function Invoke-Rds([string[]]$Arguments) {
    $response = & aws rds @Arguments --no-cli-pager --output json
    if ($LASTEXITCODE -ne 0) { throw 'A consulta ao RDS falhou.' }
    if ($response) { $response | Out-String | ConvertFrom-Json }
}

$instanceInfo = (Invoke-Rds @('describe-db-instances', '--db-instance-identifier', $Instance)).DBInstances[0]
if ($instanceInfo.Engine -ne 'postgres' -or -not $instanceInfo.StorageEncrypted) {
    throw 'Informe a instância PostgreSQL criptografada da EduFlow.'
}

if ($Apply -and $instanceInfo.BackupRetentionPeriod -ne 7) {
    if (-not $instanceInfo.PreferredBackupWindow) { throw 'Configure a janela de backup antes de aplicar.' }
    $null = Invoke-Rds @('modify-db-instance', '--db-instance-identifier', $Instance, '--backup-retention-period', '7',
        '--preferred-backup-window', $instanceInfo.PreferredBackupWindow, '--no-apply-immediately')
    Write-Output 'Retenção de sete dias solicitada para a janela de manutenção. Execute novamente para verificar.'
    return
}

$snapshots = (Invoke-Rds @('describe-db-snapshots', '--db-instance-identifier', $Instance, '--snapshot-type', 'manual')).DBSnapshots
$automated = (Invoke-Rds @('describe-db-instance-automated-backups', '--dbi-resource-id', $instanceInfo.DbiResourceId)).DBInstanceAutomatedBackups
[pscustomobject]@{
    Instance = $Instance
    RetentionDays = $instanceInfo.BackupRetentionPeriod
    BackupWindow = $instanceInfo.PreferredBackupWindow
    AutomatedBackupWindows = @($automated | Select-Object Status, Region, RestoreWindow)
    LatestRestorableTime = $instanceInfo.LatestRestorableTime
    ManualSnapshots = @($snapshots | Select-Object DBSnapshotIdentifier, SnapshotCreateTime)
} | ConvertTo-Json -Depth 4
if ($instanceInfo.BackupRetentionPeriod -ne 7 -or -not $instanceInfo.LatestRestorableTime) {
    throw 'A retenção de sete dias e a disponibilidade de backups ainda precisam ser verificadas.'
}
