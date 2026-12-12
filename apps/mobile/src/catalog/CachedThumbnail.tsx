import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import type { ImageStyle, StyleProp } from 'react-native';
import type { DatabaseOwner } from '../db/database';
import type { ThumbnailCache } from './thumbnail-cache';

export function CachedThumbnail({ cache, owner, url, label, style, allowAnimation = false }: {
  cache: Pick<ThumbnailCache, 'resolve'>;
  owner: DatabaseOwner;
  url: string;
  label: string;
  style: StyleProp<ImageStyle>;
  allowAnimation?: boolean;
}) {
  const identity = JSON.stringify([owner.serverUrl, owner.userId, url]);
  const blocked = !allowAnimation && /\.gif(?:[?#]|$)/i.test(url);
  const [resolved, setResolved] = useState<{ identity: string; uri: string } | null>(null);
  const uri = !blocked && resolved?.identity === identity ? resolved.uri : null;

  useEffect(() => {
    if (blocked) return;
    let current = true;
    void cache.resolve(owner, url).then(
      (nextUri) => { if (current) setResolved({ identity, uri: nextUri }); },
      () => { if (current) setResolved({ identity, uri: url }); },
    );
    return () => { current = false; };
  }, [cache, owner, url, identity, blocked]);

  return <Image
    accessibilityLabel={label}
    autoplay={allowAnimation}
    cachePolicy="none"
    contentFit="contain"
    onError={() => { if (uri && uri !== url) setResolved({ identity, uri: url }); }}
    source={uri ? { uri } : undefined}
    style={style}
  />;
}
