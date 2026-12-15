# Sky Sprint implementation

1. Add failing Node tests for the flight rules. Implement route data and a clock-driven session independent of the renderer. Serve the home screen from Hono, retain classic and share markup with the static build. Check the menu with Playwright CLI.
2. Build the flight HUD, keyboard handling, pause, results and records. Integrate a Three.js chase camera, artist assets, effects and music. Use a lightweight flight view if WebGL or models fail. Exercise all courses and viewports locally.
3. Review staged changes, address findings, run Node tests and both builds, smoke test production output, and open a draft PR to main. No production deployment.

Split the second milestone into a working fallback with keyboard and touch first, then layer in GPU flight and sound. Test the conditional, repeat and forever actions in isolation. Exercise blocked storage, context loss, pause and replays. Smoke-test /classic in both builds with the same HTML source. Review the new art at desktop and small sizes.

Verify the fork logic, shield, double points, race pace, both branches, paint unlocks and audio mix during the final pass.
