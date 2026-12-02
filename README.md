# big-data-quiz

Flip-card practice quiz for IKT433 Distributed and Big Data Systems.

- One question at a time. Type an answer, the card flips and shows whether it was right, the answer, and why.
- Pick a chapter in the sidebar to practise only that chapter, or the mock exam.
- Progress (unique cards answered right per chapter) is stored in the browser's localStorage.
- Calculation cards (Lamport/vector clocks, NTP, quorums, availability, Raft votes, FedAvg, ...) get new numbers every time.
- `/?q=<card id>` opens one specific card.

The quiz is all in `index.html` and works as a plain static page. `server.mjs` serves it (Node) and adds:

- **Link previews**: pasting the link in Discord (or anywhere that reads Open Graph tags) shows a random question with an "Answer it" button. Diagrams are rendered to PNG (`/img/<card id>.png`, using resvg) because Discord cannot show SVG. Discord caches a preview for about 30 minutes per URL, so add something like `?2` to get a new question sooner.
- **Discord Activity**: `/quiz` (or the app launcher) opens the quiz inside Discord. Everyone plays at their own pace; a bar at the top shows everyone in the activity with their score, and a ✓ or ✗ pops up on a player's avatar for a few seconds after each answer. Scores live in the server's memory per activity instance.

## Check

```sh
node check.mjs
```

Run `npm install` first. Verifies that every card accepts its own answer and rejects nonsense, that the clock maths matches the worked examples, that every card belongs to a chapter, and that link previews and Discord replies stay inside Discord's limits.

## Run

```sh
docker compose up --build    # or: npm install && node server.mjs   (port 3000)
```

## Discord app setup

1. Create an application at https://discord.com/developers/applications.
2. Activities > Settings: enable Activities. Activities > URL Mappings: prefix `/`, target your domain (no `https://`).
3. OAuth2: add the redirect `https://127.0.0.1` (a placeholder; the SDK handles the login) and reset/copy the client secret.
4. Installation: tick User Install and Guild Install (scope `applications.commands`).
5. Set these environment variables for the server and restart it:
   - `DISCORD_APP_ID`: General Information, Application ID.
   - `DISCORD_PUBLIC_KEY`: General Information, Public Key.
   - `DISCORD_TOKEN`: Bot, Reset Token. Only used to register `/quiz` and the launch command at start-up.
   - `DISCORD_CLIENT_SECRET`: OAuth2, Client Secret.
6. General Information, Interactions Endpoint URL: `https://<your domain>/interactions`.

`npm run build` bundles the Embedded App SDK into `sdk.js` (the Docker build does this).
