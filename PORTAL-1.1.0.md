# Silent MultiProfile web portal 1.1.0

[Complete web portal source, prebuilt assets and tests](Silent-MultiProfile-Portal-1.1.0.zip)

The repository root is the separate gateway template. This branch keeps the verified Hostinger portal in a self-contained source archive to preserve that gateway and its clients. Extract the archive before building. No environment secrets or live database exports are included.

```sh
unzip Silent-MultiProfile-Portal-1.1.0.zip
cd Silent-MultiProfile-Production
npm ci --ignore-scripts
npm run check:deps
npm run check
node release-tools/check-views.mjs
python release-tools/package.py
```

Use Node 22. The Node app starts with npm start. See DEPLOYMENT.md, SECURITY.md, ARCHITECTURE.md and evidence/ACCEPTANCE.md inside the project for setup, tested workflows and limitations. A normal repository-root CI run exercises the gateway separately.

## SHA-256

```
56ac8393a7f4ad0d616799383cb57d5c42061895c5d9a6ed19e65733386f20f9  Silent-MultiProfile-Portal-1.1.0.zip
5cf22af651c0ad97646278d96cacc836c3bd3b9fa477665e8212a68345ead243  MultiProfile-1.1.0-Hostinger.zip
```
