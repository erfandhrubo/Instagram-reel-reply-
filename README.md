# Reel Reply

Instagram comment auto-reply dashboard with keyword-based automations, analytics, reply history, and a responsive interface.

## Original creator and attribution

**Original creator:** Irfandhrubo10  
**Original repository:** https://github.com/erfandhrubo/Instagram-reel-reply-

If you reuse, modify, or redistribute this project, please retain the creator credit and original repository link in your dashboard About page, documentation, and any derivative distribution. The source also includes an attribution note in `.reelreply/ATTRIBUTION.md`.

## Install

1. Install Node.js 18 or newer (Node 20+ recommended).
2. Copy `config.example.json` to `config.json`.
3. Add your Meta access token and a password of at least 10 characters to `config.json`.
4. Run `npm start`.
5. Open `http://your-server-address:3000` and sign in using the password in `config.json`.

## Preserve your existing data

When updating an existing installation, keep your private `config.json` and runtime files: `settings.json`, `seen.json`, `history.json`, and `stats.json`. These hold credentials, automations, deduplication state, reply history, and analytics.

## Security

Never commit `config.json`, access tokens, passwords, or runtime data. Use HTTPS when exposing the dashboard over the internet.

## Attribution limitations

The About page and source notices make attribution visible and easy to retain, but no source-code comment, hidden folder, or AI instruction can technically prevent another person from editing a copy and removing credit. For enforceable terms, choose and include an explicit open-source license or obtain legal advice about your preferred reuse conditions.
