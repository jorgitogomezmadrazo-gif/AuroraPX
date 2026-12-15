# vendor

Prebuilt Scramjet v3 files (now included):

- `vendor/scramjet-3.0.0-alpha/dist/` (scramjet.js, scramjet.wasm)
- `vendor/scramjet-controller-0.0.15/dist/` (controller.api.js, controller.inject.js, controller.sw.js)

If any of these five files go missing, the build skips the `scram3` files with a warning and falls
back to Scramjet v2; everything else keeps working.
This folder must exist because the Dockerfile runs `COPY vendor ./vendor`.
