@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo   AUBAINE JOB - Deploiement Cloudflare
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERREUR : Node.js est introuvable.
  echo Installez Node.js 20 ou plus recent depuis https://nodejs.org/
  goto failed
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERREUR : npm est introuvable. Reinstallez Node.js avec npm.
  goto failed
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 (
  echo ERREUR : Node.js 20 ou plus recent est requis.
  node --version
  goto failed
)

if not exist "node_modules\.bin\wrangler.cmd" (
  echo Installation des dependances...
  call npm install
  if errorlevel 1 goto failed
)

echo.
echo Connexion Cloudflare : suivez les instructions du navigateur.
echo Aucun jeton API ne sera demande ni enregistre dans le projet.
call node_modules\.bin\wrangler.cmd login
if errorlevel 1 goto failed

echo.
echo Construction et deploiement...
call npm run deploy
if errorlevel 1 goto failed

echo.
echo Deploiement termine. Relevez l'URL Worker affichee ci-dessus.
pause
exit /b 0

:failed
echo.
echo Le deploiement a echoue. Corrigez le probleme indique ci-dessus,
echo puis relancez ce fichier.
pause
exit /b 1
