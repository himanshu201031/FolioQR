import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface RouteSeoMeta {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalPath?: string;
}

const DEFAULT_SEO: RouteSeoMeta = {
  title: 'FolioQR — Dynamic QR Code & Commercial Print Platform',
  description:
    'Create permanent dynamic QR codes for Google Reviews, social media, and custom HTTPS links with print-ready PDF and SVG exports.',
  robots: 'index, follow',
};

function resolveSeoForPath(pathname: string): RouteSeoMeta {
  if (pathname === '/') {
    return {
      ...DEFAULT_SEO,
      canonicalPath: '/',
    };
  }

  if (pathname === '/login' || pathname === '/signin') {
    return {
      title: 'Sign In — FolioQR',
      description:
        'Sign in to manage your dynamic QR codes, update HTTPS destinations without reprinting, and export print-ready cards.',
      robots: 'index, follow',
      canonicalPath: '/login',
    };
  }

  if (pathname === '/signup') {
    return {
      title: 'Create Account — FolioQR',
      description:
        'Create your FolioQR account to generate dynamic QR codes, customize review cards, and track real-time scan analytics.',
      robots: 'index, follow',
      canonicalPath: '/signup',
    };
  }

  if (pathname.startsWith('/q/') || pathname.startsWith('/hub/')) {
    return {
      title: 'Business Smart Hub — FolioQR',
      description: 'Verified dynamic QR business smart hub and link directory.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/review/')) {
    return {
      title: 'Google Review Assistant — FolioQR',
      description: 'Write your Google review directly or get AI drafting assistance.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/activate/')) {
    return {
      title: 'Activate QR Code — FolioQR',
      description: 'Activate your printed FolioQR card and bind its live HTTPS destination.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/dashboard')) {
    return {
      title: 'Dashboard — FolioQR',
      description: 'Manage dynamic QR codes, print templates, and scan performance.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/admin')) {
    return {
      title: 'Admin Console — FolioQR',
      description: 'FolioQR administrative operations, batch fulfillment, and audit logs.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  return {
    ...DEFAULT_SEO,
    canonicalPath: pathname,
  };
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const seo = resolveSeoForPath(pathname);
    const origin = window.location.origin;
    const canonicalUrl = `${origin}${seo.canonicalPath ?? pathname}`;

    document.title = seo.title;
    upsertMetaTag('name', 'description', seo.description);
    upsertMetaTag('name', 'robots', seo.robots);
    upsertCanonicalLink(canonicalUrl);

    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:title', seo.title);
    upsertMetaTag('property', 'og:description', seo.description);

    upsertMetaTag('name', 'twitter:title', seo.title);
    upsertMetaTag('name', 'twitter:description', seo.description);
  }, [pathname]);

  return null;
}
