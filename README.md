# MarketPlace

Mobile-first buyer and seller marketplace built with React, Vite, ASP.NET Core, and SQL Server Express.

Current app coverage:

- Customer storefront, product search, category filtering, vouchers, cart, checkout, payment method selection, shipping method selection, order tracking, and order history.
- Seller Centre with product metrics, local image upload, product publishing, stock, price, shop name, shipping label, and seller listings.
- SQL Server persistence for products, uploaded image paths, vouchers, chat, orders, order items, payment state, shipping fee, discounts, and tracking numbers.
- PWA and Capacitor configuration for future iOS and Android packaging.

## Run locally

1. Start SQL Server Express and make sure Windows Authentication works for `localhost\SQLEXPRESS`.
2. Start the API:

```powershell
npm run api
```

3. In another terminal, start the web app:

```powershell
npm run dev
```

The web app runs at `http://localhost:5173` and proxies `/api` calls to `http://localhost:5095`.

## Database

The API uses:

```text
Server=localhost\SQLEXPRESS;Database=MarketPlace;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true
```

On first run, the API creates the `MarketPlace` database and seeds products, vouchers, and chat messages. Product images uploaded by sellers are stored by the API in `api/wwwroot/uploads` and served from `/uploads/...`.

## Production notes

Before real public launch:

- Put the API behind HTTPS and change the frontend/native app to call that hosted API.
- Keep SQL Server private; mobile devices should never connect directly to SQL Server.
- Add real authentication and authorization for buyers, sellers, and admin users.
- Replace demo payment choices with a real payment gateway such as Stripe, PayNow integration, or a local PSP.
- Move uploaded images to durable object storage such as Azure Blob Storage or S3 for scaling and backup.
- Use Entity Framework migrations for controlled database updates.

## iOS and Android path

This app is already configured for Capacitor. After the web build is ready:

```powershell
npm run native:add:android
npm run native:add:ios
npm run native:sync
```

For device builds, replace local API URLs with a reachable HTTPS backend. A phone cannot call `localhost\SQLEXPRESS` directly; SQL Server should stay behind the API.
