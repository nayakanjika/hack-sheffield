// Auth0 is only used for the /carer page. The main app stays account-free.
// If the AUTH0_* variables aren't set (e.g. a teammate without an Auth0 app), auth0 is null
// and the app still runs; /carer just says it isn't configured.
import { Auth0Client } from "@auth0/nextjs-auth0/server";

export const auth0Configured = Boolean(
  process.env.AUTH0_DOMAIN &&
    process.env.AUTH0_CLIENT_ID &&
    process.env.AUTH0_CLIENT_SECRET &&
    process.env.AUTH0_SECRET,
);

// Reads AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET, AUTH0_SECRET and APP_BASE_URL.
export const auth0 = auth0Configured ? new Auth0Client() : null;
