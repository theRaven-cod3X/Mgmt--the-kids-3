// Declarations only, for the type checker: what outside scripts and some browsers add to the page.
// Nothing here runs, and no page loads this file. The modules that need it name it in a /// <reference> comment.

// A Cosmos wallet app (Keplr or Leap) as this game uses it: only the public address and plain-message signing.
interface CosmosWalletProvider {
  enable(chainId: string): Promise<void>;
  getKey(chainId: string): Promise<{ bech32Address: string }>;
  signArbitrary?(chainId: string, address: string, message: string): Promise<{ pub_key: { type: string; value: string }; signature: string }>;
}

// Cloudflare Turnstile, once its script has loaded.
interface TurnstileApi {
  render(box: HTMLElement | string, options: {
    sitekey: string;
    theme: 'dark' | 'light';
    language: string;
    callback: (token: string) => void;
    'error-callback': () => void;
    'expired-callback': () => void;
  }): string | undefined;
}

// Google Identity Services, once its script has loaded.
interface GoogleAccountsApi {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode: 'popup' | 'redirect'; use_fedcm_for_prompt: boolean }): void;
      renderButton(box: HTMLElement, options: { theme: string; size: string; text: string; shape: string; locale: string }): void;
    };
  };
}

// The install prompt Chrome, Edge and Samsung Internet offer.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}

interface Window {
  keplr?: CosmosWalletProvider;
  leap?: CosmosWalletProvider;
  turnstile?: TurnstileApi;
  google?: GoogleAccountsApi;
  // Inside the Android app (Tauri): the opener plugin (links open in the phone's browser) and the deep-link plugin
  // (the App Link https://<site>/app/return that brings the player back after signing in, see app-bridge.js).
  __TAURI__?: {
    opener?: { openUrl(url: string): Promise<void> };
    deepLink?: { getCurrent(): Promise<string[] | null>; onOpenUrl(handler: (urls: string[]) => void): Promise<() => void> };
  };
  // Older Safari.
  webkitAudioContext?: typeof AudioContext;
}

interface Navigator {
  // iPhone and iPad: true when the page was opened from the Home Screen.
  standalone?: boolean;
}

// The service worker (sw.js). The checker reads every file with the page's library, which has no worker types, so
// these are the few parts sw.js uses, named as in the standard.
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}
interface ExtendableMessageEvent extends ExtendableEvent {
  readonly data: unknown;
}
interface ServiceWorkerGlobalScope {
  readonly location: { readonly origin: string; readonly pathname: string };
  readonly clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: ExtendableMessageEvent) => void): void;
}
