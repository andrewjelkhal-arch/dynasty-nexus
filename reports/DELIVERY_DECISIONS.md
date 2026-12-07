# Delivery decisions

## Current authorization

The user subsequently requested **"make it not private"** and explicitly selected **"Also make the full GitHub repository public"** after being told that it contains owner identities and raw league history. This supersedes the private-repository choice below. The repository is now public; dashboard league facts and stateless calculations are open without sign-in. Account credentials, administrator actions and saved member scenarios remain protected. Hosting remains local; no paid hosting or internet deployment was requested or activated in this change.

The public GitHub reference is available without authentication and is embedded in generated ChatGPT prompts. The optional anonymous gateway remains a separate control; disabling it does not remove data already published in the GitHub repository.

## Earlier authorization (superseded where stated above)

Confirmed by the user in this build chat, December 6, 2026 America/Los_Angeles:

- **Keep the tested local app and private GitHub for now.** Do not deploy to Netlify or activate paid hosted resources.
- **Approve the anonymous read-only public subset** for a future hosted reference: anonymous roster IDs, player names, scoring rules, standings and weekly fantasy scores. Owner names/IDs, credentials and private scenarios remain excluded.

Public publication remains disabled because there is no approved deployed HTTPS host. No public URL is inserted into copied member prompts. Future deployment can use this recorded subset approval; do not ask for the same consent again unless the proposed data scope changes. Hosting/billing authorization remains separate.
