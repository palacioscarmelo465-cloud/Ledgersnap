# LedgerSnap — Standalone Android App

LedgerSnap is designed to run as a standalone Android app. It does not use Google Sign-In, Google Drive APIs, Firebase, Gmail, or a cloud account. There is no camera capture feature. Invoice information is entered manually and saved in the app's local storage on the device.

## App features

1. **Invoices** — enter vendor, invoice number, invoice/due dates, category, currency, line-item descriptions, quantities, and unit prices. Subtotal, tax, and grand total are calculated automatically.
2. **Daily Income** — record dated income entries.
3. **Excel Sheet** — preview and export a multi-sheet `.xlsx` workbook with summary calculations, invoices, line items, and daily income.
4. **Report Document** — choose Quarterly or Annual, select the year/quarter, load matching invoices and daily income, and generate a Word `.docx` financial report.

## Privacy / offline behavior

- No login or registration.
- No Google integration or Google account requirement.
- No camera feature.
- Invoice and income records are stored locally in the app's WebView storage on the device.
- The app's calculations and document generation run on-device.
- Exporting on Android opens the Android system share/save sheet. This is an Android system feature; LedgerSnap does not connect to Google Drive. Choose a local Files/Downloads destination if offered.

**Important:** Local app data can be lost if the app is uninstalled or its storage is cleared. Export Excel backups regularly.

## Easiest way to build the APK (GitHub Actions)

This project includes `.github/workflows/build-apk.yml`. GitHub's build runner installs the Android build tools and creates the APK.

1. On your Windows PC, extract this ZIP.
2. Create a new GitHub repository (for example, `ledgersnap-standalone`).
3. Upload the contents of this project folder to the repository's `main` branch. Make sure `.github/workflows/build-apk.yml` is included.
4. Open the repository on GitHub and select **Actions**.
5. Select **Build Android APK** and click **Run workflow**. If the workflow does not appear, push/commit the project to `main` first.
6. Wait for the workflow to finish successfully.
7. Open the completed workflow run, scroll to **Artifacts**, and download **LedgerSnap-apk**.
8. Extract the downloaded artifact ZIP. It contains `app-debug.apk`.
9. Transfer `app-debug.apk` to your Android phone, tap it, and allow installation from that file app if Android asks.

## Build locally on Windows (optional)

Requirements: Node.js 20+, JDK 21, Android Studio with Android SDK installed, and Android SDK environment variables configured.

Open Command Prompt in this folder and run:

```bat
npm install
npm run build
if not exist android npx cap add android
npx cap sync android
cd android
gradlew.bat assembleDebug
```

The APK will be created at:

```text
android\app\build\outputs\apk\debug\app-debug.apk
```

## Project details

- App name: LedgerSnap
- Android application ID: `com.ledgersnap.app`
- Capacitor: 7
- Frontend: React + Vite + TypeScript
- Excel export: SheetJS (`xlsx`)
- Word report export: `docx`
