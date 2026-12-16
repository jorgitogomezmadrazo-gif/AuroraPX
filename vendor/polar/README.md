# Polar game list

`games.json.gz` is the game list from polar-games-for-website.json (11 providers, ~58k embeds), cleaned: HTML entities in titles decoded, hidden characters removed, duplicates dropped. Shape: `{"sources": {"<Provider>": [[title, thumbnail, embedUrl], ...]}}`. Served by src/server/games/index.ts at /api/games/polar.
