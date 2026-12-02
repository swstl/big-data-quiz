# big-data-quiz

Flip-card practice quiz for IKT433 Distributed and Big Data Systems.

- One question at a time. Type an answer, the card flips and shows whether it was right, the answer, and why.
- Pick a chapter in the sidebar to practise only that chapter, or the mock exam.
- Progress (unique cards answered right per chapter) is stored in the browser's localStorage.
- Calculation cards (Lamport/vector clocks, NTP, quorums, availability, Raft votes, FedAvg, ...) get new numbers every time.

Everything is in `index.html`; no build step and no external requests.

## Check

```sh
node check.mjs
```

Verifies that every card accepts its own answer and rejects nonsense, that the clock maths matches the worked examples, and that every card belongs to a chapter.

## Run

```sh
docker compose up --build
```

Serves the page with nginx on port 80 inside the container.
