# PWA Preview Deployment

The release-candidate branch is previewed independently through the Cloudflare Pages project `billion-stable-2-pwa-preview`.

- Preview source branch: `fix/pwa-pages-ci-release-candidate`
- Build output: `dist/`
- Preview build variable: `VITE_BASE_PATH=/`
- GitHub Pages default remains `/billion-stable-2/` when `VITE_BASE_PATH` is not set.
- Cloudflare production deployments are disabled for this preview project; only the configured preview branch is deployed.

The preview host uses a root asset base so the generated JavaScript, CSS, manifest, and service-worker scope resolve correctly from its own `.pages.dev` origin. This deployment is separate from the repository's GitHub Pages production workflow.
