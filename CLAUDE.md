# telly

A keyboard-driven YouTube app for the browser, with Videos and Music tabs filled by an AI model.

## Documents

- `README.md` introduces the project to visitors and says how to build, install and run it.
- `spec/product.md` is the product spec. The user owns it. Edit it only when the user asks for that edit, and never to match the code. Build exactly what it lists and nothing more. The spec leads the code. When they disagree, tell the user what the code is missing or does differently, and ask before changing the code. When a change would make the spec wrong, quote the lines and propose the edit.
- `spec/open-points.md`, when it exists, lists decisions and work that the code does not reflect yet. Every entry comes from the user. Before choosing anything under To decide, ask the user. Once the code or a design file records an entry, delete it. Delete the file once it is empty.

## Glossary

Use these terms in code, comments, docs and the interface. Never use a term from the Avoid column for the same thing. When a word is ambiguous between the user and an agent, propose a term. Add or change a term only when the user asks or approves.

| Term | Meaning | Avoid |
| --- | --- | --- |
| Feed | YouTube's own recommendations for the signed-in account. The label on a video from the feed says "Recommended". | Home, recommendations |
| List | The videos that a telly tab shows, in order. | Feed, playlist, queue |
| Source | One of the three kinds of video blended into a list. | Category, channel |
| Verdict | The AI's stored result for one played video: what held interest and what lost it. | Rating, score, review |
