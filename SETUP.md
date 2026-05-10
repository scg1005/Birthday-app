# Birthday App — Setup Guide

Follow these steps in order. Each step has a link and takes 5–10 minutes.

---

## Step 1 — Deploy the backend (10 min)

The backend keeps your Anthropic API key off the device.

1. Go to https://vercel.com and create a free account
2. Install Vercel CLI: open Terminal and run:
   ```
   npm install -g vercel
   ```
3. Navigate to the backend folder:
   ```
   cd birthday-app/backend
   ```
4. Deploy it:
   ```
   vercel deploy --prod
   ```
5. Vercel will give you a URL like `https://birthday-backend-abc123.vercel.app`
   **Copy this URL** — you'll need it in Step 4.

6. Add your Anthropic API key as a secret:
   - Go to your project on vercel.com → Settings → Environment Variables
   - Add: `ANTHROPIC_API_KEY` = your key from https://console.anthropic.com

---

## Step 2 — Set up Google OAuth (10 min)

This lets users sign in with Google to access Gmail.

1. Go to https://console.cloud.google.com
2. Create a new project (top left dropdown → New Project)
3. In the left menu: **APIs & Services → Library**
   - Search "Gmail API" → click it → click **Enable**
4. In the left menu: **APIs & Services → OAuth consent screen**
   - Choose "External" → fill in app name "Birthdays", your email, developer email
   - Save and continue through all steps
5. In the left menu: **APIs & Services → Credentials**
   - Click **+ Create Credentials → OAuth Client ID**
   - Application type: **Android**
   - Package name: `com.yourname.birthdayapp` (must match app.json)
   - SHA-1 fingerprint: run this command and copy the SHA1 value:
     ```
     npx expo credentials:manager
     ```
     (choose Android → Keystore → use existing or generate new → copy SHA1)
   - Click Create
6. **Copy the Client ID** — looks like `1234567890-abc123.apps.googleusercontent.com`

---

## Step 3 — Fill in your config

Open `birthday-app/src/config.js` and replace the placeholders:

```js
export const GOOGLE_CLIENT_ID = 'PASTE_YOUR_CLIENT_ID_HERE';
export const BACKEND_URL = 'https://your-vercel-url-here.vercel.app';
```

Also open `birthday-app/app.json` and change:
- `"package": "com.yourname.birthdayapp"` → use your own unique package name
  (e.g. `com.johndoe.birthdayapp` — must be globally unique on Play Store)

---

## Step 4 — Build the app (5 min + ~15 min build time)

1. Install EAS CLI:
   ```
   npm install -g eas-cli
   ```
2. Create a free Expo account at https://expo.dev if you don't have one

3. Navigate to the app folder:
   ```
   cd birthday-app
   npm install
   ```

4. Log in to Expo:
   ```
   eas login
   ```

5. Link to your Expo project:
   ```
   eas init
   ```
   (This updates the `projectId` in app.json automatically)

6. Build the Android app bundle for Play Store:
   ```
   eas build -p android --profile production
   ```
   This takes ~15 minutes. EAS builds it in the cloud — you don't need Android Studio.
   When done, it gives you a download link for the `.aab` file.

---

## Step 5 — Submit to Google Play Store (15 min)

1. Go to https://play.google.com/console
2. Click **Create app** → fill in name "Birthdays", category "Lifestyle"
3. Complete the required sections:
   - **App content** → fill in privacy policy (use https://app-privacy-policy-generator.firebaseapp.com — free)
   - **Content rating** → answer the questionnaire
   - **Target audience** → 18+
4. Go to **Production → Releases → Create new release**
5. Upload the `.aab` file you downloaded from EAS
6. Write release notes, click **Review release → Start rollout**

Google reviews apps in 1–7 days for new apps.

---

## You're done

Once approved, your app is live on the Play Store.

For future updates, just run `eas build -p android --profile production` again
and upload the new `.aab` to Play Console.

---

## Need help?

Just tell Claude what step you're on and paste any error message — it can debug and fix issues for you.
