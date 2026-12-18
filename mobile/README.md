# Tro Vui Mobile

Android/iOS app built with Expo SDK 58, React Native, TypeScript, and Expo Router.

## Run locally

```bash
cd mobile
npm install
npx expo start
```

Open the QR code in Expo Go on Android. Room discovery works without an account. Sign in with an existing Tro Vui tenant, landlord, or admin account to access authenticated mobile API features. The app stores its revocable 30-day access token in Expo SecureStore.

## API URL

The app defaults to `https://trovuiii.vercel.app/api`. For local development, copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL` to your development API. EAS development, preview, and production builds explicitly use the public Vercel API URL; local `.env.*` files are excluded from EAS uploads. Expo embeds `EXPO_PUBLIC_` values into the client bundle, so only use public configuration values there.

Room discovery is in `src/app/index.tsx`; room details are in `src/app/room/[id].tsx`; sign in is in `src/app/login.tsx`. `expo-secure-store` encrypts its Android values with Android Keystore and is available in Expo Go.

After sign-in, open **Quản lý** on the discovery screen for role-based account tools. Tenants can review active rentals, itemized invoices, payment QR details, submit a payment confirmation, and read notifications. Landlords can review their rooms and monthly collection summary, confirm or complete viewing appointments, process support tickets, inspect invoices, and read notifications. Landlords can create and edit room listings in the app, upload 4 to 10 JPEG photos, and choose a thumbnail image.

The API exposes `POST /auth/mobile/login` and `POST /auth/mobile/logout`. The response token is sent in an `Authorization: Bearer ...` header. On an existing TiDB deployment with Flyway disabled, apply `database/tidb-v15-mobile-access-tokens.sql` before deploying the backend.

Profile editing and password changes are available from the account screen. Changing a password signs out the current mobile session because the backend revokes its access token.
Tenants can also send support tickets for an active rental and track their status in the account overview.
Tenants can view their electronic rental contracts and sign or reject a contract awaiting their confirmation from the account screen.
The contract screen can export the agreement as a PDF and open the native Android/iOS share sheet.
Landlords can create rental agreements from available rooms, look up an existing tenant by email, set rental terms, and sign the generated electronic contract before the tenant signs.

## Push notifications

Remote push notifications require a physical-device development or release build. Android Expo Go does not receive remote notifications with the current Expo SDK. Sign in to an EAS account, initialize the project once, and configure Android FCM v1 credentials when EAS prompts:

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest credentials --platform android
npx eas-cli@latest build --profile preview --platform android
```

Install the generated APK on the phone, sign in, and allow notifications. `eas init` writes the EAS project ID used by the app to request an Expo push token. Set up the API first: local Flyway applies `V16__push_notifications_and_admin_tools.sql`; for an existing TiDB deployment with Flyway disabled, run `database/tidb-v16-push-and-admin-tools.sql` once, then deploy the backend. The `database/tidb-cloud-setup.sql` file includes the new tables and account status for a fresh database.

Admin users can open **Quản lý tài khoản** from the room moderation screen to search and filter accounts, disable or re-enable tenant/landlord access, and review the action history. Administrators cannot disable another admin or their own account.
