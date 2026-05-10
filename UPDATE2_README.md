# Birthday App — Update 2

## What's new

1. **Fixed safe-area issue** — Add button no longer cut off on phone (uses proper top inset)
2. **More playful UI** — purple/cream palette, larger touch targets, color-coded urgency, action cards with emojis, "This Week" section, friendlier copy
3. **Daily 9 AM morning reminder** — single recurring notification that tells you how many birthdays are coming up this week
4. **Phone contacts import** — confirmed working in this build

## Install steps

1. Unzip this update package
2. Copy the files in `update2/` over your existing project at `Desktop\Birthday-app\birthday-app\`
3. **IMPORTANT**: open `app.json` and replace `YOUR_EAS_PROJECT_ID` with your real UUID (copy from old app.json first)

Then in Terminal:

```
cd Desktop\Birthday-app\birthday-app
git add .
git commit -m "playful UI, safe area, daily reminder"
eas build -p android --profile production
```

Upload .aab to Play Console when done.

## What you'll see

- Status bar no longer overlaps content
- Header reads "🎂 Birthdays" with friendlier subtitle
- Today's birthdays shown in big yellow celebration card
- "This Week" section with peach background for upcoming birthdays
- "Upcoming" section below for everything beyond 7 days
- Two side-by-side action cards (Gmail / Phone Contacts)
- Each morning at 9 AM you'll get a notification summarizing upcoming birthdays

## Notes

- Daily reminder text is computed when you add/edit/import contacts, so it updates accurately
- The first scheduled daily notification fires the next time it's 9 AM
