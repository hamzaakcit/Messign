import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';

type ArtworkProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'loading' | 'srcSet'> & { src: string };

export function ArtworkImage({ src, ...props }: ArtworkProps) {
  const image = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = image.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    // Reserve the image box, but wait until it is near the viewport to request the artwork.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: '240px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return <img {...props} ref={image} src={near ? src : undefined} decoding="async" />;
}
