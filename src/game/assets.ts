import * as THREE from 'three';
import type { AssetLoadProgress, AssetManifestEntry, LoadedTextures, TextureAssetId } from './types';

export const TEXTURE_MANIFEST: readonly AssetManifestEntry[] = [
  {
    id: 'grass',
    label: 'Migrated Grass Texture (smallgrass.webp)',
    url: '/assets/textures/smallgrass.webp',
    repeat: [100, 100],
  },
  {
    id: 'billboard',
    label: 'Migrated Billboard Texture (billboard.webp)',
    url: '/assets/textures/billboard.webp',
  },
] as const;

let cachedTextures: LoadedTextures | null = null;
let inFlightPromise: Promise<LoadedTextures> | null = null;

function configureTexture(texture: THREE.Texture, entry: AssetManifestEntry): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  if (entry.repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(entry.repeat[0], entry.repeat[1]);
  } else {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }

  texture.needsUpdate = true;
  return texture;
}

/**
 * Preloads all migrated WebP textures with progress reporting.
 * Caches loaded textures so scene remounts do not re-download assets.
 */
export function preloadGameTextures(
  onProgress?: (progress: AssetLoadProgress) => void,
): Promise<LoadedTextures> {
  if (cachedTextures) {
    onProgress?.({
      loaded: TEXTURE_MANIFEST.length,
      total: TEXTURE_MANIFEST.length,
      percent: 100,
      currentLabel: 'Assets ready',
      done: true,
      error: null,
    });
    return Promise.resolve(cachedTextures);
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  const loader = new THREE.TextureLoader();
  const total = TEXTURE_MANIFEST.length;
  let loaded = 0;

  onProgress?.({
    loaded: 0,
    total,
    percent: 0,
    currentLabel: 'Initializing asset loader...',
    done: false,
    error: null,
  });

  inFlightPromise = Promise.all(
    TEXTURE_MANIFEST.map(
      (entry) =>
        new Promise<[TextureAssetId, THREE.Texture]>((resolve, reject) => {
          loader.load(
            entry.url,
            (texture) => {
              const configured = configureTexture(texture, entry);
              loaded += 1;
              onProgress?.({
                loaded,
                total,
                percent: Math.round((loaded / total) * 100),
                currentLabel: entry.label,
                done: loaded === total,
                error: null,
              });
              resolve([entry.id, configured]);
            },
            undefined,
            () => {
              reject(new Error(`Failed to load texture asset: ${entry.url}`));
            },
          );
        }),
    ),
  )
    .then((entries) => {
      const map = Object.fromEntries(entries) as Record<TextureAssetId, THREE.Texture>;
      cachedTextures = {
        grass: map.grass,
        billboard: map.billboard,
      };
      return cachedTextures;
    })
    .catch((err: unknown) => {
      inFlightPromise = null;
      const message = err instanceof Error ? err.message : 'Unknown asset loading error';
      onProgress?.({
        loaded,
        total,
        percent: Math.round((loaded / total) * 100),
        currentLabel: 'Asset loading failed',
        done: false,
        error: message,
      });
      throw err;
    });

  return inFlightPromise;
}

export function getCachedTextures(): LoadedTextures | null {
  return cachedTextures;
}

export function disposeGameTextures(): void {
  if (!cachedTextures) return;
  cachedTextures.grass.dispose();
  cachedTextures.billboard.dispose();
  cachedTextures = null;
  inFlightPromise = null;
}
