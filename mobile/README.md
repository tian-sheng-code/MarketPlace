# MarketPlace Expo App

Native-ready Expo version of the marketplace app. It talks to the existing ASP.NET API and SQL Server Express backend.

## Run

From the repository root:

```powershell
npm run api
npm run mobile:start
```

Then open the Expo QR code with Expo Go, or press `a` for Android emulator / `i` for iOS simulator.

## API Host

The default API is:

```text
http://localhost:5095
```

For a physical phone, localhost points to the phone itself. Start the API on your PC, find your PC LAN IP, then run:

```powershell
$env:ASPNETCORE_ENVIRONMENT="Development"
npm run api:lan
```

In another terminal:

```powershell
$env:EXPO_PUBLIC_API_BASE="http://YOUR_PC_LAN_IP:5095"
npm run mobile:start
```

The Expo config already includes cleartext HTTP support for Android and iOS development builds.
