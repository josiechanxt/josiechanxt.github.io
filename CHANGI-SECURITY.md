# Changi confidential case study

The public Changi page decrypts `changi-confidential-content.enc` only after a
correct password. The payload uses AES-256-GCM with a fresh random salt and IV,
and PBKDF2-SHA-256 with 600,000 iterations. Passwords and access flags are not
stored in browser storage. Direct visits to the confidential URL return to the
password form.

## Updating the page

Edit the ignored `Changi Airport_CONFIDENTIAL_EDIT.html`, then run:

```sh
node scripts/changi-crypto.mjs encrypt "Changi Airport_CONFIDENTIAL_EDIT.html" changi-confidential-content.enc
```

The command prompts without displaying the password. It embeds the referenced
confidential Changi images and videos before encrypting the document. Keep the
password long and unique; never put it in a command, public resume, or commit.
`private/changi/` is ignored and may hold a local password file for verification.

To recover an encrypted document locally:

```sh
node scripts/changi-crypto.mjs decrypt changi-confidential-content.enc "Changi Airport_CONFIDENTIAL.decrypted.html"
```

The recovered document contains embedded media. Use the EDIT file for ongoing
edits so assets remain easy to update.

## Publication boundary

Only the public Changi header, thumbnails, and placeholder are allowed as
standalone Changi assets. The EDIT file, other Changi media, review screenshots,
PDF reviews, temporary files, and working copies are excluded from publication.
Do not push local backup branches containing unpublished confidential material.

## Limits

Encrypted static hosting cannot rate-limit offline password guesses or stop a
recipient from saving or sharing unlocked content. Anyone with the password can
read the case study. A password printed in a public resume provides no meaningful
access restriction. For content requiring enforceable access control or NDA
compliance, use authenticated server-side hosting instead.
