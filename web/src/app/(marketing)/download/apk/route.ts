import { NextResponse } from 'next/server';

const GITHUB_REPO = 'sahasuman343/RideNTrack';
const RELEASES_DOWNLOAD_PREFIX = `https://github.com/${GITHUB_REPO}/releases/download/`;
const FALLBACK_APK_URL = `${RELEASES_DOWNLOAD_PREFIX}mobile-v1.0.0-build.11/RideNTrack-v1.0.0-build.11.apk`;

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubRelease {
  assets?: GitHubReleaseAsset[];
}

/**
 * Resolves the latest signed Android APK asset from GitHub Releases so one-click
 * downloads pick up new releases automatically without redeploying the web app.
 */
async function resolveLatestApkUrl(): Promise<string> {
  const configured = (process.env.NEXT_PUBLIC_ANDROID_APK_URL ?? '').trim();
  if (configured.startsWith('https://')) {
    return configured;
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'RideNTrack-Web',
      },
      next: { revalidate: 300 },
    });
    if (!res.ok) return FALLBACK_APK_URL;

    const release = (await res.json()) as GitHubRelease;
    const apkAsset = release.assets?.find(
      asset =>
        typeof asset.name === 'string' &&
        asset.name.endsWith('.apk') &&
        typeof asset.browser_download_url === 'string' &&
        asset.browser_download_url.startsWith(RELEASES_DOWNLOAD_PREFIX),
    );
    return apkAsset?.browser_download_url ?? FALLBACK_APK_URL;
  } catch {
    return FALLBACK_APK_URL;
  }
}

export async function GET() {
  const targetUrl = await resolveLatestApkUrl();
  return NextResponse.redirect(targetUrl, {
    status: 302,
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
