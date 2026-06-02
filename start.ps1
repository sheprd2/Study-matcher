Write-Host "Starting Huddle..." -ForegroundColor Cyan

# Kill any existing ngrok (only one agent allowed on free plan)
Get-Process ngrok -ErrorAction SilentlyContinue | Stop-Process -Force

# Free port 8081 if occupied
$proc = Get-NetTCPConnection -LocalPort 8081 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
if ($proc) { Stop-Process -Id $proc -Force }

# Start Flask
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\cppra\Desktop\study-matcher'; python app.py"

# Start Expo with tunnel in a new window — this starts the ngrok agent
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\cppra\Desktop\study-matcher\study-matcher-app'; npx expo start --tunnel"

# Wait for ngrok API to become available
Write-Host "Waiting for ngrok to start..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 2
    try {
        $tunnels = Invoke-RestMethod "http://localhost:4040/api/tunnels" -ErrorAction Stop
        if ($tunnels.tunnels.Count -gt 0) {
            $ready = $true
            Write-Host "ngrok ready!" -ForegroundColor Green
            break
        }
    } catch {}
}

if ($ready) {
    # Add Flask tunnel with our permanent domain to the existing ngrok agent
    $body = @{
        name   = "flask"
        proto  = "http"
        addr   = "5000"
        domain = "unclaimed-anger-dentist.ngrok-free.dev"
    } | ConvertTo-Json

    try {
        $result = Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels" -Method Post -Body $body -ContentType "application/json"
        Write-Host "Flask tunnel: $($result.public_url)" -ForegroundColor Green
    } catch {
        Write-Host "Warning: Could not add Flask tunnel: $_" -ForegroundColor Yellow
    }
} else {
    Write-Host "ngrok did not start in time - check the Expo window." -ForegroundColor Red
}

Write-Host "Done! Scan the QR code in the Expo window." -ForegroundColor Cyan
