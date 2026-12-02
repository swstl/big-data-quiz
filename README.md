# big-data-quiz

Flip-card practice quiz for IKT433 Distributed and Big Data Systems.

- One question at a time. Type an answer, the card flips and shows whether it was right, the answer, and why.
- Pick a chapter in the sidebar to practise only that chapter, or the mock exam.
- Progress (unique cards answered right per chapter) is stored in the browser's localStorage.
- Calculation cards (Lamport/vector clocks, NTP, quorums, availability, Raft votes, FedAvg, ...) get new numbers every time.
- `/?q=<card id>` opens one specific card.

The quiz is all in `index.html` and works as a plain static page. `server.mjs` serves it (Node) and adds:

- **Link previews**: pasting the link in Discord (or anywhere that reads Open Graph tags) shows a random question with an "Answer it" button. Diagrams are rendered to PNG (`/img/<card id>.png`, using resvg) because Discord cannot show SVG. Discord caches a preview for about 30 minutes per URL, so add something like `?2` to get a new question sooner.
- **Discord app**: `/quiz [chapter]` posts a question for everyone in the chat. "Answer" opens a text box, and every answer is listed on the question with the person's name, hidden behind a spoiler with ✓ or ✗. "Show answer" shows the correct answer and why, only to the person who pressed it and only once they have answered.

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
2. Set these environment variables for the server and restart it:
   - `DISCORD_PUBLIC_KEY`: General Information, Public Key.
   - `DISCORD_APP_ID`: General Information, Application ID.
   - `DISCORD_TOKEN`: Bot, Reset Token. Only used to register `/quiz` at start-up.
3. General Information, Interactions Endpoint URL: `https://<your domain>/interactions`, then save.
4. Installation: tick User Install and Guild Install (scope `applications.commands`) and open the install link.
