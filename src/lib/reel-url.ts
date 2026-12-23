const REEL_URL = /https?:\/\/(?:www\.|m\.)?instagram\.com\/[^\s]+/i;
const REEL_PATH = /^\/(?:[A-Za-z0-9_.]+\/)?(?:reels?|p|tv)\/[A-Za-z0-9_-]{5,40}\/?$/;

/**
 * The first Instagram reel/post link in some text, or null. Instagram's share sheet sends
 * "Check out this reel … https://www.instagram.com/reel/…/?igsh=…", so the link is found
 * anywhere in the text; the server re-checks and canonicalizes it.
 */
export function findReelUrl(text: string): string | null {
  const match = REEL_URL.exec(text);
  if (!match) return null;
  try {
    const url = new URL(match[0].replace(/[).,!?'"]+$/, ''));
    return REEL_PATH.test(url.pathname) ? url.toString() : null;
  } catch {
    return null;
  }
}
