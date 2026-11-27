param(
    [string]$Namespace = "nexus",
    [string]$Phase = "baseline",
    [int]$IntervalSeconds = 15,
    [int]$Samples = 12,
    [string]$OutputCsv = "K3s_Pod_Resource_Metrics.csv"
)

$ErrorActionPreference = "Stop"

# Read-only K3s monitoring script — never mutates cluster state
$ctx = kubectl config current-context 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "kubectl context unavailable: $ctx"
}
Write-Host "Collecting read-only K3s metrics from context '$ctx', namespace '$Namespace', phase '$Phase'..."

if (-not (Test-Path $OutputCsv)) {
    "Timestamp,TestPhase,Pod,PodUID,Container,CPU_mCPU,RAM_MiB,Ready,Restarts,OOMKilled" | Out-File -FilePath $OutputCsv -Encoding UTF8
}

for ($i = 1; $i -le $Samples; $i++) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $podsJson = kubectl get pods -n $Namespace -o json | ConvertFrom-Json
    $topLines = kubectl top pods -n $Namespace --containers --no-headers 2>$null

    $topMap = @{}
    foreach ($line in $topLines) {
        $parts = ($line -replace '\s+', ' ').Trim().Split(' ')
        if ($parts.Length -ge 4) {
            $key = "$($parts[0])|$($parts[1])"
            $topMap[$key] = @{ Cpu = $parts[2]; Mem = $parts[3] }
        }
    }

    foreach ($pod in $podsJson.items) {
        $podName = $pod.metadata.name
        $podUid = $pod.metadata.uid
        foreach ($cs in $pod.status.containerStatuses) {
            $cName = $cs.name
            $key = "$podName|$cName"
            $cpu = if ($topMap.ContainsKey($key)) { $topMap[$key].Cpu } else { "N/A" }
            $mem = if ($topMap.ContainsKey($key)) { $topMap[$key].Mem } else { "N/A" }
            $ready = $cs.ready
            $restarts = $cs.restartCount
            $oom = ($cs.lastState.terminated -and $cs.lastState.terminated.reason -eq "OOMKilled")
            "$ts,$Phase,$podName,$podUid,$cName,$cpu,$mem,$ready,$restarts,$oom" | Out-File -FilePath $OutputCsv -Append -Encoding UTF8
        }
    }

    Write-Host "[$ts] Sample $i/$Samples recorded."
    if ($i -lt $Samples) {
        Start-Sleep -Seconds $IntervalSeconds
    }
}
