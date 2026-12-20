import { useEffect } from 'react';

interface DocumentMetaOptions {
  title: string;
  description: string;
  image?: string;
  url?: string;
}

function upsertMetaTag(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Updates document title, Open Graph, and Twitter/X card metadata dynamically.
 */
export function useDocumentMeta({
  title,
  description,
  image,
  url,
}: DocumentMetaOptions): void {
  useEffect(() => {
    document.title = title;
    upsertMetaTag('name', 'description', description);

    // Open Graph
    upsertMetaTag('property', 'og:type', 'website');
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    if (url) {
      upsertMetaTag('property', 'og:url', url);
    }
    if (image) {
      upsertMetaTag('property', 'og:image', image);
    }

    // Twitter / X
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    if (image) {
      upsertMetaTag('name', 'twitter:image', image);
    }
  }, [title, description, image, url]);
}
