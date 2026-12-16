# PS5-Net2 game library

Taken from PS5-Net2's index.html (`libData`): the gn-math html games.
- `catalog.json.gz`: `[id, name, author, htmlFile, hasCover]` rows (849 games). Served at /api/games/ps5/catalog.
- `covers/<id>.webp`: cover pictures (846). Served at /api/games/ps5/cover/<id>.webp.
The game pages themselves are read from the gn-math/html repository. The daknux source reads daknux's zones.json live (daknux/html, daknux/covers).
