# Silent MultiProfile: web authentication template

This public template is the server-side authentication component and CI for the existing Silent MultiProfile web portal. It is not the desktop app, the live website, or an automatic production deployment. It does not provide profile launching, browser control, private backups, production credentials, or the deployed frontend bundle.

## Run and verify

Use Node.js 22, from the repository root:

    npm ci --ignore-scripts
    npm run build
    npm test
    npm start

The gateway listens on loopback by default. Its public web entry must stay behind a supported HTTPS reverse proxy; route only the agreed /api/auth and health paths to it. Do not point browser login traffic to an unrelated Hostinger Vite build. Keep the current website's public assets and all other API traffic in place.

- /api/live checks only the gateway process.
- /api/health checks database connectivity, not schema, mail delivery, or account flow.
- Registration stays closed unless enabled explicitly and SMTP is configured. Use approved test recipients first. Never include credentials or database dumps in Git.
- Set the exact HTTPS portal origin and NODE_ENV=production in the hosting control panel for secure session cookies. SMTP uses certificate validation and requires TLS for non-implicit TLS. Database TLS verification remains required for a non-loopback host.
- This template deliberately does not create tables or change any existing database. Validate the hosting and database binding, schema and e-mail templates on a private staging copy. Public branch CI builds and tests the gateway; it does not deploy.
- Before any live rollout: verify current portal asset fingerprints and route ownership, least-privilege database access, actual mail verification and login/logout with separate synthetic accounts over HTTPS, backup and restoration, security audit, and rollback to the existing live version. Do not use a Windows fixture or local database as production evidence.

See [the GitHub template repository guide](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-template-repository) for how to start a new project from this template.