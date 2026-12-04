@echo off
setlocal
echo ========================================
echo LedgerSnap - Build Android APK
echo ========================================
echo.
where node >nul 2>nul || (echo Node.js is not installed. Install Node.js 20 or newer. & pause & exit /b 1)
where java >nul 2>nul || (echo Java is not installed. Install JDK 21. & pause & exit /b 1)
call npm install || (echo npm install failed. & pause & exit /b 1)
call npm run build || (echo Web build failed. & pause & exit /b 1)
if not exist android (
  call npx cap add android || (echo Could not create Android project. Check Android/Capacitor dependencies. & pause & exit /b 1)
)
call npx cap sync android || (echo Capacitor sync failed. & pause & exit /b 1)
pushd android
call gradlew.bat assembleDebug
if errorlevel 1 (popd & echo APK build failed. Check Android Studio SDK and JDK 21 setup. & pause & exit /b 1)
popd
echo.
echo APK created at: android\app\build\outputs\apk\debug\app-debug.apk
pause
