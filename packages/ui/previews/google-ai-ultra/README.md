# Google AI Ultra sign-in preview

A development-only interaction preview for Models → Providers, based on [Pi’s subscription sign-in flow](https://github.com/earendil-works/pi/blob/2950b7420264c0f81581fd78f12ac5ef5bc21371/packages/coding-agent/docs/providers.md#authenticate-interactively). It is not mounted in the app, has no OAuth client or network requests, and does not change model routing or the Gemini API-key path.

From the repository root with dependencies installed:

```sh
preview=packages/ui/previews/google-ai-ultra
pnpm --filter @kortix/ui exec tailwindcss -i "previews/google-ai-ultra/styles.css" -o "previews/google-ai-ultra/preview.generated.css"
bun test "$preview/sign-in.test.tsx"
bun "$preview/index.html" --host 127.0.0.1 --port 3214
```

Open `http://127.0.0.1:3214`. Add `?theme=dark` or `?theme=light` to override the system theme. Select **Sign in with Google (AI Ultra)** to step through simulated approval, cancellation, or ineligibility. After simulated approval, **Simulate expiry** demonstrates the reconnect state.

Live sign-in is out of scope for this preview. It requires a Google-approved Kortix client and a supported OAuth flow for the hosted gateway. Do not copy Pi’s OAuth client or wire the preview into the provider catalog as if it were functional.
