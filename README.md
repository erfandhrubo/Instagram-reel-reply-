# Reel Reply

Auto-replies to comments on Instagram Reels, with a web dashboard. Public replies only, no DMs.

Created by @irfandhrubo10 · https://github.com/erfandhrubo · All rights reserved (see `LICENSE`).

## What you need
- An Instagram **Creator or Business** account
- A Facebook account, a Meta developer app and a business portfolio
- A Node.js host, version 18+ (tested setup: Wispbyte free server)

The bot only connects to the username in `OWNER` inside `index.js` (`irfandhrubo10`).

## 1. Get the access token (API key)
Turn on **Desktop site** if you use a phone.

1. Switch Instagram to a Creator account.
2. Go to developers.facebook.com/apps → **Create App** → **Manage messaging & content on Instagram**.
3. Create a business portfolio at business.facebook.com and connect the app to it.
4. In the app: **Use cases → Customize → API setup with Unified login**.
5. **Step 1:** create a configuration with `instagram_basic` and `instagram_manage_comments` (add `instagram_manage_insights` for views). Pick the longest token expiry, then tap **Use this configuration**.
6. **Generate access tokens → Add account** and invite your account as an Instagram Tester.
7. Accept on Instagram's website: **Settings → Website permissions → Apps and websites → Tester Invites**.
8. Tap **Generate token** and copy it at once. It is shown only once.

You don't need webhooks or a redirect URL. Publishing the app was not needed to test with our own account.

Meta changes these screens often, so names may differ.

## 2. Install on Wispbyte
1. Create a Node.js server.
2. Upload `index.js`, `ui.js`, `ui.css`, `LICENSE` and `package.json` into the same folder.
3. Copy `config.example.json` to `config.json` and fill it in:

```json
{
  "token": "YOUR_TOKEN",
  "password": "at-least-10-characters"
}
```

4. Set the startup file to `index.js` and press **Start**.
5. Open `http://SERVER_ADDRESS:PORT` as shown by Wispbyte. Any username works; the password is the one in `config.json`.

The installer for a VPS from earlier versions does not apply to this build.

## 3. Use the dashboard
- **Automations:** keywords and replies, for all Reels or one Reel. `|` separates variations, `{user}` adds the name.
- **Analytics / Reply history:** stats and sent replies.
- **Settings:** pause, check interval, hourly limit, ignored users, comment preview.

Comments that existed at first start are skipped. Test with a **new** comment from another account.

## Problems we hit and fixes
| Problem | Fix |
|---|---|
| `config.json needs a token...` or `config.json problem` | File must be named `config.json`, sit beside `index.js`, use straight quotes and a comma, and have a 10+ character password |
| "Select a configuration in Step 1" | Tap **Use this configuration** before generating a token |
| Unified login asks for a business portfolio | Create one and connect the app |
| No "API setup with Instagram login" | Use the Unified login steps above |
| Meta menus missing on phone | Turn on Desktop site and rotate the phone |
| Bot runs but no reply | Use a new comment from another account, on a Reel; check automations are active and not paused; tap **Check now** |
| Comments show 0 visible | Meta may be limiting access; App Review may be needed |
| Views unavailable | Add `instagram_manage_insights` and make a new token |
| Error code 190 | Token expired or invalid: generate a new one (no auto-renewal) |

## Updating
Replace only the code files. Keep `config.json`, `settings.json`, `seen.json`, `history.json` and `stats.json`.

## Security
- Never share or upload `config.json`, your token or the data files above. Add them to `.gitignore`.
- Plain `http` doesn't encrypt your password. Use a unique one, avoid public Wi-Fi, and use HTTPS if your host allows it.
- If a token leaks, revoke it and generate a new one.
