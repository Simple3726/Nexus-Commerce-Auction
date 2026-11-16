@echo off
echo ===================================================
echo [1/3] Kiem tra Ha tang Database, Redis ^& API Gateway (:8080)...
echo ===================================================
docker compose -f infra/docker-compose.local.yml up -d --build

echo ===================================================
echo [2/3] Khoi dong 6 Microservices Backend...
echo ===================================================
powershell -ExecutionPolicy Bypass -File .\run-services.ps1 -Mode windows

echo ===================================================
echo [3/3] Khoi dong Frontend Vite...
echo ===================================================
cd frontend
start cmd /k "npm run dev"

echo.
echo ===================================================
echo [OK] Backend va Frontend dang duoc bat!
echo Doi khoang 20-30 giay de Spring Boot khoi dong xong.
echo Truy cap Frontend tai: http://localhost:5173
echo ===================================================
pause

